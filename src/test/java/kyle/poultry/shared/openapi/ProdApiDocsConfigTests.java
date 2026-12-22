package kyle.poultry.shared.openapi;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import org.junit.jupiter.api.Test;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.core.env.PropertySource;

/**
 * Checks the profile files decide where the OpenAPI document is served: production turns it off (it maps owner-only
 * endpoints for any signed-in user), while the default profile keeps it for development and the snapshot test.
 */
class ProdApiDocsConfigTests {

    /**
     * Loads one profile file from the classpath as Spring Boot would.
     *
     * @param name the file name under {@code src/main/resources}
     * @return its properties
     * @throws IOException if the file cannot be read
     */
    private static PropertySource<?> load(String name) throws IOException {
        Resource file = new ClassPathResource(name);
        return new YamlPropertySourceLoader().load(name, file).getFirst();
    }

    /**
     * The prod profile disables the API document.
     *
     * @throws IOException if the file cannot be read
     */
    @Test
    void prodProfileDisablesApiDocs() throws IOException {
        assertThat(load("application-prod.yaml").getProperty("springdoc.api-docs.enabled")).isEqualTo(false);
    }

    /**
     * The base configuration leaves it on, so development and the OpenAPI snapshot test can still read it.
     *
     * @throws IOException if the file cannot be read
     */
    @Test
    void defaultProfileKeepsApiDocs() throws IOException {
        assertThat(load("application.yaml").getProperty("springdoc.api-docs.enabled")).isNull();
    }
}
