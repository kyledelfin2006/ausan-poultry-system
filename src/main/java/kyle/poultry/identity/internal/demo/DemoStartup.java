package kyle.poultry.identity.internal.demo;

import kyle.poultry.identity.internal.service.UserService;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Seeds demo data on the first start in demo mode. Runs before the owner bootstrap, which then finds users and does
 * nothing, so a demo database has exactly the two documented accounts.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class DemoStartup implements ApplicationRunner {
    private final DemoMode mode;
    private final UserService users;
    private final DemoDataService demo;

    /**
     * Creates the runner.
     *
     * @param mode  whether demo mode is on
     * @param users tells whether the database is empty
     * @param demo  seeds the data
     */
    DemoStartup(DemoMode mode, UserService users, DemoDataService demo) {
        this.mode = mode;
        this.users = users;
        this.demo = demo;
    }

    /**
     * Seeds when demo mode is on and the database has no users; never touches existing data.
     *
     * @param args startup arguments (unused)
     */
    @Override
    public void run(ApplicationArguments args) {
        if (mode.enabled() && users.count() == 0) demo.seed();
    }
}
