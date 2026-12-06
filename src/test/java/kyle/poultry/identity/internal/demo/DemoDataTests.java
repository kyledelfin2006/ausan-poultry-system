package kyle.poultry.identity.internal.demo;

import static kyle.poultry.support.HttpApiClient.field;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.Callable;
import kyle.poultry.TestcontainersConfiguration;
import kyle.poultry.support.HttpApiClient;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

/**
 * Demo mode against real PostgreSQL: the first start seeds the documented accounts and a delivery in every state, and
 * a reset by the owner throws away everything added since and restores exactly that state, audit log included.
 */
@Tag("integration")
@ActiveProfiles("demo")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class DemoDataTests {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;

    /** {@return a client for the running application} */
    HttpApiClient api() { return new HttpApiClient(port); }

    /**
     * Counts rows with a query.
     *
     * @param sql a count query
     * @return the count
     */
    long count(String sql) { return jdbc.queryForObject(sql, Long.class); }

    /**
     * The seeded state: the two accounts (and not the bootstrap owner), three light deliveries (two done, one on the
     * road) with nothing cancelled or returned, no negative sales today, and a low-stock product.
     *
     * @throws Exception if a call fails
     */
    void assertSeededState() throws Exception {
        assertThat(count("select count(*) from app_user")).isEqualTo(2);
        var api = api();
        String owner = api.login(DemoMode.OWNER.username(), DemoMode.OWNER.password());
        api.login(DemoMode.ASSISTANT.username(), DemoMode.ASSISTANT.password());

        String summary = api.call("GET", "/api/deliveries/summary", owner, null).body();
        assertThat(summary).contains("\"active\":1", "\"done\":2", "\"cancelled\":0", "\"returned\":0");
        String dashboard = api.call("GET", "/api/reports/dashboard", owner, null).body();
        // Nothing is cancelled, so no money is held, and reversals must not push today's sales below zero.
        assertThat(field(dashboard, "retainedOnCancelledDeliveries")).isEqualTo("0.00");
        assertThat(dashboard).doesNotContain("\"netSales\":-");
        assertThat(api.call("GET", "/api/stock/summary?lowOnly=true", owner, null).body()).contains("Water jug");
    }

    /**
     * First start seeds; a reset removes a product, a user and their audit rows added afterwards and seeds again.
     *
     * @throws Exception if a call fails
     */
    @Test
    void seedsOnFirstStartAndResetRestoresTheDefaults() throws Exception {
        assertSeededState();
        var api = api();
        String owner = api.login(DemoMode.OWNER.username(), DemoMode.OWNER.password());
        assertThat(api.call("GET", "/api/demo", null, null).body()).contains("\"enabled\":true", "demo-owner-pass");

        // Changes made while using the demo: a new product (audited) and a new user.
        assertThat(api.call("POST", "/api/products", owner, "{\"name\":\"Heat lamp\",\"unit\":\"pc\"}").statusCode()).isEqualTo(201);
        api.createUser(owner, "ASSISTANT");
        long auditBefore = count("select count(*) from audit_log");

        // An assistant may not reset.
        String assistant = api.login(DemoMode.ASSISTANT.username(), DemoMode.ASSISTANT.password());
        assertThat(api.call("POST", "/api/demo/reset", assistant, null).statusCode()).isEqualTo(403);

        var reset = api.call("POST", "/api/demo/reset", owner, null);
        assertThat(reset.statusCode()).isEqualTo(200);
        // Every session ends: tokens issued before the reset belong to the old accounts, even with the same ids.
        assertThat(api.call("GET", "/api/auth/me", owner, null).statusCode()).isEqualTo(401);
        assertThat(api.call("GET", "/api/auth/me", assistant, null).statusCode()).isEqualTo(401);

        assertThat(count("select count(*) from product where name = 'Heat lamp'")).isZero();
        assertThat(count("select count(*) from audit_log")).isLessThan(auditBefore);
        assertSeededState();
        // The append-only trigger came back with the schema: the audit log still refuses deletes.
        Callable<Integer> delete = () -> jdbc.update("delete from audit_log");
        assertThat(org.assertj.core.api.Assertions.catchThrowable(delete::call)).isNotNull();
    }

    /**
     * Clearing empties every business table (deliveries, stock, money, sample audit history) so every quantity is 0,
     * keeps what a fresh install has (the catalog with the named branches, and both accounts so someone can sign in),
     * and ends every session. Afterwards the defaults are restored so test order does not matter.
     *
     * @throws Exception if a call fails
     */
    @Test
    void clearLeavesAnEmptySystemWithTheAccountsAndCatalog() throws Exception {
        var api = api();
        String owner = api.login(DemoMode.OWNER.username(), DemoMode.OWNER.password());
        String assistant = api.login(DemoMode.ASSISTANT.username(), DemoMode.ASSISTANT.password());
        assertThat(api.call("POST", "/api/demo/clear", assistant, null).statusCode()).isEqualTo(403);
        assertThat(count("select count(*) from delivery")).isPositive();

        assertThat(api.call("POST", "/api/demo/clear", owner, null).statusCode()).isEqualTo(200);

        // Every earlier session is over.
        assertThat(api.call("GET", "/api/auth/me", owner, null).statusCode()).isEqualTo(401);
        for (String table : new String[] {"delivery", "stock_movement", "stock_balance", "financial_entry", "stock_reorder_level"})
            assertThat(count("select count(*) from " + table)).as(table).isZero();
        assertThat(count("select count(*) from app_user")).isEqualTo(2);
        assertThat(count("select count(*) from product")).isEqualTo(6);
        assertThat(jdbc.queryForList("select name from branch order by id", String.class)).containsExactly("Aklan Branch", "Antique Branch");

        String fresh = api.login(DemoMode.OWNER.username(), DemoMode.OWNER.password());
        assertThat(api.call("GET", "/api/deliveries/summary", fresh, null).body()).contains("\"total\":0");
        assertThat(api.call("GET", "/api/stock/summary?lowOnly=true", fresh, null).body()).isEqualTo("[]");

        // Put the defaults back for the other test in this class.
        assertThat(api.call("POST", "/api/demo/reset", fresh, null).statusCode()).isEqualTo(200);
        assertSeededState();
    }
}
