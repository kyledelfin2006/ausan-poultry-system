package kyle.poultry.shared.web;

import java.io.IOException;
import java.time.Duration;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

/**
 * Serves the built React UI from {@code classpath:/static/} (the Docker image copies {@code frontend/dist} there), so
 * the UI and the API share one origin and need no CORS. Client-side routes such as {@code /deliveries/12} have no
 * file of their own and get {@code index.html}; server paths and missing files stay 404. Without a built UI on the
 * classpath (a plain Maven run) every UI path is simply 404.
 */
@Configuration
class UiResourceConfig implements WebMvcConfigurer {

    /** Where Vite puts its content-hashed bundles; a changed file always gets a new name. */
    private static final String ASSETS = "/assets/**";

    /**
     * Registers the hashed assets (cached for a year) and everything else with the {@code index.html} fallback.
     *
     * @param registry the resource handler registry
     */
    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler(ASSETS).addResourceLocations("classpath:/static/assets/")
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable());
        registry.addResourceHandler("/**").addResourceLocations("classpath:/static/")
                .resourceChain(true).addResolver(new IndexFallbackResolver());
    }

    /** Finds the requested file, or {@code index.html} for a client-side route. */
    static final class IndexFallbackResolver extends PathResourceResolver {

        /**
         * Resolves a file, falling back to {@code index.html} for extension-less UI routes.
         *
         * @param resourcePath the path below the handler, without a leading slash
         * @param location     the static location
         * @return the file, {@code index.html}, or null for a 404
         * @throws IOException if the location cannot be read
         */
        @Override
        protected Resource getResource(String resourcePath, Resource location) throws IOException {
            Resource found = super.getResource(resourcePath, location);
            if (found != null) return found;
            // A server path, or a missing file such as /missing.js, must stay 404 rather than turn into a page.
            String lastSegment = resourcePath.substring(resourcePath.lastIndexOf('/') + 1);
            if (UiPaths.isServerPath("/" + resourcePath) || lastSegment.contains(".")) return null;
            Resource index = location.createRelative("index.html");
            return index.isReadable() ? index : null;
        }
    }
}
