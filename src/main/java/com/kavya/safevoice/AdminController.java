package com.kavya.safevoice;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Investigator/admin endpoints. All require login (ADMIN or INVESTIGATOR). */
@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private static final Set<String> SORT_FIELDS = Set.of("id", "createdAt", "riskBefore", "riskAfter");

    private final CaseRepository cases;
    private final CaseUpdateRepository updates;
    private final AuditEventRepository audit;

    public AdminController(CaseRepository cases, CaseUpdateRepository updates, AuditEventRepository audit) {
        this.cases = cases;
        this.updates = updates;
        this.audit = audit;
    }

    public record CaseSummary(Long id, String title, String category, String status, String source,
                              int riskBefore, int riskAfter, String createdAt) {}

    public record PageResponse(List<CaseSummary> content, int page, int size,
                               long totalElements, int totalPages) {}

    @GetMapping("/cases")
    public PageResponse list(@RequestParam(required = false) String search,
                             @RequestParam(required = false) String category,
                             @RequestParam(required = false) String status,
                             @RequestParam(required = false) String source,
                             @RequestParam(defaultValue = "0") int page,
                             @RequestParam(defaultValue = "10") int size,
                             @RequestParam(defaultValue = "id,desc") String sort) {
        String[] parts = sort.split(",");
        String field = SORT_FIELDS.contains(parts[0]) ? parts[0] : "id";
        Sort.Direction direction = parts.length > 1 && parts[1].equalsIgnoreCase("asc")
                ? Sort.Direction.ASC : Sort.Direction.DESC;
        int safeSize = Math.max(1, Math.min(100, size));
        Page<CaseEntity> result = cases.search(search, category, status, source,
                PageRequest.of(Math.max(0, page), safeSize, Sort.by(direction, field)));
        return new PageResponse(
                result.getContent().stream().map(AdminController::summary).toList(),
                result.getNumber(), result.getSize(), result.getTotalElements(), result.getTotalPages());
    }

    public record CaseDetail(Long id, String title, String category, String scrubbedText, String status,
                             String source, int riskBefore, int riskAfter, String createdAt, String updatedAt,
                             List<Map<String, String>> updates, List<Map<String, String>> audit) {}

    @GetMapping("/cases/{id}")
    public ResponseEntity<?> detail(@PathVariable Long id) {
        return cases.findById(id)
                .<ResponseEntity<?>>map(c -> ResponseEntity.ok(new CaseDetail(
                        c.getId(), c.getTitle(), c.getCategory(), c.getScrubbedText(), c.getStatus(),
                        c.getSource(), c.getRiskBefore(), c.getRiskAfter(),
                        c.getCreatedAt().toString(), c.getUpdatedAt().toString(),
                        updates.findByCaseIdOrderByCreatedAtAsc(id).stream()
                                .map(u -> Map.of("status", u.getStatus(),
                                        "note", u.getNote() == null ? "" : u.getNote(),
                                        "createdAt", u.getCreatedAt().toString()))
                                .toList(),
                        audit.findByCaseIdOrderByCreatedAtAsc(id).stream()
                                .map(a -> Map.of("actor", a.getActor(), "action", a.getAction(),
                                        "details", a.getDetails() == null ? "" : a.getDetails(),
                                        "createdAt", a.getCreatedAt().toString()))
                                .toList())))
                .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "Case not found.")));
    }

    public record StatusRequest(String status, String note) {}

    @PostMapping("/cases/{id}/status")
    public ResponseEntity<?> updateStatus(@PathVariable Long id,
                                          @RequestBody StatusRequest request,
                                          Authentication authentication) {
        CaseEntity.Status newStatus;
        try {
            newStatus = CaseEntity.Status.valueOf(request.status() == null ? "" : request.status());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error",
                    "Status must be one of RECEIVED, UNDER_REVIEW, ACTION_TAKEN, CLOSED."));
        }
        return cases.findById(id)
                .<ResponseEntity<?>>map(c -> {
                    String old = c.getStatus();
                    c.setStatus(newStatus.name());
                    c.setUpdatedAt(Instant.now());
                    cases.save(c);

                    CaseUpdateEntity update = new CaseUpdateEntity();
                    update.setCaseId(id);
                    update.setStatus(newStatus.name());
                    update.setNote(request.note());
                    updates.save(update);

                    AuditEventEntity event = new AuditEventEntity();
                    event.setCaseId(id);
                    event.setActor(authentication.getName());
                    event.setAction("STATUS_CHANGED");
                    event.setDetails(old + " -> " + newStatus.name()
                            + (request.note() == null || request.note().isBlank() ? "" : ": " + request.note()));
                    audit.save(event);

                    return ResponseEntity.ok(summary(c));
                })
                .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "Case not found.")));
    }

    @GetMapping("/stats")
    public Map<String, Object> stats() {
        List<CaseEntity> all = cases.findAll();
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalCases", all.size());
        stats.put("byCategory", countBy(all, CaseEntity::getCategory));
        stats.put("byStatus", countBy(all, CaseEntity::getStatus));
        stats.put("bySource", countBy(all, CaseEntity::getSource));
        long aiScrubbed = all.stream().filter(c -> "GEMINI".equals(c.getSource())).count();
        stats.put("aiScrubbed", aiScrubbed);
        stats.put("aiSharePercent", all.isEmpty() ? 0.0
                : Math.round(aiScrubbed * 1000.0 / all.size()) / 10.0);
        stats.put("averageRiskBefore", average(all, CaseEntity::getRiskBefore));
        stats.put("averageRiskAfter", average(all, CaseEntity::getRiskAfter));
        stats.put("averageRiskReduction", Math.round(
                (average(all, CaseEntity::getRiskBefore) - average(all, CaseEntity::getRiskAfter)) * 10.0) / 10.0);
        return stats;
    }

    private Map<String, Long> countBy(List<CaseEntity> all,
                                      java.util.function.Function<CaseEntity, String> key) {
        Map<String, Long> counts = new LinkedHashMap<>();
        for (CaseEntity c : all) counts.merge(key.apply(c), 1L, Long::sum);
        return counts;
    }

    private double average(List<CaseEntity> all, java.util.function.ToIntFunction<CaseEntity> value) {
        if (all.isEmpty()) return 0.0;
        return Math.round(all.stream().mapToInt(value).average().orElse(0) * 10.0) / 10.0;
    }

    private static CaseSummary summary(CaseEntity c) {
        return new CaseSummary(c.getId(), c.getTitle(), c.getCategory(), c.getStatus(), c.getSource(),
                c.getRiskBefore(), c.getRiskAfter(), c.getCreatedAt().toString());
    }
}
