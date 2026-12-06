package kyle.poultry.identity.internal.demo;

import com.zaxxer.hikari.HikariDataSource;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.Comparator;
import java.util.List;
import javax.sql.DataSource;
import kyle.poultry.identity.api.demo.DemoAccounts;
import kyle.poultry.identity.api.demo.DemoSeedStep;
import kyle.poultry.identity.api.model.Actor;
import kyle.poultry.identity.internal.model.UserView;
import kyle.poultry.identity.internal.service.UserService;
import kyle.poultry.shared.error.ConflictException;
import kyle.poultry.shared.error.NotFoundException;
import org.flywaydb.core.Flyway;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Seeds and resets demo data. Seeding creates the two demo accounts and runs every module's {@link DemoSeedStep} in
 * one transaction, so a failed seed leaves nothing behind. Reset drops the whole schema with Flyway and migrates it
 * again: the append-only rules and audit triggers are never bypassed, they are simply recreated.
 */
@Service
public class DemoDataService {
    private static final Logger log = LoggerFactory.getLogger(DemoDataService.class);

    /** Advisory lock key for "a reset is running"; session-level locks live outside the schema, so clean keeps it. */
    private static final long RESET_LOCK = 0x4155_5341_4E44_454DL;

    private final DemoMode mode;
    private final UserService users;
    private final List<DemoSeedStep> steps;
    private final TransactionTemplate transactions;
    private final ObjectProvider<Flyway> flyway;
    private final DataSource dataSource;
    private final JdbcTemplate jdbc;

    /**
     * Creates the service.
     *
     * @param mode         whether demo mode is on
     * @param users        creates the demo accounts
     * @param steps        every module's seed step (only registered in demo mode)
     * @param transactions runs the whole seed as one transaction
     * @param flyway       drops and rebuilds the schema on reset
     * @param dataSource   holds the reset lock
     * @param jdbc         reads and sets token versions around a reset
     */
    DemoDataService(DemoMode mode, UserService users, List<DemoSeedStep> steps, TransactionTemplate transactions,
                    ObjectProvider<Flyway> flyway, DataSource dataSource, JdbcTemplate jdbc) {
        this.mode = mode;
        this.users = users;
        this.steps = steps.stream().sorted(Comparator.comparingInt(DemoSeedStep::order)).toList();
        this.transactions = transactions;
        this.flyway = flyway;
        this.dataSource = dataSource;
        this.jdbc = jdbc;
    }

    /**
     * Seeds the demo data into an empty database.
     *
     * @throws NotFoundException when demo mode is off
     */
    public void seed() {
        requireEnabled();
        seed(0, true);
    }

    /**
     * Creates the demo accounts with the given token version and, when asked, every module's sample data.
     *
     * @param tokenVersion   the version every account starts at
     * @param withSampleData false for a cleared database: accounts only, every quantity and amount at 0
     */
    private void seed(int tokenVersion, boolean withSampleData) {
        transactions.executeWithoutResult(status -> {
            // Owner first so the owner is user id 1 after every reset.
            Actor owner = create(DemoMode.OWNER);
            Actor assistant = create(DemoMode.ASSISTANT);
            var accounts = new DemoAccounts(owner, assistant);
            if (withSampleData) steps.forEach(step -> step.seed(accounts));
            // Recreated accounts reuse the old ids, so tokens are told apart by version instead (see rebuild()).
            if (tokenVersion > 0) jdbc.update("update app_user set token_version = ?", tokenVersion);
        });
        log.info(withSampleData ? "Seeded demo data with {} module steps" : "Created the demo accounts only ({} sample steps skipped)", steps.size());
    }

    /**
     * Wipes every record and seeds the demo data again. Every existing session ends: the recreated accounts start at
     * a token version above any token issued before.
     *
     * @throws NotFoundException  when demo mode is off (the endpoint behaves as if it did not exist)
     * @throws ConflictException  when another reset or clear is already running
     */
    public void reset() {
        rebuild(true);
        log.warn("Demo data was reset to its defaults");
    }

    /**
     * Wipes every record and leaves the system empty: no deliveries, stock, money or audit entries, so every quantity
     * and amount is 0. Kept: the two demo accounts (so someone can still sign in) and the catalog the migrations
     * create (products, branches, packages), exactly as on a fresh install. Every existing session ends.
     *
     * @throws NotFoundException  when demo mode is off
     * @throws ConflictException  when another reset or clear is already running
     */
    public void clear() {
        rebuild(false);
        log.warn("Demo data was cleared");
    }

    /**
     * Drops and rebuilds the schema with Flyway, then creates the accounts and, when asked, the sample data.
     *
     * @param withSampleData true to seed every module's sample records
     */
    private void rebuild(boolean withSampleData) {
        requireEnabled();
        // A dedicated connection holds a session-level advisory lock for the whole rebuild, across Flyway's own
        // connections, so two rebuilds can never interleave (no Java lock, per AGENTS.md).
        try (Connection lock = dataSource.getConnection()) {
            if (!tryLock(lock)) throw new ConflictException("A demo reset is already running");
            try {
                // Old tokens carry at most this version; the new accounts start above it, so every one is refused.
                Integer highest = jdbc.queryForObject("select coalesce(max(token_version), 0) from app_user", Integer.class);
                Flyway migrations = flyway.getObject();
                migrations.clean();
                migrations.migrate();
                // Pooled connections may hold prepared statements planned against the dropped tables; replace them.
                if (dataSource instanceof HikariDataSource hikari && hikari.getHikariPoolMXBean() != null)
                    hikari.getHikariPoolMXBean().softEvictConnections();
                seed(highest == null ? 1 : highest + 1, withSampleData);
            } finally {
                unlock(lock);
            }
        } catch (SQLException e) {
            throw new IllegalStateException("Could not rebuild demo data", e);
        }
    }

    private Actor create(DemoMode.Account account) {
        UserView user = users.create(account.username(), account.password(), account.displayName(), account.role(), false);
        return new Actor(user.id(), account.role());
    }

    private void requireEnabled() {
        if (!mode.enabled()) throw new NotFoundException("Demo mode is not enabled");
    }

    private static boolean tryLock(Connection c) throws SQLException {
        try (var st = c.prepareStatement("select pg_try_advisory_lock(?)")) {
            st.setLong(1, RESET_LOCK);
            try (var rs = st.executeQuery()) {
                return rs.next() && rs.getBoolean(1);
            }
        }
    }

    private static void unlock(Connection c) throws SQLException {
        try (var st = c.prepareStatement("select pg_advisory_unlock(?)")) {
            st.setLong(1, RESET_LOCK);
            st.execute();
        }
    }
}
