package kyle.poultry.stock.internal.demo;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Map;
import java.util.stream.Collectors;
import kyle.poultry.catalog.api.CatalogApi;
import kyle.poultry.catalog.api.model.ProductView;
import kyle.poultry.finance.api.model.PaymentMethod;
import kyle.poultry.identity.api.demo.DemoAccounts;
import kyle.poultry.identity.api.demo.DemoSeedStep;
import kyle.poultry.identity.api.model.Actor;
import kyle.poultry.stock.api.StockApi;
import kyle.poultry.stock.api.model.MovementType;
import kyle.poultry.stock.api.model.StockCommand;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Demo stock: purchases at both branches two weeks ago (a large starting inventory), one purchase by the
 * assistant, and a water-jug reorder level above its balance so the low-stock alert has something to show.
 */
@Component
@Profile("demo")
class StockDemoSeed implements DemoSeedStep {
    /** Branch ids as the catalog migration creates them. */
    static final long BRANCH_1 = 1, BRANCH_2 = 2;

    private final StockApi stock;
    private final CatalogApi catalog;
    private final Clock clock;

    /**
     * Creates the step.
     *
     * @param stock   records the movements
     * @param catalog finds products by name
     * @param clock   the business clock
     */
    StockDemoSeed(StockApi stock, CatalogApi catalog, Clock clock) {
        this.stock = stock;
        this.catalog = catalog;
        this.clock = clock;
    }

    /** {@return 100: stock exists before deliveries take it} */
    @Override
    public int order() { return 100; }

    /**
     * Records the demo purchases and reorder level.
     *
     * @param accounts the demo users
     */
    @Override
    public void seed(DemoAccounts accounts) {
        Map<String, Long> ids = catalog.products().stream().collect(Collectors.toMap(ProductView::name, ProductView::id));
        LocalDate twoWeeksAgo = LocalDate.now(clock).minusDays(14);
        Actor owner = accounts.owner();
        // Stock-heavy on purpose: about 650,000 PHP per branch, enough for two Commercial packages each, so the owner
        // can sell, cancel and adjust freely. Unit costs are plausible PHP prices.
        for (long branch : new long[] {BRANCH_1, BRANCH_2}) {
            buy(ids, "Chicken", branch, 1200, "180.00", twoWeeksAgo, owner, PaymentMethod.CASH);
            buy(ids, "Cage", branch, 40, "1500.00", twoWeeksAgo, owner, PaymentMethod.BANK_TRANSFER);
            buy(ids, "Nipple", branch, 500, "25.00", twoWeeksAgo, owner, PaymentMethod.CASH);
            buy(ids, "Feeders", branch, 120, "350.00", twoWeeksAgo, owner, PaymentMethod.CASH);
            buy(ids, "Feed", branch, 200, "1600.00", twoWeeksAgo, owner, PaymentMethod.BANK_TRANSFER);
        }
        // Recorded by the assistant within their 7-day backdating window.
        buy(ids, "Water jug", BRANCH_1, 4, "220.00", LocalDate.now(clock).minusDays(2), accounts.assistant(), PaymentMethod.GCASH);
        stock.setReorderLevel(ids.get("Water jug"), 10, owner);
    }

    private void buy(Map<String, Long> ids, String product, long branch, long quantity, String unitCost, LocalDate on,
                     Actor actor, PaymentMethod method) {
        stock.record(new StockCommand(ids.get(product), branch, MovementType.PURCHASE, quantity, new BigDecimal(unitCost),
                null, on, method), actor);
    }
}
