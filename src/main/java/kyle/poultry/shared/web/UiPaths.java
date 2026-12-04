package kyle.poultry.shared.web;

import java.util.List;

/**
 * Splits request paths between the server (API, operations, errors, OpenAPI) and the browser UI that the same
 * application serves. The security config and the UI resource handler both use it, so they can never disagree about
 * which paths are public UI files and which stay behind authentication.
 */
public final class UiPaths {

    /** Path prefixes that belong to the server; everything else is the single-page UI. */
    private static final List<String> SERVER_PREFIXES = List.of("/api", "/actuator", "/v3", "/error");

    private UiPaths() {}

    /**
     * Tells whether a path belongs to the server rather than the UI.
     *
     * @param path the request path, starting with {@code /}
     * @return true for {@code /api}, {@code /actuator}, {@code /v3}, {@code /error} and anything below them
     */
    public static boolean isServerPath(String path) {
        // Exact match or a "/" boundary, so "/apis" or "/errors" are UI routes, not server paths.
        return SERVER_PREFIXES.stream().anyMatch(prefix -> path.equals(prefix) || path.startsWith(prefix + "/"));
    }

    /**
     * Tells whether a path is served by the UI (its files, or a client-side route answered with {@code index.html}).
     *
     * @param path the request path, starting with {@code /}
     * @return true when the path is not a server path
     */
    public static boolean isUiPath(String path) { return !isServerPath(path); }
}
