package kyle.poultry.delivery.internal.model;

/**
 * How much of one product a quoted delivery would take from its branch, against what the branch holds now.
 *
 * @param productId   the product
 * @param productName its name
 * @param unit        what it is counted in, such as {@code head} or {@code bag}
 * @param required    units the packages contain in total
 * @param available   units the branch holds now
 * @param shortfall   units missing ({@code required - available}), 0 when there is enough
 */
public record QuoteProduct(long productId, String productName, String unit, long required, long available, long shortfall) {}
