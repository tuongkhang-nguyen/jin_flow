package vn.jinflow.backend;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;

import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;

class ModuleBoundaryTest {
    @Test
    void foundationKeepsEngineDependenciesInsideTheWorkflowBoundary() {
        var backend = new ClassFileImporter().withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                .importPackages("vn.jinflow.backend");

        noClasses().that().resideOutsideOfPackage("..workflow.engine..")
                .should().dependOnClassesThat().resideInAnyPackage("org.flowable..").check(backend);
        classes().that().resideInAPackage("..tenant..")
                .should().onlyDependOnClassesThat().resideInAnyPackage("java..", "..tenant..").check(backend);
        // Rights are checked by permission, so a workspace can change what a role may do.
        noClasses().that().resideOutsideOfPackage("..identity..")
                .should().dependOnClassesThat().haveFullyQualifiedName("vn.jinflow.backend.identity.Role").check(backend);
        slices().matching("vn.jinflow.backend.(*)..").should().beFreeOfCycles().check(backend);
    }

    /** ArchUnit does not see SQL, where a role could be named as well. */
    @Test
    void onlyIdentityNamesARole() throws IOException {
        try (var files = Files.walk(Path.of("src/main/java"))) {
            assertThat(files.filter(file -> file.toString().endsWith(".java"))
                    .filter(file -> !file.getParent().endsWith("identity"))
                    .filter(file -> read(file).contains("TENANT_ADMIN"))).isEmpty();
        }
    }

    private static String read(Path file) {
        try {
            return Files.readString(file);
        } catch (IOException failure) {
            throw new UncheckedIOException(failure);
        }
    }
}
