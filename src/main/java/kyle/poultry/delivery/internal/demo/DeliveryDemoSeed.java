package kyle.poultry.delivery.internal.demo;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import kyle.poultry.catalog.api.CatalogApi;
import kyle.poultry.catalog.api.model.PackageView;
import kyle.poultry.delivery.internal.model.CreateRequest;
import kyle.poultry.delivery.internal.model.DeliveryView;
import kyle.poultry.delivery.internal.model.LineRequest;
import kyle.poultry.delivery.internal.service.DeliveryService;
import kyle.poultry.finance.api.model.PaymentMethod;
import kyle.poultry.identity.api.demo.DemoAccounts;
import kyle.poultry.identity.api.demo.DemoSeedStep;
import kyle.poultry.identity.api.model.Actor;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * Three light demo deliveries: two done and one on the road. They go through {@link DeliveryService}, so stock, sales, cost of goods and payments are real.
 */
@Component
@Profile("demo")
class DeliveryDemoSeed implements DemoSeedStep {
    private static final long BRANCH_1 = 1, BRANCH_2 = 2;

    private final DeliveryService deliveries;
    private final CatalogApi catalog;
    private final Clock clock;

    /**
     * Creates the step.
     *
     * @param deliveries creates and moves the deliveries
     * @param catalog    finds the packages by SKU
     * @param clock      the business clock
     */
    DeliveryDemoSeed(DeliveryService deliveries, CatalogApi catalog, Clock clock) {
        this.deliveries = deliveries;
        this.catalog = catalog;
        this.clock = clock;
    }

    /** {@return 200: after stock (100) exists} */
    @Override
    public int order() { return 200; }

    /**
     * Creates the demo deliveries.
     *
     * @param accounts the demo users
     */
    @Override
    public void seed(DemoAccounts accounts) {
        Map<String, Long> packages = catalog.packages().stream().collect(Collectors.toMap(PackageView::sku, PackageView::id));
        long small = packages.get("PKG-RTL-SML"), medium = packages.get("PKG-RTL-MED");
        Actor owner = accounts.owner(), assistant = accounts.assistant();

        // Three light deliveries and no cancel, return or refund: those reverse on the day they happen, so seeding
        // them against backdated sales would put negative sales on today's dashboard.
        var first = create(owner, "Santos Farm", "Mario Cruz", BRANCH_1, "Tanauan, Batangas", at(2, 9), PaymentMethod.CASH, small, 1);
        deliveries.markDone(first.id(), at(2, 15), owner);

        var second = create(assistant, "Villanueva Agri", "Ben Ramos", BRANCH_2, "Lipa City", at(1, 7), PaymentMethod.GCASH, medium, 1);
        deliveries.markDone(second.id(), at(1, 13), assistant);

        // Still on the road, so the dashboard has one open delivery.
        create(assistant, "Mendoza Farms", "Ben Ramos", BRANCH_1, "Malvar",
                clock.instant().minus(Duration.ofHours(2)), PaymentMethod.CASH, small, 1);
    }

    private DeliveryView create(Actor actor, String customer, String driver, long branch, String destination, Instant startedAt,
                                PaymentMethod method, long packageId, long quantity) {
        // A null price means the package's list price.
        return deliveries.create(new CreateRequest(customer, driver, branch, destination, startedAt, method,
                List.of(new LineRequest(packageId, quantity, null))), actor);
    }

    /** {@return the instant at the given hour, the given number of Manila days ago} */
    private Instant at(int daysAgo, int hour) {
        return LocalDate.now(clock).minusDays(daysAgo).atTime(LocalTime.of(hour, 0)).atZone(clock.getZone()).toInstant();
    }
}
