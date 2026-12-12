package com.kavya.safevoice;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

/**
 * Seeds realistic demo cases (already scrubbed, as real submissions would be)
 * so the investigator dashboard is not empty on first run. Demo tracking
 * codes are documented in the README: SV-DEMO-0001 .. SV-DEMO-0004.
 */
@Component
@Order(2)
public class DemoDataSeeder implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);

    private final CaseRepository cases;
    private final CaseUpdateRepository updates;
    private final AuditEventRepository audit;

    public DemoDataSeeder(CaseRepository cases, CaseUpdateRepository updates, AuditEventRepository audit) {
        this.cases = cases;
        this.updates = updates;
        this.audit = audit;
    }

    @Override
    public void run(String... args) {
        if (cases.count() > 0) return;
        seed("SV-DEMO-0001", "Procurement kickbacks in vendor selection", "Corruption",
                "A senior colleague has been steering vendor contracts to one supplier in exchange for "
                        + "payments. Quotations from other vendors were altered before approval, and the "
                        + "chosen supplier's prices are consistently higher than market rates. This has "
                        + "happened repeatedly over recent months.",
                82, 14, "GEMINI", CaseEntity.Status.UNDER_REVIEW, 9);
        seed("SV-DEMO-0002", "Repeated verbal abuse in team meetings", "Harassment",
                "A senior colleague repeatedly shouts at junior staff during meetings and mocks their "
                        + "work in front of others. Several people have stopped speaking up. The behaviour "
                        + "happened again recently during work hours at the workplace.",
                74, 11, "RULE", CaseEntity.Status.RECEIVED, 3);
        seed("SV-DEMO-0003", "Safety checks skipped on production line", "Safety",
                "Mandatory safety inspections are being signed off without being performed. Equipment "
                        + "with known faults remains in use, and staff were told not to record the defects. "
                        + "An incident is likely if this continues.",
                68, 9, "GEMINI", CaseEntity.Status.ACTION_TAKEN, 15);
        seed("SV-DEMO-0004", "Expense claims inflated with duplicate bills", "Fraud",
                "The same travel bills have been submitted multiple times under different expense "
                        + "claims, and amounts were increased before submission. Approvals appear to have "
                        + "been given without verification over recent months.",
                79, 16, "RULE", CaseEntity.Status.CLOSED, 30);
        log.info("Seeded 4 demo cases");
    }

    private void seed(String trackingCode, String title, String category, String scrubbedText,
                      int riskBefore, int riskAfter, String source,
                      CaseEntity.Status status, int daysAgo) {
        Instant created = Instant.now().minus(daysAgo, ChronoUnit.DAYS);
        CaseEntity entity = new CaseEntity();
        entity.setTitle(title);
        entity.setCategory(category);
        entity.setScrubbedText(scrubbedText);
        entity.setRiskBefore(riskBefore);
        entity.setRiskAfter(riskAfter);
        entity.setSource(source);
        entity.setStatus(status.name());
        entity.setTrackingCodeHash(ScrubService.sha256(ScrubService.normalise(trackingCode)));
        entity.setCreatedAt(created);
        entity.setUpdatedAt(created.plus(1, ChronoUnit.DAYS));
        CaseEntity saved = cases.save(entity);

        CaseUpdateEntity received = new CaseUpdateEntity();
        received.setCaseId(saved.getId());
        received.setStatus(CaseEntity.Status.RECEIVED.name());
        received.setNote("Your report was received. Keep your tracking code safe — it is the only way to follow this case.");
        received.setCreatedAt(created);
        updates.save(received);

        if (status != CaseEntity.Status.RECEIVED) {
            CaseUpdateEntity progress = new CaseUpdateEntity();
            progress.setCaseId(saved.getId());
            progress.setStatus(status.name());
            progress.setNote(switch (status) {
                case UNDER_REVIEW -> "An investigator is reviewing your report. No action is needed from you.";
                case ACTION_TAKEN -> "Action has been taken based on your report. Thank you for speaking up.";
                case CLOSED -> "This case has been closed after review. Thank you for speaking up.";
                default -> "";
            });
            progress.setCreatedAt(created.plus(1, ChronoUnit.DAYS));
            updates.save(progress);

            AuditEventEntity event = new AuditEventEntity();
            event.setCaseId(saved.getId());
            event.setActor("investigator");
            event.setAction("STATUS_CHANGED");
            event.setDetails("RECEIVED -> " + status.name());
            event.setCreatedAt(created.plus(1, ChronoUnit.DAYS));
            audit.save(event);
        }
    }
}
