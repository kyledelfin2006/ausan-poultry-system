package kyle.poultry.identity.api.demo;

/**
 * One module's share of the demo data, run only when the {@code demo} profile is active. Each module seeds its own
 * records through its own services, so demo data obeys every business rule and no module writes another's tables.
 * The identity module creates the accounts and then runs the steps in {@link #order()} inside one transaction.
 */
public interface DemoSeedStep {

    /**
     * Position in the run; lower runs first. Stock (100) must come before deliveries (200), which take stock.
     *
     * @return the order key
     */
    int order();

    /**
     * Adds this module's demo records.
     *
     * @param accounts the demo users to act as
     */
    void seed(DemoAccounts accounts);
}
