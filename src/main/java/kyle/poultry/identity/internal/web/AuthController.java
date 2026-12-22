package kyle.poultry.identity.internal.web;

import kyle.poultry.identity.internal.model.MeView;
import kyle.poultry.identity.internal.model.UserView;
import kyle.poultry.identity.api.model.Actor;
import kyle.poultry.identity.api.model.Capability;
import kyle.poultry.identity.internal.security.LoginThrottle;
import kyle.poultry.identity.internal.service.AuthService;
import kyle.poultry.identity.internal.service.UserService;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.server.ResponseStatusException;

/**
 * HTTP endpoints under {@code /api/auth}: login (public), and for any logged-in user: who am I, log out, and change
 * one's own password. Internal to the identity module; reached only over HTTP. Login is protected by {@link LoginThrottle} and counted
 * in the {@code ausan.auth.logins} metric (tag {@code outcome}: success, failure or throttled). Failed and throttled
 * logins are also logged at WARN on the {@code kyle.poultry.security} logger with the attempted username and the
 * caller's address, so a guessing attack can be traced to its source and alerted on from the logs alone.
 */
@RestController
@RequestMapping("/api/auth")
class AuthController {
    /** Security events (failed and throttled logins), on their own logger so they can be routed and alerted on. */
    private static final Logger security = LoggerFactory.getLogger("kyle.poultry.security");
    /** Control characters (line breaks, tabs, escapes) that must not reach a log line from user input. */
    private static final java.util.regex.Pattern CONTROL = java.util.regex.Pattern.compile("\\p{Cntrl}");

    private final AuthService auth;
    private final LoginThrottle throttle;
    private final UserService users;
    private final MeterRegistry metrics;

    /**
     * Creates the controller.
     *
     * @param auth     verifies credentials and issues tokens
     * @param throttle limits repeated failed logins
     * @param users    changes passwords, signs users out
     * @param metrics  registry for the login and logout counters
     */
    AuthController(AuthService auth, LoginThrottle throttle, UserService users, MeterRegistry metrics) {
        this.auth = auth; this.throttle = throttle; this.users = users; this.metrics = metrics;
    }

    /**
     * Body of {@code POST /api/auth/login}.
     *
     * @param username the login name, up to 50 characters (the length of the column)
     * @param password the plain password, up to 128 characters; only ever compared against the stored hash
     */
    record LoginRequest(@NotBlank @Size(max = 50) String username, @NotBlank @Size(max = 128) String password) {}

    /**
     * Body of {@code POST /api/auth/password}.
     *
     * @param currentPassword the caller's existing password, required to prove it is really them
     * @param newPassword     the replacement, 10 to 72 characters (72 is BCrypt's input limit)
     */
    record ChangePasswordRequest(@NotBlank String currentPassword, @NotBlank @Size(min = 10, max = 72) String newPassword) {}

    /**
     * Logs a user in and returns a token.
     *
     * <p>Unknown user, wrong password and inactive user are indistinguishable (all 401) so usernames cannot be probed.
     *
     * @param r    the credentials
     * @param http the request, used for the caller's address (part of the throttle key)
     * @return 200 with the token, 401 for bad credentials, or 429 with {@code Retry-After} while throttled
     */
    @PostMapping("/login")
    ResponseEntity<?> login(@Valid @RequestBody LoginRequest r, HttpServletRequest http) {
        // Throttle key is username (case-insensitive) + address, so one attacker cannot lock out everyone's account;
        // the address alone is limited too (more loosely), so one client cannot try a few passwords on every account.
        String key = LoginThrottle.key(r.username(), http.getRemoteAddr());
        String addressKey = LoginThrottle.addressKey(http.getRemoteAddr());
        // Check and count in one atomic step, so parallel guesses cannot all slip past the limit.
        Duration wait = throttle.acquireLogin(key, addressKey);
        if (wait != null) {
            // Checked before verifying the password, so a blocked client learns nothing about correctness.
            metrics.counter("ausan.auth.logins", "outcome", "throttled").increment();
            security.warn("Login throttled for username '{}' from {}", forLog(r.username()), http.getRemoteAddr());
            return tooManyRequests(wait);
        }
        try {
            var response = auth.login(r.username(), r.password());
            // A success clears this account's failures and takes back its own attempt on the address.
            throttle.loginSucceeded(key, addressKey);
            metrics.counter("ausan.auth.logins", "outcome", "success").increment();
            return ResponseEntity.ok(response);
        } catch (AuthenticationException e) {
            // The attempt was already counted by acquire(); every kind of failure stays counted, so existence is not revealed.
            metrics.counter("ausan.auth.logins", "outcome", "failure").increment();
            // The password is never logged; the username and address are what an investigation needs.
            security.warn("Login failed for username '{}' from {}", forLog(r.username()), http.getRemoteAddr());
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username or password");
        }
    }

