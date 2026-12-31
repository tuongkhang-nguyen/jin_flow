package vn.jinflow.backend.identity;

import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.stereotype.Component;

/** Server-side sessions held in memory by this process. */
@Component
public class SessionManager {
    public static final String PLATFORM_ADMIN = "PLATFORM_ADMIN";

    private final SecurityContextRepository contexts = new HttpSessionSecurityContextRepository();
    private final CookieCsrfTokenRepository csrf = CookieCsrfTokenRepository.withHttpOnlyFalse();

    SessionManager(@Value("${server.servlet.session.cookie.secure}") boolean secure) {
        csrf.setCookieCustomizer(cookie -> cookie.secure(secure).sameSite("Strict").path("/"));
    }

    public SecurityContextRepository contexts() {
        return contexts;
    }

    public CsrfTokenRepository csrf() {
        return csrf;
    }

    /** Always opens a new session and CSRF token, which prevents fixation. */
    void signIn(Account account, HttpServletRequest request, HttpServletResponse response) {
        discard(request);
        authenticate(account);
        contexts.saveContext(SecurityContextHolder.getContext(), request, response);
        csrf.saveToken(csrf.generateToken(request), request, response);
    }

    void signOut(HttpServletRequest request) {
        discard(request);
        SecurityContextHolder.clearContext();
    }

    static void authenticate(Account account) {
        var context = SecurityContextHolder.createEmptyContext();
        List<SimpleGrantedAuthority> authorities = account.platformAdmin()
                ? List.of(new SimpleGrantedAuthority(PLATFORM_ADMIN)) : List.of();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(account, null, authorities));
        SecurityContextHolder.setContext(context);
    }

    static void discard(HttpServletRequest request) {
        var session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
    }
}
