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
     * The seeded state: the two accounts (and not the bootstrap owner), deliveries in every state, money still held on
     * the cancelled and returned ones, and a low-stock product.
     *
     * @throws Exception if a call fails
     */
    void assertSeededState() throws Exception {
        assertThat(count("select count(*) from app_user")).isEqualTo(2);
        var api = api();
        String owner = api.login(DemoMode.OWNER.username(), DemoMode.OWNER.password());
        api.login(DemoMode.ASSISTANT.username(), DemoMode.ASSISTANT.password());

        String summary = api.call("GET", "/api/deliveries/summary", owner, null).body();
        assertThat(summary).contains("\"active\":1", "\"done\":2", "\"cancelled\":1", "\"returned\":1");
        // 70,000 cancelled and not refunded + 160,000 returned less a 100,000 refund.
        String dashboard = api.call("GET", "/api/reports/dashboard", owner, null).body();
        assertThat(field(dashboard, "retainedOnCancelledDeliveries")).isEqualTo("130000.00");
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
}
