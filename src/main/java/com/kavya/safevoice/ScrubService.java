package com.kavya.safevoice;

import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.Set;

/**
 * Orchestrates scrubbing (Gemini first, rules fallback), anonymous submission
 * and tracking-code lookup.
 *
 * Privacy decisions:
 * - Only the scrubbed text is ever persisted; the original is discarded.
 * - Tracking codes are stored only as SHA-256 hashes and shown once.
 * - No submitter IP / user-agent is recorded.
 */
@Service
public class ScrubService {

    public static final Set<String> CATEGORIES =
            Set.of("Harassment", "Fraud", "Safety", "Corruption", "Discrimination", "Other");

    private static final char[] CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789".toCharArray();
    private static final String DUMMY_HASH = sha256("safevoice-dummy-code-for-constant-work");

    private final GeminiScrubClient gemini;
    private final RuleScrubber rules;
    private final CaseRepository cases;
    private final CaseUpdateRepository updates;
    private final SecureRandom random = new SecureRandom();

    public ScrubService(GeminiScrubClient gemini, RuleScrubber rules,
                        CaseRepository cases, CaseUpdateRepository updates) {
        this.gemini = gemini;
        this.rules = rules;
        this.cases = cases;
        this.updates = updates;
    }

    /** Gemini first; rule engine whenever Gemini is unavailable or invalid. */
    public RuleScrubber.ScrubResult analyse(String title, String category, String text) {
        return gemini.scrub(title, category, text)
                .orElseGet(() -> rules.scrub(text));
    }

    public record Submission(CaseEntity savedCase, String trackingCode) {}

    /**
     * Persist a report. The caller passes the scrubbed text the reporter
     * approved; the original never reaches this method's storage.
     */
    public Submission submit(String title, String category, String scrubbedText,
                             int riskBefore, int riskAfter, String source) {
        String code = generateTrackingCode();
        CaseEntity entity = new CaseEntity();
        entity.setTitle(title.trim());
        entity.setCategory(category);
        entity.setScrubbedText(scrubbedText.trim());
        entity.setRiskBefore(clamp(riskBefore));
        entity.setRiskAfter(clamp(riskAfter));
        entity.setSource("GEMINI".equals(source) ? "GEMINI" : "RULE");
        entity.setStatus(CaseEntity.Status.RECEIVED.name());
        entity.setTrackingCodeHash(sha256(normalise(code)));
        CaseEntity saved = cases.save(entity);

        CaseUpdateEntity received = new CaseUpdateEntity();
        received.setCaseId(saved.getId());
        received.setStatus(CaseEntity.Status.RECEIVED.name());
        received.setNote("Your report was received. Keep your tracking code safe — it is the only way to follow this case.");
        updates.save(received);

        return new Submission(saved, code);
    }

    /**
     * Look up a case by tracking code. Always hashes and always performs a
     * constant-time comparison, so a wrong code reveals nothing about
     * whether any code exists.
     */
    public java.util.Optional<CaseEntity> findByTrackingCode(String code) {
        String hash = sha256(normalise(code == null ? "" : code));
        java.util.Optional<CaseEntity> found = cases.findByTrackingCodeHash(hash);
        String stored = found.map(CaseEntity::getTrackingCodeHash).orElse(DUMMY_HASH);
        boolean matches = MessageDigest.isEqual(
                stored.getBytes(StandardCharsets.UTF_8),
                hash.getBytes(StandardCharsets.UTF_8));
        return matches ? found : java.util.Optional.empty();
    }

    String generateTrackingCode() {
        StringBuilder sb = new StringBuilder("SV");
        for (int group = 0; group < 3; group++) {
            sb.append('-');
            for (int i = 0; i < 4; i++) {
                sb.append(CODE_ALPHABET[random.nextInt(CODE_ALPHABET.length)]);
            }
        }
        return sb.toString();
    }

    static String normalise(String code) {
        return code.trim().toUpperCase().replaceAll("[\\s-]", "");
    }

    static String sha256(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private int clamp(int risk) {
        return Math.max(0, Math.min(100, risk));
    }
}
