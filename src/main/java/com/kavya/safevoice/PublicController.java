package com.kavya.safevoice;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * Anonymous public endpoints. No account, no submitter logging: the analyse
 * step stores nothing, and submission persists only the approved scrubbed
 * text plus a hash of the tracking code.
 */
@RestController
@RequestMapping("/api")
public class PublicController {

    private final ScrubService service;
    private final CaseUpdateRepository updates;

    public PublicController(ScrubService service, CaseUpdateRepository updates) {
        this.service = service;
        this.updates = updates;
    }

    public record AnalyseRequest(String title, String category, String text) {}

    public record AnalyseResponse(String scrubbedText, int riskBefore, int riskAfter,
                                  String source, List<RuleScrubber.Change> changes) {}

    @PostMapping("/analyse")
    public ResponseEntity<?> analyse(@RequestBody AnalyseRequest request) {
        ResponseEntity<?> error = validate(request.title(), request.category(), request.text());
        if (error != null) return error;
        RuleScrubber.ScrubResult result =
                service.analyse(request.title(), request.category(), request.text());
        return ResponseEntity.ok(new AnalyseResponse(
                result.scrubbedText(), result.riskBefore(), result.riskAfter(),
                result.source(), result.changes()));
    }

    public record SubmitRequest(String title, String category, String scrubbedText,
                                int riskBefore, int riskAfter, String source) {}

    @PostMapping("/submit")
    public ResponseEntity<?> submit(@RequestBody SubmitRequest request) {
        ResponseEntity<?> error = validate(request.title(), request.category(), request.scrubbedText());
        if (error != null) return error;
        ScrubService.Submission submission = service.submit(
                request.title(), request.category(), request.scrubbedText(),
                request.riskBefore(), request.riskAfter(), request.source());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "trackingCode", submission.trackingCode(),
                "status", submission.savedCase().getStatus(),
                "message", "Save this tracking code now. It is shown only once and is the only way to follow your case."));
    }

    public record TrackUpdate(String status, String note, String createdAt) {}

    public record TrackResponse(String category, String status, String submittedAt,
                                List<TrackUpdate> updates) {}

    @GetMapping("/track")
    public ResponseEntity<?> track(@RequestParam String code) {
        return service.findByTrackingCode(code)
                .<ResponseEntity<?>>map(c -> ResponseEntity.ok(new TrackResponse(
                        c.getCategory(), c.getStatus(), c.getCreatedAt().toString(),
                        updates.findByCaseIdOrderByCreatedAtAsc(c.getId()).stream()
                                .map(u -> new TrackUpdate(u.getStatus(), u.getNote(), u.getCreatedAt().toString()))
                                .toList())))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Map.of("error", "No case found for that tracking code.")));
    }

    private ResponseEntity<?> validate(String title, String category, String text) {
        if (title == null || title.isBlank() || title.length() > 300) {
            return badRequest("A title of up to 300 characters is required.");
        }
        if (category == null || !ScrubService.CATEGORIES.contains(category)) {
            return badRequest("Category must be one of: " + String.join(", ", ScrubService.CATEGORIES));
        }
        if (text == null || text.isBlank() || text.length() > 8000) {
            return badRequest("Report text of up to 8000 characters is required.");
        }
        return null;
    }

    private ResponseEntity<?> badRequest(String message) {
        return ResponseEntity.badRequest().body(Map.of("error", message));
    }
}