    /**
     * Tells the UI who is logged in, from the database (so a role change or deactivation shows up at once).
     *
     * @param jwt the authenticated principal
     * @return the caller's profile and when their token expires
     * @throws kyle.poultry.shared.error.NotFoundException (404) if the user was removed since the token check (not expected)
     */
    @GetMapping("/me")
    MeView me(@AuthenticationPrincipal Jwt jwt) {
        UserView u = users.get(Actor.from(jwt).userId());
        Instant expires = jwt.getExpiresAt();
        return new MeView(u.id(), u.username(), u.displayName(), u.role(), Capability.listFor(u.role()), u.mustChangePassword(), expires);
    }

    /**
     * Logs the caller out of every device: all tokens issued to them so far stop working at once, including the one
     * used for this call. Returns 204 on success; calling it again with the same token answers 401.
     *
     * @param jwt the authenticated principal
     */
    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(@AuthenticationPrincipal Jwt jwt) {
        users.signOut(Actor.from(jwt).userId());
        metrics.counter("ausan.auth.logouts").increment();
    }

    /**
     * Lets the logged-in user change their own password. All their tokens stop working afterwards, so the UI must
     * send them back to the login screen.
     *
     * <p>A wrong current password answers 422, not 401: the token is valid, and clients treat 401 as "session expired".
     *
     * @param r   the current and new passwords
     * @param jwt the authenticated principal
     * @throws org.springframework.web.ErrorResponseException (429, with {@code Retry-After}) after repeated wrong
     *                                                  current passwords
     * @throws kyle.poultry.shared.error.RuleViolation (422) when the current password is incorrect, the new one equals the
     *                                                  current one, or it breaks the password policy
     */
    @PostMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@Valid @RequestBody ChangePasswordRequest r, @AuthenticationPrincipal Jwt jwt) {
        long userId = Actor.from(jwt).userId();
        // A stolen token must not be a free oracle for guessing the current password: same limit as login.
        String key = LoginThrottle.key("password-change", userId);
        Duration wait = throttle.acquire(key);
        if (wait != null) {
            var problem = ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many failed attempts; try again later");
            var blocked = new ErrorResponseException(HttpStatus.TOO_MANY_REQUESTS, problem, null);
            blocked.getHeaders().set(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds(wait)));
            throw blocked;
        }
        users.changeOwnPassword(userId, r.currentPassword(), r.newPassword());
        throttle.recordSuccess(key);
    }

    /**
     * Makes a client-supplied value safe to put in a log line: control characters such as line breaks are replaced, so
     * a crafted username cannot forge extra log entries. Its length is already capped by the request validation.
     *
     * @param value the raw value
     * @return the value with every control character replaced by {@code ?}
     */
    static String forLog(String value) {
        return CONTROL.matcher(value).replaceAll("?");
    }

    /**
     * Rounds a wait up to whole seconds for the {@code Retry-After} header.
     *
     * @param wait how long the caller must wait
     * @return at least one second
     */
    private static long retryAfterSeconds(Duration wait) {
        return Math.max(1, wait.toSeconds() + (wait.toNanosPart() > 0 ? 1 : 0));
    }

    /**
     * Builds the 429 answer with a {@code Retry-After} header.
     *
     * @param wait how long the caller must wait
     * @return the response
     */
    private static ResponseEntity<ProblemDetail> tooManyRequests(Duration wait) {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds(wait)))
                .body(ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS,
                        "Too many failed attempts; try again later"));
    }
}
