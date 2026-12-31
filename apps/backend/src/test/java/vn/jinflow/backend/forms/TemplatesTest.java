package vn.jinflow.backend.forms;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.stream.Stream;

import jakarta.validation.Validation;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/** Reads what the frontend sends for each of its templates. Its own tests write templates.json. */
class TemplatesTest {
    private final JsonMapper json = JsonMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES).build();

    @TestFactory
    Stream<DynamicTest> everyTemplateCanBeSavedAndPublished() throws Exception {
        try (var file = getClass().getResourceAsStream("/templates.json")) {
            var templates = json.readTree(file);
            assertThat(templates.size()).isPositive();
            return templates.valueStream().map(item -> DynamicTest.dynamicTest(item.get("id").asString(), () -> {
                var definition = json.treeToValue(item.get("definition"), FormDefinition.class);
                try (var factory = Validation.buildDefaultValidatorFactory()) {
                    assertThat(factory.getValidator().validate(definition)).isEmpty();
                }
                FormRules.requireStorable(definition);
                FormRules.requirePublishable(definition);
            }));
        }
    }
}
