package kyle.poultry.identity.internal.demo;

import java.util.List;
import kyle.poultry.identity.api.model.Role;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

/**
 * Whether the application runs in demo mode ({@code demo} profile), and the fixed demo accounts. Demo mode seeds
 * sample data and allows a full reset, so it refuses to start together with the {@code prod} profile.
 */
@Component
public class DemoMode {

    /**
     * A demo login. The passwords are public on purpose: they only exist in demo mode, which never runs in production.
     *
     * @param username    login name
     * @param password    login password
     * @param displayName name shown in the UI
     * @param role        authorization level
     */
    public record Account(String username, String password, String displayName, Role role) {}

    /** The demo owner, created first so it gets user id 1 after every reset. */
    public static final Account OWNER = new Account("owner", "demo-owner-pass", "Demo Owner", Role.OWNER);

    /** The demo assistant. */
    public static final Account ASSISTANT = new Account("assistant", "demo-assistant-pass", "Demo Assistant", Role.ASSISTANT);

    private final boolean enabled;

    /**
     * Reads the active profiles.
     *
     * @param environment the Spring environment
     * @throws IllegalStateException when both {@code demo} and {@code prod} are active
     */
    DemoMode(Environment environment) {
        this.enabled = environment.acceptsProfiles(Profiles.of("demo"));
        // A reset wipes every record; a production database must never be reachable by it.
        if (enabled && environment.acceptsProfiles(Profiles.of("prod")))
            throw new IllegalStateException("The demo profile cannot run together with the prod profile");
    }

    /** {@return true when the demo profile is active} */
    public boolean enabled() { return enabled; }

    /** {@return the demo accounts when enabled, otherwise none} */
    public List<Account> accounts() { return enabled ? List.of(OWNER, ASSISTANT) : List.of(); }
}
