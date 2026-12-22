package kyle.poultry.delivery.internal.service;

import kyle.poultry.audit.api.AuditApi;
import kyle.poultry.audit.api.model.AuditAction;
import kyle.poultry.audit.api.model.AuditEntity;
import kyle.poultry.delivery.internal.model.CreateRequest;
import kyle.poultry.delivery.internal.model.CreateResult;
import kyle.poultry.delivery.internal.model.LineRequest;
import kyle.poultry.delivery.internal.model.StatusCounts;
import kyle.poultry.delivery.internal.model.DeliveryLine;
import kyle.poultry.delivery.internal.model.DeliveryQuote;
import kyle.poultry.delivery.internal.model.QuoteProduct;
import kyle.poultry.delivery.internal.model.DeliveryStatus;
import kyle.poultry.delivery.internal.model.DeliveryView;
import kyle.poultry.delivery.internal.persistence.Delivery;
import kyle.poultry.delivery.internal.persistence.DeliveryRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import kyle.poultry.catalog.api.CatalogApi;
import kyle.poultry.catalog.api.model.ProductView;
import kyle.poultry.finance.api.FinanceApi;
import kyle.poultry.finance.api.model.PaymentMethod;
import kyle.poultry.identity.api.model.Actor;
import kyle.poultry.identity.api.model.Capability;
import kyle.poultry.shared.time.BusinessDatePolicy;
import kyle.poultry.shared.error.NotFoundException;
import kyle.poultry.shared.error.RequestInProgressException;
import kyle.poultry.shared.error.RuleViolation;
import kyle.poultry.shared.reference.SourceRef;
import kyle.poultry.stock.api.StockApi;
import kyle.poultry.stock.api.model.MovementView;
import kyle.poultry.stock.api.model.StockLine;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.UncategorizedSQLException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Orchestrates a delivery across stock and finance. Every public method is one transaction, so a delivery,
 * its stock movements and its sale/cost/payment entries are created, cancelled or refunded together or not at all.
 * Internal to the delivery module; used by {@code DeliveryController} and this module's tests.
 */
@Service
@Transactional
public class DeliveryService {
    /** Marks stock and finance entries as belonging to a delivery, so they can be found and reversed later. */
    private static final String SOURCE_TYPE = "DELIVERY";

    /** How long a repeated request waits for the first one before being told to retry (CON-3). */
    private static final int LOCK_WAIT_MS = 2_500;

    private final DeliveryRepository deliveries;
    private final CatalogApi catalog;
    private final StockApi stock;
    private final FinanceApi finance;
    private final Clock clock;
    private final JdbcTemplate jdbc;
    private final AuditApi audit;

    /**
     * Creates the service.
     *
     * @param deliveries delivery persistence
     * @param catalog    package and branch lookups
     * @param stock      stock deduction and reversal
     * @param finance    sale, cost and payment ledger
     * @param clock      source of "now" and of the farm's time zone
     * @param jdbc       used for the idempotency table and its advisory lock
     * @param audit      records every price override in the audit trail
     */
    DeliveryService(DeliveryRepository deliveries, CatalogApi catalog, StockApi stock, FinanceApi finance, Clock clock,
                    JdbcTemplate jdbc, AuditApi audit) {
        this.deliveries = deliveries; this.catalog = catalog; this.stock = stock; this.finance = finance; this.clock = clock;
        this.jdbc = jdbc; this.audit = audit;
    }
    /**
     * Creates a delivery without an idempotency key.
     *
     * @param r     the request
     * @param actor who is creating it
     * @return the new delivery
     * @throws RuleViolation when the request breaks a business rule (see {@link #create(CreateRequest, Actor, String)})
     */
    public DeliveryView create(CreateRequest r, Actor actor) {
        return create(r, actor, null).delivery();
    }

