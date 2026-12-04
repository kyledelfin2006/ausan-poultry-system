package kyle.poultry.identity.internal.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import java.util.List;
import javax.sql.DataSource;
import kyle.poultry.identity.internal.service.UserService;
import kyle.poultry.shared.error.NotFoundException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.transaction.support.TransactionTemplate;

/** Demo mode is opt-in, never runs with prod, and does nothing at all while it is off. */
class DemoModeTests {

    /**
     * Builds the mode for a set of active profiles.
     *
     * @param profiles the active profiles
     * @return the mode
     */
    private static DemoMode mode(String... profiles) {
        var env = new MockEnvironment();
        env.setActiveProfiles(profiles);
        return new DemoMode(env);
    }

    /** Without the demo profile there are no demo logins to show. */
    @Test
    void isOffByDefaultAndListsNoAccounts() {
        var mode = mode();
        assertThat(mode.enabled()).isFalse();
        assertThat(mode.accounts()).isEmpty();
    }

    /** The demo profile lists the owner first, then the assistant. */
    @Test
    void demoProfileListsTheTwoAccounts() {
        var mode = mode("demo");
        assertThat(mode.enabled()).isTrue();
        assertThat(mode.accounts()).containsExactly(DemoMode.OWNER, DemoMode.ASSISTANT);
    }

    /** A reset wipes everything, so demo and prod together refuse to start. */
    @Test
    void refusesToRunWithTheProdProfile() {
        assertThatThrownBy(() -> mode("demo", "prod")).isInstanceOf(IllegalStateException.class).hasMessageContaining("prod");
    }

    /** Demo passwords satisfy the password policy (10 to 72 characters), or seeding would fail at startup. */
    @Test
    void demoPasswordsMeetThePasswordPolicy() {
        for (var account : List.of(DemoMode.OWNER, DemoMode.ASSISTANT))
            assertThat(account.password().length()).as(account.username()).isBetween(10, 72);
    }

    /** With demo mode off, seed and reset answer 404 and never touch users, Flyway or the database. */
    @Test
    @SuppressWarnings("unchecked")
    void seedAndResetAreRefusedWhenDemoModeIsOff() {
        UserService users = mock(UserService.class);
        ObjectProvider<org.flywaydb.core.Flyway> flyway = mock(ObjectProvider.class);
        DataSource dataSource = mock(DataSource.class);
        var service = new DemoDataService(mode(), users, List.of(), mock(TransactionTemplate.class), flyway, dataSource,
                mock(org.springframework.jdbc.core.JdbcTemplate.class));

        assertThatThrownBy(service::seed).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(service::reset).isInstanceOf(NotFoundException.class);
        verifyNoInteractions(users, flyway, dataSource);
    }
}
