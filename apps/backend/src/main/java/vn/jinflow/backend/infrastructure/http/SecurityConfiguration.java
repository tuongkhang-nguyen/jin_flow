package vn.jinflow.backend.infrastructure.http;

import java.io.IOException;
import java.util.Arrays;
import java.util.stream.Stream;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.servlet.HandlerExceptionResolver;
import tools.jackson.databind.json.JsonMapper;
import vn.jinflow.backend.identity.AccountRefreshFilter;
import vn.jinflow.backend.identity.Accounts;
import vn.jinflow.backend.identity.SessionManager;

@Configuration(proxyBeanMethods = false)
class SecurityConfiguration {
    private static final String[] PUBLIC_STATUS = {
        "/api/status", "/actuator/health/liveness", "/actuator/health/readiness"
    };
    private static final String[] LOCAL_DOCS = {
        "/v3/api-docs", "/v3/api-docs.yaml", "/v3/api-docs/swagger-config",
        "/swagger-ui.html", "/swagger-ui/**"
    };

    private static final String[] PUBLIC_POSTS = {
        "/api/session/login", "/api/session/logout", "/api/invitations/preview", "/api/invitations/accept",
        "/api/password-resets/complete"
    };
    private static final String[] SIGNED_IN = {"/api/account/**", "/api/workspaces/**"};
    private static final String PLATFORM = "/api/platform/**";

    /** Technical endpoints never touch sessions or cookies. */
    @Bean
    @Order(1)
    SecurityFilterChain statusSecurity(HttpSecurity http, JsonMapper json) {
        return http
                .securityMatcher(PUBLIC_STATUS)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(cache -> cache.disable())
                .authorizeHttpRequests(authorize -> {
                    authorize.requestMatchers(HttpMethod.GET, PUBLIC_STATUS).permitAll();
                    authorize.requestMatchers(HttpMethod.HEAD, PUBLIC_STATUS).permitAll();
                    authorize.anyRequest().denyAll();
                })
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, failure) ->
                                deny(HttpStatus.FORBIDDEN, request, response, json))
                        .accessDeniedHandler((request, response, failure) ->
                                deny(HttpStatus.FORBIDDEN, request, response, json)))
                .build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain applicationSecurity(HttpSecurity http, Environment environment, JsonMapper json,
            SessionManager sessions, Accounts accounts,
            @Qualifier("handlerExceptionResolver") HandlerExceptionResolver exceptionResolver,
            @Value("${jinflow.openapi.enabled:false}") boolean docsEnabled) {
        boolean localDocs = docsEnabled && environment.acceptsProfiles(Profiles.of("local & !test"));
        var paths = PathPatternRequestMatcher.withDefaults();
        var protectedApi = new OrRequestMatcher(Stream.concat(Arrays.stream(SIGNED_IN), Stream.of(PLATFORM))
                .<RequestMatcher>map(paths::matcher).toList());
        return http
                .securityContext(context -> context.securityContextRepository(sessions.contexts()))
                .csrf(csrf -> csrf.spa().csrfTokenRepository(sessions.csrf()))
                .logout(logout -> logout.disable())
                .requestCache(cache -> cache.disable())
                .addFilterBefore(new AccountRefreshFilter(accounts, exceptionResolver), AuthorizationFilter.class)
                .authorizeHttpRequests(authorize -> {
                    authorize.requestMatchers(HttpMethod.GET, "/api/session").permitAll();
                    authorize.requestMatchers(HttpMethod.POST, PUBLIC_POSTS).permitAll();
                    authorize.requestMatchers(PLATFORM).hasAuthority(SessionManager.PLATFORM_ADMIN);
                    authorize.requestMatchers(SIGNED_IN).authenticated();
                    if (localDocs) {
                        authorize.requestMatchers(HttpMethod.GET, LOCAL_DOCS).permitAll();
                    }
                    authorize.anyRequest().denyAll();
                })
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, failure) -> deny(protectedApi.matches(request)
                                ? HttpStatus.UNAUTHORIZED : HttpStatus.FORBIDDEN, request, response, json))
                        .accessDeniedHandler((request, response, failure) ->
                                deny(HttpStatus.FORBIDDEN, request, response, json)))
                .build();
    }

    private static void deny(HttpStatus status, HttpServletRequest request, HttpServletResponse response,
            JsonMapper json) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        json.writeValue(response.getOutputStream(), ApiProblem.create(status, request));
    }
}