    /**
     * Creates a delivery, at most once per (user, idempotency key).
     *
     * <p>With a key, the check, the delivery and the key row share this one transaction. A transaction-scoped advisory
     * lock on (key, user) makes concurrent submits of the same key run one after the other, so the second finds the
     * first's committed row instead of repeating (or failing on) the work; the primary key remains the backstop.
     *
     * @param r              the request
     * @param actor          who is creating it
     * @param idempotencyKey client-chosen key (1-100 chars) or null for no idempotency
     * @return the delivery and whether it was newly created
     * @throws RuleViolation when the key was already used with a different request, or when the request is invalid
     *                       (missing names, no lines, duplicate package, non-positive quantity or price, future start)
     * @throws NotFoundException when a package or branch does not exist
     */
    public CreateResult create(CreateRequest r, Actor actor, String idempotencyKey) {
        if (idempotencyKey != null) {
            lockKey(actor.userId() + ":" + idempotencyKey);
            var existing = jdbc.query("select delivery_id from delivery_idempotency where idempotency_key = ? and user_id = ?",
                    (rs, i) -> rs.getLong(1), idempotencyKey, actor.userId());
            if (!existing.isEmpty()) {
                // Repeat: create nothing, but refuse if the body differs (the key would be hiding a different order).
                var d = deliveries.findById(existing.getFirst())
                        .orElseThrow(() -> new NotFoundException("Delivery", existing.getFirst()));
                if (!sameRequest(d, r)) throw new RuleViolation("Idempotency-Key was already used with a different request");
                return new CreateResult(view(d), false);
            }
        }
        var view = createNew(r, actor);
        if (idempotencyKey != null) {
            // Same transaction as the delivery: either both exist or neither does.
            jdbc.update("insert into delivery_idempotency (idempotency_key, user_id, delivery_id, created_at) values (?, ?, ?, ?)",
                    idempotencyKey, actor.userId(), view.id(), java.sql.Timestamp.from(clock.instant()));
        }
        return new CreateResult(view, true);
    }

    /**
     * Serialises same-key requests with a transaction-scoped advisory lock (released when the transaction ends), but waits
     * only {@link #LOCK_WAIT_MS}. A waiter holds a pooled connection, so an unbounded wait lets a stuck first request use
     * up the pool; after the short wait the repeat is refused with a retry hint instead.
     *
     * <p>The timeout is set for this one statement and cleared straight after, so the stock-row locks taken later in the
     * same transaction keep their normal behaviour.
     *
     * @param key the lock key, "userId:idempotencyKey"
     * @throws RequestInProgressException when the lock stayed taken for the whole wait
     */
    private void lockKey(String key) {
        jdbc.queryForObject("select set_config('lock_timeout', ?, true)", String.class, LOCK_WAIT_MS + "ms");
        try {
            jdbc.queryForList("select pg_advisory_xact_lock(hashtextextended(?, 0))", key);
        } catch (PessimisticLockingFailureException e) {
            throw new RequestInProgressException();
        } catch (UncategorizedSQLException e) {
            // The PostgreSQL driver's lock timeout (SQLSTATE 55P03) is not categorised by Spring; anything else is a real error.
            if (!"55P03".equals(e.getSQLException().getSQLState())) throw e;
            // The transaction is rolled back as the exception leaves create.
            throw new RequestInProgressException();
        }
        jdbc.queryForObject("select set_config('lock_timeout', '0', true)", String.class);
    }

    /**
     * Compares what the client controls with an existing delivery; a missing price or start time in the repeat
     * means "default", so it matches.
     *
     * @param d the delivery created by the first request
     * @param r the repeated request
     * @return true when the repeat describes the same delivery
     */
    private static boolean sameRequest(Delivery d, CreateRequest r) {
        if (r.lines() == null || r.lines().size() != d.lines().size()) return false;
        if (!strip(r.customerName()).equals(d.customerName()) || !strip(r.driverName()).equals(d.driverName())
                || !strip(r.destination()).equals(d.destination()) || r.fromBranchId() != d.fromBranchId()
                || r.paymentMethod() != d.paymentMethod()) return false;
        // Stored times were truncated to microseconds, so compare at that precision.
        if (r.startedAt() != null && !r.startedAt().truncatedTo(ChronoUnit.MICROS).equals(d.startedAt())) return false;
        var stored = new HashMap<Long, DeliveryLine>();
        d.lines().forEach(l -> stored.put(l.packageId(), l));
        for (LineRequest l : r.lines()) {
            var s = stored.get(l.packageId());
            if (s == null || s.quantity() != l.quantity()) return false;
            if (l.unitPrice() != null && l.unitPrice().compareTo(s.unitPrice()) != 0) return false;
        }
        return true;
    }

    /**
     * Trims a text, treating null as empty.
     *
     * @param s the text or null
     * @return the trimmed text
     */
    private static String strip(String s) { return s == null ? "" : s.strip(); }

