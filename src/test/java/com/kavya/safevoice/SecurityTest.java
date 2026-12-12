package com.kavya.safevoice;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestBuilders.formLogin;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.authenticated;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:safevoice-security-test;DB_CLOSE_DELAY=-1",
        "gemini.api.key="
})
@AutoConfigureMockMvc
class SecurityTest {

    @Autowired MockMvc mvc;

    @Test
    void landingAndPublicEndpointsNeedNoAccount() throws Exception {
        mvc.perform(get("/")).andExpect(status().isOk());
        mvc.perform(post("/api/analyse").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"t\",\"category\":\"Other\",\"text\":\"something happened\"}"))
                .andExpect(status().isOk());
        mvc.perform(get("/actuator/health")).andExpect(status().isOk());
    }

    @Test
    void adminEndpointsRequireLogin() throws Exception {
        mvc.perform(get("/api/admin/cases")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/admin/stats")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "investigator", roles = "INVESTIGATOR")
    void investigatorCannotReachActuatorDetails() throws Exception {
        mvc.perform(get("/api/admin/cases")).andExpect(status().isOk());
        mvc.perform(get("/actuator/info")).andExpect(status().isForbidden());
    }

    @Test
    void seededDemoAccountsCanLogIn() throws Exception {
        mvc.perform(formLogin("/login").user("admin").password("admin123"))
                .andExpect(authenticated().withRoles("ADMIN"))
                .andExpect(redirectedUrl("/?admin=1"));
        mvc.perform(formLogin("/login").user("investigator").password("investigator123"))
                .andExpect(authenticated().withRoles("INVESTIGATOR"));
        mvc.perform(formLogin("/login").user("admin").password("wrong"))
                .andExpect(redirectedUrl("/login.html?error"));
    }
}
