package kyle.poultry.identity.internal.web;

import java.util.List;
import kyle.poultry.identity.api.model.Capability;
import kyle.poultry.identity.api.model.Role;
import kyle.poultry.identity.api.security.RequiresCapability;
import kyle.poultry.identity.internal.demo.DemoDataService;
import kyle.poultry.identity.internal.demo.DemoMode;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * HTTP endpoints under {@code /api/demo}. They always exist so the contract is stable, but only do anything when the
 * {@code demo} profile is active: the status then lists the demo logins, and the owner may reset all data to the
 * demo defaults. Outside demo mode the status says {@code enabled: false} and reset answers 404.
 */
@RestController
@RequestMapping("/api/demo")
class DemoController {
    private final DemoMode mode;
    private final DemoDataService demo;

    /**
     * Creates the controller.
     *
     * @param mode whether demo mode is on, and its accounts
     * @param demo resets the data
     */
    DemoController(DemoMode mode, DemoDataService demo) {
        this.mode = mode;
        this.demo = demo;
    }

    /**
     * A demo login shown on the sign-in page.
     *
     * @param username    login name
     * @param password    login password (public: demo mode only)
     * @param displayName name shown in the UI
     * @param role        authorization level
     */
    record DemoAccountView(String username, String password, String displayName, Role role) {}

    /**
     * Demo mode status.
     *
     * @param enabled  whether demo mode is on
     * @param accounts the demo logins; empty when off
     */
    record DemoStatus(boolean enabled, List<DemoAccountView> accounts) {}

    /**
     * Public: whether demo mode is on and which logins it offers.
     *
     * @return the status
     */
    @GetMapping
    DemoStatus status() {
        return new DemoStatus(mode.enabled(), mode.accounts().stream()
                .map(a -> new DemoAccountView(a.username(), a.password(), a.displayName(), a.role())).toList());
    }

    /**
     * Owner only, demo mode only: deletes every record and restores the demo accounts and sample data. All sessions
     * end, including the caller's.
     *
     * @return the status after the reset
     * @throws kyle.poultry.shared.error.NotFoundException (404) when demo mode is off
     * @throws kyle.poultry.shared.error.ConflictException (409) when a reset is already running
     */
    @PostMapping("/reset")
    // Reset recreates every account, so it needs the user-management capability (owner only).
    @RequiresCapability(Capability.MANAGE_USERS)
    DemoStatus reset() {
        demo.reset();
        return status();
    }

    /**
     * Owner only, demo mode only: deletes every delivery, stock movement, payment, expense and audit entry, leaving
     * every quantity and amount at 0. Keeps the demo accounts and the catalog (products, branches, packages) as on a
     * fresh install. All sessions end, including the caller's.
     *
     * @return the status after clearing
     * @throws kyle.poultry.shared.error.NotFoundException (404) when demo mode is off
     * @throws kyle.poultry.shared.error.ConflictException (409) when a reset or clear is already running
     */
    @PostMapping("/clear")
    // Clearing recreates every account, so it needs the user-management capability (owner only), like reset.
    @RequiresCapability(Capability.MANAGE_USERS)
    DemoStatus clear() {
        demo.clear();
        return status();
    }
}
