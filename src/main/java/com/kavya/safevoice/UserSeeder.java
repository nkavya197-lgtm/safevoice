package com.kavya.safevoice;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Seeds demo investigator accounts on first startup so the live demo can be
 * explored immediately. Passwords come from env vars with documented demo
 * defaults; override them for any real deployment.
 */
@Component
public class UserSeeder implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(UserSeeder.class);

    private final AppUserRepository users;
    private final PasswordEncoder encoder;
    private final String adminPassword;
    private final String investigatorPassword;

    public UserSeeder(AppUserRepository users, PasswordEncoder encoder,
                      @Value("${app.demo.admin-password}") String adminPassword,
                      @Value("${app.demo.investigator-password}") String investigatorPassword) {
        this.users = users;
        this.encoder = encoder;
        this.adminPassword = adminPassword;
        this.investigatorPassword = investigatorPassword;
    }

    @Override
    public void run(String... args) {
        seed("admin", adminPassword, "ADMIN");
        seed("investigator", investigatorPassword, "INVESTIGATOR");
    }

    private void seed(String username, String password, String role) {
        if (users.findByUsername(username).isEmpty()) {
            AppUserEntity user = new AppUserEntity();
            user.setUsername(username);
            user.setPasswordHash(encoder.encode(password));
            user.setRole(role);
            users.save(user);
            log.info("Seeded demo account {} ({})", username, role);
        }
    }
}
