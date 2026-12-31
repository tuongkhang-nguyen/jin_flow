package vn.jinflow.backend.identity;

import java.io.IOException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.dao.DataAccessException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

/** Reloads the account on each request, so changed passwords and platform grants apply immediately. */
public class AccountRefreshFilter extends OncePerRequestFilter {
    private final Accounts accounts;
    private final HandlerExceptionResolver errors;

    public AccountRefreshFilter(Accounts accounts, HandlerExceptionResolver errors) {
        this.accounts = accounts;
        this.errors = errors;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof Account known) {
            try {
                accounts.findCurrent(known.id(), known.credentialVersion())
                        .ifPresentOrElse(SessionManager::authenticate, () -> {
                            SessionManager.discard(request);
                            SecurityContextHolder.clearContext();
                        });
            } catch (DataAccessException failure) {
                errors.resolveException(request, response, null, failure);
                return;
            }
        }
        chain.doFilter(request, response);
    }
}
