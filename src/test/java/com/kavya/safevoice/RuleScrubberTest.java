package com.kavya.safevoice;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RuleScrubberTest {

    private final RuleScrubber scrubber = new RuleScrubber();

    @Test
    void removesContactDetailsAndExplainsWhy() {
        var result = scrubber.scrub(
                "Contact me at kavya.personal@gmail.com or call 9346629663 for proof.");
        assertFalse(result.scrubbedText().contains("kavya.personal@gmail.com"));
        assertFalse(result.scrubbedText().contains("9346629663"));
        assertTrue(result.changes().stream().anyMatch(c -> c.type().equals("EMAIL")));
        assertTrue(result.changes().stream().anyMatch(c -> c.type().equals("PHONE_OR_ID")));
        assertTrue(result.changes().stream().allMatch(c -> !c.reason().isBlank()));
    }

    @Test
    void generalisesRelationshipDatesAndLocations() {
        var result = scrubber.scrub(
                "My manager shouted at me on 12/12/2026 at 3:30 PM in the Vizag branch on the 3rd floor.");
        assertFalse(result.scrubbedText().toLowerCase().contains("my manager"));
        assertFalse(result.scrubbedText().contains("12/12/2026"));
        assertFalse(result.scrubbedText().contains("3:30"));
        assertTrue(result.scrubbedText().contains("a senior colleague"));
        assertTrue(result.scrubbedText().contains("recently"));
    }

    @Test
    void removesPersonNames() {
        var result = scrubber.scrub(
                "Mr. Ramesh Kumar approved the fake bills and Suresh Reddy signed them.");
        assertFalse(result.scrubbedText().contains("Ramesh"));
        assertFalse(result.scrubbedText().contains("Suresh Reddy"));
    }

    @Test
    void riskScoreDropsSharplyAfterScrubbing() {
        String loaded = "I am the only woman in a team of 4. My manager Mr. Ramesh Kumar "
                + "threatened me on 12 Dec 2026 at 4:15 PM in room 204 of the Vizag branch. "
                + "Call me on 9346629663 or mail kavya.personal@gmail.com.";
        var result = scrubber.scrub(loaded);
        assertTrue(result.riskBefore() >= 70, "before=" + result.riskBefore());
        assertTrue(result.riskAfter() <= 20, "after=" + result.riskAfter());
        assertTrue(result.riskAfter() < result.riskBefore());
        assertEquals("RULE", result.source());
    }

    @Test
    void smallTeamAndUniqueRoleAreFlagged() {
        var result = scrubber.scrub("Only 3 people know this, and I am the only intern here.");
        assertTrue(result.changes().stream().anyMatch(c -> c.type().equals("SMALL_TEAM")));
        assertTrue(result.changes().stream().anyMatch(c -> c.type().equals("UNIQUE_ROLE")));
    }

    @Test
    void cleanTextScoresLowAndStaysIntact() {
        String clean = "Vendor contracts are being steered to one supplier in exchange for payments. "
                + "Quotations from other vendors were altered before approval.";
        var result = scrubber.scrub(clean);
        assertEquals(clean, result.scrubbedText());
        assertTrue(result.riskBefore() <= 20);
    }
}