    /**
     * Saves the delivery as ACTIVE, deducts the packages' contents from the branch, records sale, cost and full
     * payment. Runs inside the caller's transaction, so a failure anywhere undoes all of it.
     *
     * @param r     the request
     * @param actor who is creating it
     * @return the new delivery
     * @throws RuleViolation     for a missing name, destination or payment method, no lines, a duplicate package, a
     *                           non-positive quantity or price, a price with more than 2 decimals, or a future start
     * @throws NotFoundException when the branch or a package is missing or inactive
     */
    private DeliveryView createNew(CreateRequest r, Actor actor) {
        // Validate the request before touching stock or money.
        requireText(r.customerName(), "Customer name");
        requireText(r.driverName(), "Driver name");
        requireText(r.destination(), "Destination");
        if (r.paymentMethod() == null) throw new RuleViolation("Payment method is required");
        if (r.lines() == null || r.lines().isEmpty()) throw new RuleViolation("A delivery needs at least one package");
        catalog.requireActiveBranch(r.fromBranchId());

        // Postgres timestamps keep microseconds; truncating here makes the returned and the stored values identical.
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        Instant startedAt = r.startedAt() == null ? now : r.startedAt();
        if (startedAt.isAfter(now)) throw new RuleViolation("Start time cannot be in the future");
        BusinessDatePolicy.requireAllowed(startedAt.atZone(clock.getZone()).toLocalDate(), actor.can(Capability.BACKDATE_FREELY), clock);

        var priced = priceLines(r.lines());
        var lines = priced.lines();
        Map<Long, Long> productQuantities = priced.productQuantities();

        // Human-readable code from a database sequence, so concurrent deliveries never collide.
        String code = "DLV-%d-%04d".formatted(now.atZone(clock.getZone()).getYear(), deliveries.nextCodeNumber());
        var delivery = deliveries.save(Delivery.open(code, r.customerName().strip(), r.driverName().strip(), r.fromBranchId(),
                r.destination().strip(), startedAt, r.paymentMethod(), lines, actor.userId(), now));

        // Anyone may sell below or above the list price, so every such sale is written to the owner's audit trail, in
        // this transaction: the delivery and its audit row exist together or not at all.
        if (!priced.overrides().isEmpty())
            audit.record(AuditAction.PRICE_OVERRIDDEN, AuditEntity.DELIVERY, delivery.id(), overrideSummary(code, priced.overrides()));

        var source = new SourceRef(SOURCE_TYPE, delivery.id());
        LocalDate on = startedAt.atZone(clock.getZone()).toLocalDate();

        // Stock first: if there is not enough, this throws and the whole transaction (delivery included) rolls back.
        var movements = stock.deduct(productQuantities.entrySet().stream()
                .map(e -> new StockLine(e.getKey(), e.getValue())).toList(), r.fromBranchId(), source, on, actor);
        BigDecimal costOfGoods = movements.stream().map(MovementView::totalCost).reduce(BigDecimal.ZERO, BigDecimal::add);

        // Money: revenue, the cost of what left the shelf (at weighted average cost), and the payment received.
        finance.recordSale(delivery.total(), on, source, actor);
        finance.recordCostOfGoods(costOfGoods, on, source, actor);
        finance.recordPayment(delivery.total(), r.paymentMethod(), on, source, actor);
        return view(delivery);
    }

    /**
     * Prices a delivery without creating it: the lines and total exactly as {@link #create} would store them, and
     * the stock every product needs from the branch against what it holds now. Read-only; nothing is reserved.
     *
     * @param fromBranchId branch whose stock would be used
     * @param lineRequests the package lines
     * @return the quote
     * @throws RuleViolation     for no lines, a duplicate package, a non-positive quantity or price, or a price with
     *                           more than 2 decimals
     * @throws NotFoundException when the branch or a package is missing or inactive
     */
    @Transactional(readOnly = true)
    public DeliveryQuote quote(long fromBranchId, List<LineRequest> lineRequests) {
        if (lineRequests == null || lineRequests.isEmpty()) throw new RuleViolation("A delivery needs at least one package");
        catalog.requireActiveBranch(fromBranchId);
        var priced = priceLines(lineRequests);
        // Names and units come from the catalog; a package may hold a product that has since been deactivated.
        Map<Long, ProductView> catalogProducts = new HashMap<>();
        for (ProductView p : catalog.products()) catalogProducts.put(p.id(), p);
        var products = new ArrayList<QuoteProduct>();
        for (var need : priced.productQuantities().entrySet()) {
            long productId = need.getKey();
            long required = need.getValue();
            long available = stock.balance(productId, fromBranchId);
            ProductView product = catalogProducts.get(productId);
            products.add(new QuoteProduct(productId, product == null ? "Product " + productId : product.name(),
                    product == null ? "" : product.unit(), required, available, Math.max(0, required - available)));
        }
        boolean shortfall = products.stream().anyMatch(p -> p.shortfall() > 0);
        return new DeliveryQuote(fromBranchId, priced.lines(), Delivery.totalOf(priced.lines()), products, shortfall);
    }

