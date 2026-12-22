package kyle.poultry.identity.internal.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * In-memory limiter: after {@link #MAX_FAILURES} consecutive failures inside a {@link #WINDOW}, the key (lower-cased
 * username + remote address) is blocked until the window, which starts at the first failure, ends. A success resets it.
 * Logins are also counted per remote address alone ({@link #addressKey}): after {@code app.login.address-max-failures} (default
 * {@value #ADDRESS_MAX_FAILURES}) failures across any usernames the address is blocked too, so one client cannot spray a few guesses at every account. A success
 * does not reset that count (one valid account must not launder an attack); it only takes back its own attempt.
 * Thread-safe (one lock; operations are tiny) and bounded: expired entries are evicted, and at most {@link #MAX_KEYS}
 * keys are kept, dropping the oldest windows that are not blocked first. Internal to the identity module; used by {@code AuthController} only. State is
 * per application instance and is lost on restart.
 */
@Component
public class LoginThrottle {
    /** Failures allowed inside one window before the key is blocked. */
    public static final int MAX_FAILURES = 5;
    /**
     * Default number of failed logins allowed from one address, across all usernames, inside one window
     * ({@code app.login.address-max-failures}). Well above what a shared office connection produces by mistyping, well
     * below what guessing many accounts needs.
     */
    public static final int ADDRESS_MAX_FAILURES = 20;
    /** Length of the window, counted from the first failure. */
    static final Duration WINDOW = Duration.ofMinutes(15);
    /** Upper bound on tracked keys, so an attacker cannot exhaust memory with random usernames. */
    static final int MAX_KEYS = 10_000;

    /**
     * Failure count for one key.
     *
     * @param windowStart when the first failure of the current window happened
     * @param failures    number of failures in the current window
     * @param limit       failures at which the key is blocked
     */
    private record Attempts(Instant windowStart, int failures, int limit) {
        /** {@return true once the failures reach the limit} */
        boolean blocked() { return failures >= limit; }
    }

    private final Clock clock;
    /** Failed logins allowed from one address inside one window. */
    private final int addressMaxFailures;
    /** Ordered by window start (a key is re-inserted when its window restarts), so eviction scans from the head. */
    private final LinkedHashMap<String, Attempts> entries = new LinkedHashMap<>();

    /**
     * Creates the throttle.
     *
     * @param clock              source of "now"; tests supply a controllable clock
     * @param addressMaxFailures failed logins allowed from one address per window, at least {@link #MAX_FAILURES} so
     *                           the per-account limit is still the one a single user meets first
     * @throws IllegalArgumentException when the address limit is below the per-account limit
     */
    LoginThrottle(Clock clock, @Value("${app.login.address-max-failures:" + ADDRESS_MAX_FAILURES + "}") int addressMaxFailures) {
        if (addressMaxFailures < MAX_FAILURES)
            throw new IllegalArgumentException("app.login.address-max-failures must be at least " + MAX_FAILURES);
        this.clock = clock;
        this.addressMaxFailures = addressMaxFailures;
    }

    /**
     * Builds the throttle key for a login attempt. The key is a SHA-256 digest, so its size never depends on what the
     * caller submitted and an oversized username cannot pin memory.
     *
     * @param username      the submitted username (case and surrounding spaces are ignored)
     * @param remoteAddress the caller's address
     * @return the combined key
     */
    public static String key(String username, String remoteAddress) {
        return digest((username == null ? "" : username.strip().toLowerCase(Locale.ROOT)) + "|" + remoteAddress);
    }

    /**
     * Builds a key for another guarded action (for example changing a password), separate from login keys.
     *
     * @param action  a short action name
     * @param subject who or what is being protected (for example a user id)
     * @return the key
     */
    public static String key(String action, long subject) { return digest(action + "#" + subject); }

    /**
     * Builds the key that counts failed logins from one address, whatever the username. Login keys always contain a
     * {@code |} and addresses never do, so this key cannot equal a username + address key.
     *
     * @param remoteAddress the caller's address
     * @return the key
     */
    public static String addressKey(String remoteAddress) { return digest("address#" + remoteAddress); }

    private static String digest(String text) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);   // every JVM must provide SHA-256
        }
    }

    /**
     * Atomically checks and reserves one attempt: if the key is blocked nothing changes; otherwise the attempt is
     * counted as a failure straight away. Call {@link #recordSuccess} when the attempt succeeds. Because the check and
     * the count happen under one lock, parallel requests cannot all pass the check before any is counted.
     *
     * @param key the key from {@link #key(String, String)}
     * @return the time left until attempts are allowed again, or null when the attempt was reserved
     */
    public synchronized Duration acquire(String key) {
        Duration wait = blockedFor(key);
        if (wait != null) return wait;
        return reserve(key, MAX_FAILURES);
    }

    /**
     * Atomically checks and reserves one login attempt against both its account key and its address key: if either is
     * blocked nothing changes; otherwise the attempt is counted as a failure on both. Call {@link #loginSucceeded} when
     * the password turns out to be right.
     *
     * @param accountKey the key from {@link #key(String, String)}
     * @param addressKey the key from {@link #addressKey(String)}
     * @return the time left until attempts are allowed again, or null when the attempt was reserved
     */
    public synchronized Duration acquireLogin(String accountKey, String addressKey) {
        // Check both before counting either, so a refused attempt leaves no trace on the other key.
        Duration wait = blockedFor(addressKey);
        if (wait == null) wait = blockedFor(accountKey);
        if (wait != null) return wait;
        wait = reserve(addressKey, addressMaxFailures);
        if (wait != null) return wait;
        wait = reserve(accountKey, MAX_FAILURES);
        // The account key could not be stored (table full of blocks): the attempt does not happen, so take it back.
        if (wait != null) release(addressKey);
        return wait;
    }

    /**
     * Records a successful login: the account's failures are forgotten, and the attempt reserved on the address is taken
     * back, while the address's earlier failures stay counted.
     *
     * @param accountKey the key from {@link #key(String, String)}
     * @param addressKey the key from {@link #addressKey(String)}
     */
    public synchronized void loginSucceeded(String accountKey, String addressKey) {
        entries.remove(accountKey);
        release(addressKey);
    }

    /**
     * Counts one attempt for a key that is not blocked.
     *
     * @param key   the key
     * @param limit failures at which the key is blocked, used when the key is new
     * @return null when counted, or how long to wait when the key could not be tracked
     */
    private Duration reserve(String key, int limit) {
        // Fail closed: when the table is full of blocked keys a new key cannot be tracked, so it must not be let through
        // unlimited. Wait until the oldest block ends, which frees a slot.
        if (!track(key, limit)) {
            Instant now = clock.instant();
            Instant frees = entries.values().iterator().next().windowStart().plus(WINDOW);
            Duration wait = Duration.between(now, frees);
            return wait.isNegative() || wait.isZero() ? Duration.ofSeconds(1) : wait;
        }
        return null;
    }

    /**
     * Takes back one counted attempt, forgetting the key when none is left.
     *
     * @param key the key
     */
    private void release(String key) {
        var a = entries.get(key);
        if (a == null) return;
        if (a.failures() <= 1) entries.remove(key);
        // Same window and position: only the count changes.
        else entries.put(key, new Attempts(a.windowStart(), a.failures() - 1, a.limit()));
    }

    /**
     * Tells whether the key may try to log in now.
     *
     * @param key the key from {@link #key(String, String)}
     * @return the time left until attempts are allowed again, or null if this key may try now
     */
    synchronized Duration blockedFor(String key) {
        Instant now = clock.instant();
        evict(now);
        var a = entries.get(key);
        if (a == null || !a.blocked()) return null;
        return Duration.between(now, a.windowStart().plus(WINDOW));
    }

    /**
     * Counts one failed login for the key, starting a new window if there is none.
     *
     * @param key the key from {@link #key(String, String)}
     */
    synchronized void recordFailure(String key) { track(key, MAX_FAILURES); }

    /**
     * Counts one failure for the key. At the key cap the oldest key that is not blocked is dropped first, so a flood of
     * new keys cannot clear active blocks.
     *
     * @param key   the key from {@link #key(String, String)}
     * @param limit failures at which the key is blocked, used when the key is new
     * @return false when the key is new, the table is full and every tracked key is blocked, so it could not be stored
     */
    private boolean track(String key, int limit) {
        Instant now = clock.instant();
        evict(now);
        var a = entries.get(key);
        if (a != null) {
            // Same window: keep its start so the block ends 15 minutes after the FIRST failure.
            entries.put(key, new Attempts(a.windowStart(), a.failures() + 1, a.limit()));
            return true;
        }
        if (entries.size() >= MAX_KEYS && !dropOldestUnblocked()) return false;
        entries.put(key, new Attempts(now, 1, limit));
        return true;
    }

    /** {@return true if an unblocked key was removed, false when every tracked key is blocked} */
    private boolean dropOldestUnblocked() {
        for (var e : entries.entrySet()) {
            if (!e.getValue().blocked()) { entries.remove(e.getKey()); return true; }
        }
        return false;
    }

    /**
     * Forgets the key's failures after a successful login.
     *
     * @param key the key from {@link #key(String, String)}
     */
    public synchronized void recordSuccess(String key) { entries.remove(key); }

    /** {@return how many keys are currently tracked (for tests)} */
    synchronized int size() { return entries.size(); }

    /**
     * Removes windows that have ended. Entries are ordered by start time, so scanning stops at the first live one.
     *
     * @param now the current time
     */
    private void evict(Instant now) {
        Iterator<Map.Entry<String, Attempts>> it = entries.entrySet().iterator();
        while (it.hasNext()) {
            if (it.next().getValue().windowStart().plus(WINDOW).isAfter(now)) break;
            it.remove();
        }
    }
}
