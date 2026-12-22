package kyle.poultry.identity.internal.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Duration;
import java.time.Instant;
import kyle.poultry.identity.api.model.Role;
import kyle.poultry.identity.internal.model.LoginResponse;
import kyle.poultry.identity.internal.security.LoginThrottle;
import kyle.poultry.identity.internal.service.AuthService;
import kyle.poultry.identity.internal.service.UserService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.web.server.ResponseStatusException;

/**
 * Unit tests of the security log lines written by {@link AuthController#login}: failed and throttled logins are logged
 * with the attempted username and the caller's address, successes are not, the password never is, and a username
 * cannot forge extra log lines. The controller is called directly with mocked collaborators; no Spring context is needed.
 */
class AuthControllerSecurityLogTests {

    private static final String PASSWORD = "the-secret-guess-1";

    private final AuthService auth = mock(AuthService.class);
    private final LoginThrottle throttle = mock(LoginThrottle.class);
    private final AuthController controller =
            new AuthController(auth, throttle, mock(UserService.class), new SimpleMeterRegistry());
    private final Logger securityLog = (Logger) LoggerFactory.getLogger("kyle.poultry.security");
    private final ListAppender<ILoggingEvent> captured = new ListAppender<>();

    /** Lets every attempt through the throttle (a bare mock would answer a zero wait, which means blocked), and captures
     * everything the security logger writes during one test. */
    @BeforeEach
    void captureSecurityLog() {
        when(throttle.acquireLogin(anyString(), anyString())).thenReturn(null);
        captured.start();
        securityLog.addAppender(captured);
    }

    /** Detaches the capturing appender so other tests are unaffected. */
    @AfterEach
    void releaseSecurityLog() {
        securityLog.detachAppender(captured);
    }

    /**
     * Builds a login request coming from the given address.
     *
     * @param address the caller's address
     * @return the request
     */
    private static MockHttpServletRequest from(String address) {
        var request = new MockHttpServletRequest("POST", "/api/auth/login");
        request.setRemoteAddr(address);
        return request;
    }

    /** A wrong password is logged at WARN with the username and the source address, and without the password. */
    @Test
    void failedLoginIsLoggedWithUsernameAndAddress() {
        when(auth.login(anyString(), anyString())).thenThrow(new BadCredentialsException("Invalid username or password"));

        assertThatThrownBy(() -> controller.login(new AuthController.LoginRequest("maria", PASSWORD), from("203.0.113.7")))
                .isInstanceOf(ResponseStatusException.class);

        assertThat(captured.list).singleElement().satisfies(event -> {
            assertThat(event.getLevel()).isEqualTo(Level.WARN);
            assertThat(event.getFormattedMessage()).isEqualTo("Login failed for username 'maria' from 203.0.113.7")
                    .doesNotContain(PASSWORD);
        });
    }

    /** A blocked attempt is logged too, so a running guessing attack stays visible after the throttle kicks in. */
    @Test
    void throttledLoginIsLogged() {
        when(throttle.acquireLogin(anyString(), anyString())).thenReturn(Duration.ofMinutes(5));

        var response = controller.login(new AuthController.LoginRequest("maria", PASSWORD), from("203.0.113.7"));

        assertThat(response.getStatusCode().value()).isEqualTo(429);
        assertThat(captured.list).singleElement().satisfies(event -> {
            assertThat(event.getLevel()).isEqualTo(Level.WARN);
            assertThat(event.getFormattedMessage()).isEqualTo("Login throttled for username 'maria' from 203.0.113.7");
        });
    }

    /** Line breaks in a submitted username are replaced, so it cannot start a forged log line. */
    @Test
    void usernameCannotForgeLogLines() {
        when(auth.login(anyString(), anyString())).thenThrow(new BadCredentialsException("Invalid username or password"));

        assertThatThrownBy(() -> controller.login(
                new AuthController.LoginRequest("x\r\nLogin succeeded for owner", PASSWORD), from("203.0.113.7")))
                .isInstanceOf(ResponseStatusException.class);

        assertThat(captured.list).singleElement().satisfies(event -> assertThat(event.getFormattedMessage())
                .isEqualTo("Login failed for username 'x??Login succeeded for owner' from 203.0.113.7")
                .doesNotContain("\n").doesNotContain("\r"));
    }

    /** A successful login writes no security event, so the log only holds what needs attention, and is reported to the
     * throttle for the account and the address. */
    @Test
    void successfulLoginIsNotLogged() {
        when(auth.login(anyString(), anyString()))
                .thenReturn(new LoginResponse("token", Instant.parse("2026-12-22T08:00:00Z"), Role.ASSISTANT, "Maria"));

        var response = controller.login(new AuthController.LoginRequest("maria", PASSWORD), from("203.0.113.7"));

        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(captured.list).isEmpty();
        // The success is reported against both keys, so the address keeps its earlier failures but not this attempt.
        org.mockito.Mockito.verify(throttle).loginSucceeded(
                LoginThrottle.key("maria", "203.0.113.7"), LoginThrottle.addressKey("203.0.113.7"));
    }
}