    /**
     * Priced lines, the products they contain (product id to units, in ascending product id for stock locking), and
     * the lines whose price differs from the package's list price.
     */
    private record PricedLines(List<DeliveryLine> lines, Map<Long, Long> productQuantities, List<PriceOverride> overrides) {}

    /**
     * One line sold at a price other than its package's list price.
     *
     * @param packageName the package
     * @param listPrice   the package's price in the catalog at the time of the sale
     * @param price       the price charged per package
     * @param quantity    how many packages were sold at that price
     */
    record PriceOverride(String packageName, BigDecimal listPrice, BigDecimal price, long quantity) {}

    /**
     * Describes a delivery's overridden lines for the audit trail, for example
     * {@code DLV-2026-0012; Small: 75000.00 -> 70000.00 x 2 (-10000.00)}. Holds no customer details.
     *
     * @param code      the delivery code
     * @param overrides the overridden lines, in request order
     * @return the summary
     */
    static String overrideSummary(String code, List<PriceOverride> overrides) {
        var text = new StringBuilder(code);
        for (PriceOverride o : overrides) {
            // The signed difference for the whole line, so a discount reads as negative at a glance.
            BigDecimal difference = o.price().subtract(o.listPrice()).multiply(BigDecimal.valueOf(o.quantity()));
            text.append("; ").append(o.packageName()).append(": ").append(o.listPrice().setScale(2).toPlainString())
                    .append(" -> ").append(o.price().toPlainString()).append(" x ").append(o.quantity())
                    .append(" (").append(difference.signum() > 0 ? "+" : "").append(difference.toPlainString()).append(')');
        }
        return text.toString();
    }

    /**
     * Validates and prices package lines. Shared by {@link #create} and {@link #quote} so a quote can never price
     * differently from the delivery it becomes.
     *
     * @param lineRequests the requested lines
     * @return the priced lines and the product quantities they need
     * @throws RuleViolation     for a non-positive quantity or price, a duplicate package, more than 2 decimals, or a
     *                           quantity too large to count
     * @throws NotFoundException when a package is missing or inactive
     */
    private PricedLines priceLines(List<LineRequest> lineRequests) {
        var lines = new ArrayList<DeliveryLine>();
        var overrides = new ArrayList<PriceOverride>();
        Map<Long, Long> productQuantities = new TreeMap<>();   // product id -> units to take out of the branch
        var seenPackages = new HashSet<Long>();
        for (LineRequest l : lineRequests) {
            if (l.quantity() <= 0) throw new RuleViolation("Package quantity must be positive");
            if (!seenPackages.add(l.packageId())) throw new RuleViolation("Package " + l.packageId() + " is listed twice");
            var pkg = catalog.requireActivePackage(l.packageId());

            // The package price is the default; staff may override it for this delivery only.
            BigDecimal unitPrice = l.unitPrice() != null ? l.unitPrice() : pkg.price();
            if (unitPrice.signum() <= 0) throw new RuleViolation("Price must be greater than zero");
            if (unitPrice.stripTrailingZeros().scale() > 2) throw new RuleViolation("Price cannot have more than 2 decimals");
            unitPrice = unitPrice.setScale(2);
            // An explicit price equal to the list price is not an override; compareTo ignores scale (75000 = 75000.00).
            if (unitPrice.compareTo(pkg.price()) != 0)
                overrides.add(new PriceOverride(pkg.name(), pkg.price(), unitPrice, l.quantity()));

            lines.add(new DeliveryLine(pkg.id(), pkg.name(), l.quantity(), unitPrice,
                    unitPrice.multiply(BigDecimal.valueOf(l.quantity()))));
            // Expand the package into its products; TreeMap keeps stock locking in a stable order.
            // Exact arithmetic: a wrapped product would deduct the wrong number of units from stock.
            try {
                pkg.items().forEach(i -> productQuantities.merge(i.productId(),
                        Math.multiplyExact(i.quantity(), l.quantity()), Math::addExact));
            } catch (ArithmeticException e) {
                throw new RuleViolation("The quantity is too large");
            }
        }
        return new PricedLines(lines, productQuantities, overrides);
    }

