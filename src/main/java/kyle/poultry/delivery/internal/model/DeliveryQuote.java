package kyle.poultry.delivery.internal.model;

import java.math.BigDecimal;
import java.util.List;

/**
 * What a delivery would be, before it exists: priced lines and the total exactly as creating it would store them,
 * plus the stock it needs from the branch. Advisory: stock can change before the delivery is created, which then
 * decides (409 on a shortfall).
 *
 * @param fromBranchId the branch whose stock was checked
 * @param lines        the priced package lines
 * @param total        the delivery total, the amount the customer pays
 * @param products     every product the packages contain, with what the branch holds
 * @param shortfall    true when any product is short at the branch
 */
public record DeliveryQuote(long fromBranchId, List<DeliveryLine> lines, BigDecimal total, List<QuoteProduct> products,
                            boolean shortfall) {}
