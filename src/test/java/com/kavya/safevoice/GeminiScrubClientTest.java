package com.kavya.safevoice;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class GeminiScrubClientTest {

    @Test
    void noKeyReturnsEmptySoRulesTakeOver() {
        GeminiScrubClient client = new GeminiScrubClient("");
        assertTrue(client.scrub("t", "Fraud", "some text").isEmpty());
    }

    @Test
    void parsesValidGeminiJson() {
        GeminiScrubClient client = new GeminiScrubClient("test-key");
        String response = """
                {"candidates":[{"content":{"parts":[{"text":"{\\"scrubbedText\\":\\"A senior colleague took kickbacks.\\",\\"riskBefore\\":85,\\"riskAfter\\":12,\\"changes\\":[{\\"type\\":\\"RELATIONSHIP\\",\\"original\\":\\"my manager\\",\\"replacement\\":\\"a senior colleague\\",\\"reason\\":\\"Identifies your team.\\"}]}"}]}}]}
                """;
        var result = client.parse(response);
        assertTrue(result.isPresent());
        assertEquals("GEMINI", result.get().source());
        assertEquals(85, result.get().riskBefore());
        assertEquals(12, result.get().riskAfter());
        assertEquals(1, result.get().changes().size());
    }

    @Test
    void invalidGeminiOutputIsRejected() {
        GeminiScrubClient client = new GeminiScrubClient("test-key");
        assertTrue(client.parse("not json at all").isEmpty());
        assertTrue(client.parse("""
                {"candidates":[{"content":{"parts":[{"text":"{\\"scrubbedText\\":\\"\\",\\"riskBefore\\":500,\\"riskAfter\\":-1}"}]}}]}
                """).isEmpty());
    }

    @Test
    void serviceFallsBackToRulesWhenGeminiUnavailable() {
        GeminiScrubClient gemini = mock(GeminiScrubClient.class);
        when(gemini.scrub("t", "Fraud", "mail me at a@b.com"))
                .thenReturn(java.util.Optional.empty());
        ScrubService service = new ScrubService(gemini, new RuleScrubber(),
                mock(CaseRepository.class), mock(CaseUpdateRepository.class));
        var result = service.analyse("t", "Fraud", "mail me at a@b.com");
        assertEquals("RULE", result.source());
        assertTrue(result.scrubbedText().contains("[email removed]"));
    }
}