    /**
     * Records arrival. No stock or financial effect.
     *
     * @param id          the delivery
     * @param completedAt when it arrived
     * @param actor       who records it
     * @return the updated delivery
     * @throws NotFoundException   when the delivery does not exist
     * @throws kyle.poultry.shared.error.ConflictException when the delivery is no longer ACTIVE
     * @throws RuleViolation       when the time is missing, in the future, before the start, or (for an assistant)
     *                             more than 7 days in the past
     */
    public DeliveryView markDone(long id, Instant completedAt, Actor actor) {
        // Row lock so a concurrent "cancel" on the same delivery is decided strictly before or after this.
        var d = lock(id);
        d.markDone(completedAt, clock.instant());
        // Runs after the domain checks so a missing or future time keeps its specific message; a rule violation here
        // rolls the whole transaction back, so the delivery stays ACTIVE.
        BusinessDatePolicy.requireAllowed(completedAt.atZone(clock.getZone()).toLocalDate(), actor.can(Capability.BACKDATE_FREELY), clock);
        return view(d);
    }

    /**
     * Owner only. Restores stock at its original cost and reverses the sale and cost; the payment is kept until
     * refunded.
     *
     * @param id     the delivery
     * @param reason why it is cancelled
     * @param actor  must be an owner
     * @return the cancelled delivery
     * @throws org.springframework.security.access.AccessDeniedException when the actor is not an owner
     * @throws NotFoundException     when the delivery does not exist
     * @throws kyle.poultry.shared.error.ConflictException when the delivery is no longer ACTIVE
     * @throws RuleViolation         when no reason is given
     */
    public DeliveryView cancel(long id, String reason, Actor actor) {
        actor.require(Capability.CANCEL_DELIVERY);
        var d = lock(id);
        // Change the delivery BEFORE any stock call: stock writes flush pending changes and then detach every entity in
        // the transaction (DBG-3), so a change made to d after stock.* would be silently lost.
        d.cancel(reason, clock.instant());
        var source = new SourceRef(SOURCE_TYPE, d.id());
        LocalDate on = LocalDate.now(clock);
        // Originals are kept; reversal entries are added so the ledger stays an append-only history.
        stock.reverseAllFor(source, "Delivery " + d.code() + " cancelled", on, actor);
        finance.reverseSaleAndCost(source, on, actor);
        return view(d);
    }

    /**
     * Owner only. Records that the whole delivery came back after arrival (DONE -> RETURNED): the goods go back to sellable stock and the sale and its cost are reversed, exactly as for a cancellation. Money is handed back separately with {@link #refund}.
     *
     * @param id     the delivery
     * @param reason why it came back
     * @param actor  must be allowed to return deliveries
     * @return the returned delivery with the money still held
     * @throws org.springframework.security.access.AccessDeniedException when the actor may not return deliveries
     * @throws NotFoundException     when the delivery does not exist
     * @throws kyle.poultry.shared.error.ConflictException when the delivery is not DONE
     * @throws RuleViolation         when no reason is given
     */
    public DeliveryView returnDelivery(long id, String reason, Actor actor) {
        actor.require(Capability.RETURN_DELIVERY);
        var d = lock(id);
        // Change the delivery BEFORE any stock call: stock writes detach every entity in the transaction (DBG-3).
        d.markReturned(reason, clock.instant());
        var source = new SourceRef(SOURCE_TYPE, d.id());
        LocalDate on = LocalDate.now(clock);
        stock.reverseAllFor(source, "Delivery " + d.code() + " returned", on, actor);
        finance.reverseSaleAndCost(source, on, actor);
        return view(d);
    }

    /**
     * Owner only. Money actually handed back for a cancelled or returned delivery, never more than was paid.
     *
     * @param id          the delivery
     * @param amount      amount refunded
     * @param method      how it was refunded
     * @param description note for the ledger; defaults to "Refund for CODE" when blank
     * @param actor       must be an owner
     * @return the delivery with its remaining retained payment
     * @throws org.springframework.security.access.AccessDeniedException when the actor is not an owner
     * @throws NotFoundException     when the delivery does not exist
     * @throws RuleViolation         when the delivery is not CANCELLED or RETURNED or the amount exceeds what is still retained
     */
    public DeliveryView refund(long id, BigDecimal amount, PaymentMethod method, String description, Actor actor) {
        actor.require(Capability.RECORD_REFUND);
        var d = lock(id);
        if (!d.isReversed())
            throw new RuleViolation("Only a cancelled or returned delivery can be refunded; " + d.code() + " is " + d.status());
        finance.recordRefund(amount, method, LocalDate.now(clock),
                description == null || description.isBlank() ? "Refund for " + d.code() : description,
                new SourceRef(SOURCE_TYPE, d.id()), actor);
        return view(d);
    }

