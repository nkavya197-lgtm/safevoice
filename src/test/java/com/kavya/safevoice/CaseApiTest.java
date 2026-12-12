package com.kavya.safevoice;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:safevoice-test;DB_CLOSE_DELAY=-1",
        "gemini.api.key="
})
@AutoConfigureMockMvc
class CaseApiTest {

    @Autowired MockMvc mvc;
    @Autowired CaseRepository cases;
    private final ObjectMapper json = new ObjectMapper();

    @Test
    void analyseScrubsAndExplainsWithoutStoringAnything() throws Exception {
        long before = cases.count();
        mvc.perform(post("/api/analyse").contentType(MediaType.APPLICATION_JSON).content("""
                {"title":"Kickbacks","category":"Corruption",
                 "text":"My manager Mr. Ramesh Kumar took money on 12/12/2026. Call 9346629663."}
                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("RULE"))
                .andExpect(jsonPath("$.changes.length()").value(org.hamcrest.Matchers.greaterThan(0)));
        assertEquals(before, cases.count(), "analyse must not persist anything");
    }

    @Test
    void submitStoresScrubbedOnlyAndTrackingCodeWorks() throws Exception {
        MvcResult result = mvc.perform(post("/api/submit").contentType(MediaType.APPLICATION_JSON).content("""
                {"title":"Expense fraud","category":"Fraud",
                 "scrubbedText":"Duplicate bills were submitted under different claims.",
                 "riskBefore":80,"riskAfter":10,"source":"RULE"}
                """))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode body = json.readTree(result.getResponse().getContentAsString());
        String code = body.get("trackingCode").asText();
        assertTrue(code.startsWith("SV-"));

        CaseEntity stored = cases.findAll().stream()
                .filter(c -> c.getTitle().equals("Expense fraud")).findFirst().orElseThrow();
        assertEquals("Duplicate bills were submitted under different claims.", stored.getScrubbedText());
        assertFalse(stored.getTrackingCodeHash().contains(code.replace("-", "")),
                "raw tracking code must never be stored");

        mvc.perform(get("/api/track").param("code", code))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RECEIVED"))
                .andExpect(jsonPath("$.updates.length()").value(1));
    }

    @Test
    void wrongTrackingCodeGetsGenericNotFound() throws Exception {
        mvc.perform(get("/api/track").param("code", "SV-XXXX-XXXX-XXXX"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("No case found for that tracking code."));
    }

    @Test
    void invalidCategoryRejected() throws Exception {
        mvc.perform(post("/api/analyse").contentType(MediaType.APPLICATION_JSON).content("""
                {"title":"x","category":"Nonsense","text":"something happened"}
                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    @WithMockUser(username = "investigator", roles = "INVESTIGATOR")
    void investigatorCanListFilterAndUpdateStatus() throws Exception {
        mvc.perform(get("/api/admin/cases"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(org.hamcrest.Matchers.greaterThanOrEqualTo(4)));
        mvc.perform(get("/api/admin/cases").param("category", "Safety"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].category").value("Safety"));

        Long id = cases.findAll().get(0).getId();
        mvc.perform(post("/api/admin/cases/" + id + "/status").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"UNDER_REVIEW\",\"note\":\"Looking into it.\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UNDER_REVIEW"));
    }

    @Test
    @WithMockUser(username = "admin", roles = "ADMIN")
    void statsReportRiskReduction() throws Exception {
        mvc.perform(get("/api/admin/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCases").value(org.hamcrest.Matchers.greaterThanOrEqualTo(4)))
                .andExpect(jsonPath("$.averageRiskReduction").isNumber())
                .andExpect(jsonPath("$.byCategory").isMap());
    }
}
