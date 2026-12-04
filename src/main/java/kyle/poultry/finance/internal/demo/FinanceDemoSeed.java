package kyle.poultry.finance.internal.demo;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import kyle.poultry.finance.api.FinanceApi;
import kyle.poultry.finance.api.model.PaymentMethod;
import kyle.poultry.identity.api.demo.DemoAccounts;
import kyle.poultry.identity.api.demo.DemoSeedStep;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Demo expenses: a truck fuel top-up by the assistant and a weekly wage payment by the owner. */
@Component
@Profile("demo")
class FinanceDemoSeed implements DemoSeedStep {
    private final FinanceApi finance;
    private final Clock clock;

    /**
     * Creates the step.
     *
     * @param finance records the expenses
     * @param clock   the business clock
     */
    FinanceDemoSeed(FinanceApi finance, Clock clock) {
        this.finance = finance;
        this.clock = clock;
    }

    /** {@return 300: after deliveries, so the ledger reads in a natural order} */
    @Override
    public int order() { return 300; }

    /**
     * Records the demo expenses.
     *
     * @param accounts the demo users
     */
    @Override
    public void seed(DemoAccounts accounts) {
        LocalDate today = LocalDate.now(clock);
        finance.recordExpense(new BigDecimal("12000.00"), PaymentMethod.CASH, today.minusDays(7), "Weekly wages", accounts.owner());
        finance.recordExpense(new BigDecimal("2500.00"), PaymentMethod.CASH, today.minusDays(1), "Truck fuel", accounts.assistant());
    }
}
