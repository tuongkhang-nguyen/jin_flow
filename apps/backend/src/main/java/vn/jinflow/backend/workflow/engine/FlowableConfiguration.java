package vn.jinflow.backend.workflow.engine;

import java.util.LinkedHashSet;
import java.util.List;

import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class FlowableConfiguration {
    @Bean
    static BeanFactoryPostProcessor initializeFlowableAfterFlyway() {
        return factory -> {
            var processEngine = factory.getBeanDefinition("processEngine");
            var dependencies = new LinkedHashSet<String>();
            if (processEngine.getDependsOn() != null) {
                dependencies.addAll(List.of(processEngine.getDependsOn()));
            }
            // Flowable must not make the application schema non-empty before the first migration.
            dependencies.add("flywayInitializer");
            processEngine.setDependsOn(dependencies.toArray(String[]::new));
        };
    }
}
