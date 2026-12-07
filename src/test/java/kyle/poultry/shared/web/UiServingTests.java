package kyle.poultry.shared.web;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.zip.GZIPInputStream;
import kyle.poultry.TestcontainersConfiguration;
import kyle.poultry.support.HttpApiClient;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

/**
 * The application serves the UI from the same origin as the API: files and client-side routes are public, a route
 * without a file gets index.html, missing files and server paths do not, and UI pages get a CSP that lets the app run
 * while API responses keep the deny-all one. A fixture in {@code src/test/resources/static} stands in for the build.
 */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class UiServingTests {
    @LocalServerPort int port;

    /**
     * Fetches a path anonymously.
     *
     * @param path the path
     * @return the response
     * @throws Exception if the connection fails
     */
    HttpResponse<String> get(String path) throws Exception { return new HttpApiClient(port).call("GET", path, null, null); }

    /** {@return the header value, or null} @param r the response @param name the header */
    static String header(HttpResponse<?> r, String name) { return r.headers().firstValue(name).orElse(null); }

    /**
     * The root, the sign-in page and deep client-side routes all answer index.html without a token.
     *
     * @throws Exception if a call fails
     */
    @Test
    void clientRoutesAnswerIndexHtmlWithoutAToken() throws Exception {
        for (String path : new String[] {"/", "/login", "/deliveries/12", "/settings"}) {
            var r = get(path);
            assertThat(r.statusCode()).as(path).isEqualTo(200);
            assertThat(r.body()).as(path).contains("ui-fixture");
            assertThat(header(r, "Content-Type")).as(path).startsWith("text/html");
        }
    }

    /**
     * UI pages may run their own scripts and call their own origin, and still cannot be framed.
     *
     * @throws Exception if a call fails
     */
    @Test
    void uiPagesGetASameOriginPolicyAndApiResponsesKeepDenyAll() throws Exception {
        String ui = header(get("/"), "Content-Security-Policy");
        assertThat(ui).contains("script-src 'self'", "connect-src 'self'", "frame-ancestors 'none'").doesNotContain("unsafe-eval");
        assertThat(header(get("/api/demo"), "Content-Security-Policy")).isEqualTo(
                "default-src 'none'; frame-ancestors 'none'");
    }

    /**
     * Hashed assets are served and cached for long; a missing file is a 404, never the index page.
     *
     * @throws Exception if a call fails
     */
    @Test
    void assetsAreServedAndMissingFilesAre404() throws Exception {
        var asset = get("/assets/app-test.js");
        assertThat(asset.statusCode()).isEqualTo(200);
        assertThat(header(asset, "Cache-Control")).contains("max-age=31536000", "immutable");
        assertThat(get("/assets/missing.js").statusCode()).isEqualTo(404);
        assertThat(get("/missing.png").statusCode()).isEqualTo(404);
    }

    /**
     * A browser that accepts gzip gets the bundles compressed, with the same bytes inside; one that does not gets them
     * as they are.
     *
     * @throws Exception if a call fails
     */
    @Test
    void bundlesAreCompressedForClientsThatAcceptIt() throws Exception {
        var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/assets/large-test.js"));
        var client = HttpClient.newHttpClient();
        var plain = client.send(request.build(), HttpResponse.BodyHandlers.ofByteArray());
        var zipped = client.send(request.header("Accept-Encoding", "gzip").build(), HttpResponse.BodyHandlers.ofByteArray());

        assertThat(header(plain, "Content-Encoding")).isNull();
        assertThat(header(zipped, "Content-Encoding")).isEqualTo("gzip");
        assertThat(zipped.body().length).isLessThan(plain.body().length / 2);
        assertThat(new GZIPInputStream(new ByteArrayInputStream(zipped.body())).readAllBytes()).isEqualTo(plain.body());
    }

    /**
     * Server paths are never answered with the UI: they keep their own rules (401 without a token).
     *
     * @throws Exception if a call fails
     */
    @Test
    void serverPathsAreNotTheUi() throws Exception {
        for (String path : new String[] {"/api/unknown", "/api", "/actuator/env", "/v3/api-docs", "/error"}) {
            var r = get(path);
            assertThat(r.statusCode()).as(path).isEqualTo(401);
            assertThat(r.body()).as(path).doesNotContain("ui-fixture");
        }
        // Writes to a UI path are not public either.
        assertThat(new HttpApiClient(port).call("POST", "/settings", null, "{}").statusCode()).isEqualTo(401);
    }
}