    /**
     * Reads one delivery.
     *
     * @param id the delivery
     * @return its view
     * @throws NotFoundException when it does not exist
     */
    @Transactional(readOnly = true)
    public DeliveryView get(long id) {
        return view(deliveries.findById(id).orElseThrow(() -> new NotFoundException("Delivery", id)));
    }
    /**
     * Lists deliveries, newest first (by start time, then id). The caller's sort parameter is ignored so the order is
     * always the documented one.
     *
     * @param filter the optional filters (the date range is read in the farm's zone)
     * @param page   page number and size
     * @return one page of deliveries
     * @throws RuleViolation when the filter's start date is after its end date
     */
    @Transactional(readOnly = true)
    public Page<DeliveryView> list(DeliveryFilter filter, Pageable page) {
        var spec = filter.validated().toSpecification(clock.getZone());
        var newestFirst = PageRequest.of(page.getPageNumber(), page.getPageSize(),
                Sort.by(Sort.Order.desc("startedAt"), Sort.Order.desc("id")));
        var result = deliveries.findAll(spec, newestFirst);
        var cancelledIds = result.getContent().stream()
                .filter(Delivery::isReversed).map(Delivery::id).toList();
        Map<Long, BigDecimal> retained = cancelledIds.isEmpty()
                ? Map.of() : finance.retainedPayments(SOURCE_TYPE, cancelledIds);
        return result.map(d -> view(d, d.isReversed()
                ? retained.getOrDefault(d.id(), BigDecimal.ZERO.setScale(2)) : null));
    }

    /**
     * Counts deliveries per status for a selection. The filter's own status is ignored, since every status is counted.
     *
     * @param filter the optional filters
     * @return the counts
     * @throws RuleViolation when the filter's start date is after its end date
     */
    @Transactional(readOnly = true)
    public StatusCounts counts(DeliveryFilter filter) {
        var base = filter.validated().withoutStatus();
        long active = deliveries.count(base.withStatus(DeliveryStatus.ACTIVE).toSpecification(clock.getZone()));
        long done = deliveries.count(base.withStatus(DeliveryStatus.DONE).toSpecification(clock.getZone()));
        long cancelled = deliveries.count(base.withStatus(DeliveryStatus.CANCELLED).toSpecification(clock.getZone()));
        long returned = deliveries.count(base.withStatus(DeliveryStatus.RETURNED).toSpecification(clock.getZone()));
        return new StatusCounts(active, done, cancelled, returned, active + done + cancelled + returned);
    }

    /**
     * Loads a delivery with a row lock held until the transaction ends.
     *
     * @param id the delivery
     * @return the locked entity
     * @throws NotFoundException when it does not exist
     */
    private Delivery lock(long id) {
        return deliveries.lockById(id).orElseThrow(() -> new NotFoundException("Delivery", id));
    }

    /**
     * Maps a delivery to its API view, adding the retained payment for cancelled deliveries.
     *
     * @param d the entity
     * @return the view
     */
    private DeliveryView view(Delivery d) {
        BigDecimal retained = d.isReversed()
                ? finance.retainedPayment(new SourceRef(SOURCE_TYPE, d.id())) : null;
        return view(d, retained);
    }

    /** Maps a delivery with its retained-payment amount already loaded for a page, when present. */
    private DeliveryView view(Delivery d, BigDecimal retained) {
        return new DeliveryView(d.id(), d.code(), d.status(), d.customerName(), d.driverName(), d.fromBranchId(),
                d.destination(), d.startedAt(), d.completedAt(), d.total(), d.paymentMethod(), d.cancelReason(),
                d.returnReason(), retained, List.copyOf(d.lines()), d.createdBy(), d.createdAt());
    }

    /**
     * Requires a non-blank text field.
     *
     * @param value the text
     * @param field its name for the error message
     * @throws RuleViolation when the text is null or blank
     */
    private static void requireText(String value, String field) {
        if (value == null || value.isBlank()) throw new RuleViolation(field + " is required");
    }
}
