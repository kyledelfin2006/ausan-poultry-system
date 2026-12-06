package kyle.poultry.delivery.internal.web;

import static kyle.poultry.support.HttpApiClient.field;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import kyle.poultry.TestcontainersConfiguration;
import kyle.poultry.support.HttpApiClient;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * {@code POST /api/deliveries/quote} against real PostgreSQL: it prices a delivery exactly as creating it would, shows
 * each product's need against the branch, changes nothing, and refuses the same bad lines as create. Each test uses a
 * fresh branch so stock from other tests cannot leak in.
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class DeliveryQuoteTests {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;

    /** {@return a client for the running application} */
    HttpApiClient api() { return new HttpApiClient(port); }

    /** {@return a new branch with no stock} */
    long freshBranch() {
        return jdbc.queryForObject("insert into branch (name) values (?) returning id", Long.class, "quote-" + UUID.randomUUID());
    }

    /**
     * Looks up a seeded id.
     *
     * @param sql a query returning one id
     * @param arg its single argument
     * @return the id
     */
    long id(String sql, String arg) { return jdbc.queryForObject(sql, Long.class, arg); }

    /**
     * Buys stock at a branch.
     *
     * @param owner    the owner's token
     * @param branch   the branch
     * @param product  product name
     * @param quantity units bought
     * @throws Exception if the call fails
     */
    void buy(String owner, long branch, String product, int quantity) throws Exception {
        var r = api().call("POST", "/api/stock/movements", owner, """
                {"productId":%d,"branchId":%d,"type":"PURCHASE","quantityDelta":%d,"unitCost":10.00,"paymentMethod":"CASH","occurredOn":"2026-01-02"}"""
                .formatted(id("select id from product where name = ?", product), branch, quantity));
        assertThat(r.statusCode()).as(product).isEqualTo(201);
    }

    /** {@return the id of Package Small (24 chickens, 2 cages, 8 nipples, 4 feeders, 6 feed)} */
    long small() { return id("select id from sales_package where sku = ?", "PKG-RTL-SML"); }

    /**
     * Two Package Small with a price override: the total is computed by the server, every product need is listed with
     * the branch balance and shortfall, and nothing is saved.
     *
     * @throws Exception if a call fails
     */
    @Test
    void pricesTheLinesAndReportsShortfallsWithoutSavingAnything() throws Exception {
        var api = api();
        String owner = api.ownerToken();
        long branch = freshBranch();
        buy(owner, branch, "Chicken", 30);
        buy(owner, branch, "Cage", 10);
        long deliveriesBefore = jdbc.queryForObject("select count(*) from delivery", Long.class);
        long movementsBefore = jdbc.queryForObject("select count(*) from stock_movement where branch_id = ?", Long.class, branch);

        var quote = api.call("POST", "/api/deliveries/quote", owner, """
                {"fromBranchId":%d,"lines":[{"packageId":%d,"quantity":2,"unitPrice":65000.50}]}""".formatted(branch, small()));

        assertThat(quote.statusCode()).isEqualTo(200);
        assertThat(field(quote.body(), "total")).isEqualTo("130001.00");
        assertThat(quote.body()).contains("\"unitPrice\":65000.50", "\"lineTotal\":130001.00", "\"shortfall\":true");
        assertThat(quote.body())
                .contains("\"productName\":\"Chicken\",\"unit\":\"head\",\"required\":48,\"available\":30,\"shortfall\":18")
                .contains("\"productName\":\"Cage\",\"unit\":\"pc\",\"required\":4,\"available\":10,\"shortfall\":0")
                .contains("\"productName\":\"Feed\",\"unit\":\"bag\",\"required\":12,\"available\":0,\"shortfall\":12");
        // Read-only: no delivery and no stock movement came of it.
        assertThat(jdbc.queryForObject("select count(*) from delivery", Long.class)).isEqualTo(deliveriesBefore);
        assertThat(jdbc.queryForObject("select count(*) from stock_movement where branch_id = ?", Long.class, branch)).isEqualTo(movementsBefore);
    }

    /**
     * With enough stock the quote has no shortfall, and the delivery created from the same lines has exactly the
     * quoted total. An assistant may quote, since assistants create deliveries.
     *
     * @throws Exception if a call fails
     */
    @Test
    void theCreatedDeliveryHasTheQuotedTotal() throws Exception {
        var api = api();
        String owner = api.ownerToken();
        String assistant = api.login(api.createUser(owner, "ASSISTANT"), HttpApiClient.PASSWORD);
        long branch = freshBranch();
        for (String product : new String[] {"Chicken", "Cage", "Nipple", "Feeders", "Feed"}) buy(owner, branch, product, 100);
        String lines = "[{\"packageId\":%d,\"quantity\":3}]".formatted(small());

        var quote = api.call("POST", "/api/deliveries/quote", assistant, "{\"fromBranchId\":%d,\"lines\":%s}".formatted(branch, lines));
        assertThat(quote.statusCode()).isEqualTo(200);
        assertThat(quote.body()).contains("\"shortfall\":false");

        var created = api.call("POST", "/api/deliveries", assistant, """
                {"customerName":"Quote check","driverName":"D","fromBranchId":%d,"destination":"Here","paymentMethod":"CASH","lines":%s}"""
                .formatted(branch, lines));
        assertThat(created.statusCode()).isEqualTo(201);
        assertThat(field(created.body(), "total")).isEqualTo(field(quote.body(), "total")).isEqualTo("165000.00");
    }

    /**
     * The quote refuses what create refuses: an unknown package or branch (404), a repeated package (422), and an
     * empty or malformed body (400).
     *
     * @throws Exception if a call fails
     */
    @Test
    void refusesTheSameLinesAsCreate() throws Exception {
        var api = api();
        String owner = api.ownerToken();
        long branch = freshBranch();
        long small = small();
        assertThat(api.call("POST", "/api/deliveries/quote", owner,
                "{\"fromBranchId\":%d,\"lines\":[{\"packageId\":999999,\"quantity\":1}]}".formatted(branch)).statusCode()).isEqualTo(404);
        assertThat(api.call("POST", "/api/deliveries/quote", owner,
                "{\"fromBranchId\":999999,\"lines\":[{\"packageId\":%d,\"quantity\":1}]}".formatted(small)).statusCode()).isEqualTo(404);
        var duplicate = api.call("POST", "/api/deliveries/quote", owner,
                "{\"fromBranchId\":%d,\"lines\":[{\"packageId\":%d,\"quantity\":1},{\"packageId\":%d,\"quantity\":2}]}".formatted(branch, small, small));
        assertThat(duplicate.statusCode()).isEqualTo(422);
        assertThat(duplicate.body()).contains("RULE_VIOLATION", "listed twice");
        assertThat(api.call("POST", "/api/deliveries/quote", owner, "{\"fromBranchId\":%d,\"lines\":[]}".formatted(branch)).statusCode()).isEqualTo(400);
        assertThat(api.call("POST", "/api/deliveries/quote", owner,
                "{\"fromBranchId\":%d,\"lines\":[{\"packageId\":%d,\"quantity\":0}]}".formatted(branch, small)).statusCode()).isEqualTo(400);
    }
}
