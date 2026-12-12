package com.kavya.safevoice;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Calls the Gemini API to scrub identity leaks from a complaint, including
 * writing-style fingerprints a regex cannot catch. Returns empty when no API
 * key is configured or the call/output fails validation, so the caller falls
 * back to the rule engine. The key comes from GEMINI_API_KEY and is never
 * stored in the repository.
 */
@Service
public class GeminiScrubClient {
    private static final Logger log = LoggerFactory.getLogger(GeminiScrubClient.class);

    private final String apiKey;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public GeminiScrubClient(@Value("${gemini.api.key:}") String apiKey) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.restClient = RestClient.create("https://generativelanguage.googleapis.com");
        this.objectMapper = new ObjectMapper();
    }

    public Optional<RuleScrubber.ScrubResult> scrub(String title, String category, String text) {
        if (apiKey.isBlank()) {
            log.info("Gemini scrub skipped: no API key configured");
            return Optional.empty();
        }
        try {
            String prompt = """
                    You protect whistleblowers. Rewrite the complaint below so the writer cannot be
                    identified from their words: remove or generalise names, contact details, IDs,
                    relationship phrases ("my manager"), exact dates/times, specific locations,
                    small-team details, and distinctive phrasing — while keeping every fact that
                    matters for an investigation. Reply with ONLY a JSON object, no markdown, with keys:
                    scrubbedText (string), riskBefore (integer 0-100, identifiability of the original),
                    riskAfter (integer 0-100, identifiability of your rewrite),
                    changes (array of objects with keys type, original, replacement, reason;
                    reason is one short sentence explaining how the original could identify the writer).

                    Category: %s
                    Title: %s
                    Complaint: %s
                    """.formatted(category, title, text);
            Map<String, Object> body = Map.of(
                    "contents", List.of(Map.of(
                            "parts", List.of(Map.of("text", prompt)))));
            String response = restClient.post()
                    .uri("/v1beta/models/gemini-3.8-flash:generateContent?key={key}", apiKey)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            return parse(response);
        } catch (Exception e) {
            log.warn("Gemini scrub failed, falling back to rules: {}", e.getMessage());
            return Optional.empty();
        }
    }

    Optional<RuleScrubber.ScrubResult> parse(String response) {
        try {
            JsonNode root = objectMapper.readTree(response);
            String text = root.path("candidates").path(0).path("content")
                    .path("parts").path(0).path("text").asText("");
            text = text.replaceAll("(?s)^```(?:json)?\\s*", "").replaceAll("\\s*```$", "").trim();
            JsonNode json = objectMapper.readTree(text);

            String scrubbed = json.path("scrubbedText").asText("").trim();
            int riskBefore = json.path("riskBefore").asInt(-1);
            int riskAfter = json.path("riskAfter").asInt(-1);
            if (scrubbed.isBlank() || riskBefore < 0 || riskBefore > 100
                    || riskAfter < 0 || riskAfter > 100) {
                log.warn("Gemini scrub output failed validation");
                return Optional.empty();
            }
            List<RuleScrubber.Change> changes = new ArrayList<>();
            for (JsonNode c : json.path("changes")) {
                String original = c.path("original").asText("");
                String replacement = c.path("replacement").asText("");
                String reason = c.path("reason").asText("");
                if (!original.isBlank() && !reason.isBlank()) {
                    changes.add(new RuleScrubber.Change(
                            c.path("type").asText("IDENTITY_LEAK"), original, replacement, reason));
                }
            }
            return Optional.of(new RuleScrubber.ScrubResult(
                    scrubbed, riskBefore, riskAfter, changes, "GEMINI"));
        } catch (Exception e) {
            log.warn("Could not parse Gemini scrub response: {}", e.getMessage());
            return Optional.empty();
        }
    }
}
