package com.kavya.safevoice;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * A submitted anonymous report. Privacy by design: only the SCRUBBED text is
 * stored — the reporter's original words are discarded at submission and are
 * never persisted. The tracking code is stored only as a SHA-256 hash.
 * No IP address or user-agent of the submitter is recorded anywhere.
 */
@Entity
@Table(name = "report_cases")
public class CaseEntity {

    public enum Status { RECEIVED, UNDER_REVIEW, ACTION_TAKEN, CLOSED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 300)
    private String title;

    @Column(nullable = false, length = 50)
    private String category;

    @Column(nullable = false, length = 8000)
    private String scrubbedText;

    private int riskBefore;
    private int riskAfter;

    /** GEMINI or RULE — which engine scrubbed this report. */
    @Column(nullable = false, length = 20)
    private String source;

    @Column(nullable = false, length = 30)
    private String status = Status.RECEIVED.name();

    /** SHA-256 hex of the tracking code. The code itself is shown once, never stored. */
    @Column(nullable = false, unique = true, length = 64)
    private String trackingCodeHash;

    @Column(nullable = false)
    private Instant createdAt = Instant.now();

    @Column(nullable = false)
    private Instant updatedAt = Instant.now();

    public Long getId() { return id; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getScrubbedText() { return scrubbedText; }
    public void setScrubbedText(String scrubbedText) { this.scrubbedText = scrubbedText; }
    public int getRiskBefore() { return riskBefore; }
    public void setRiskBefore(int riskBefore) { this.riskBefore = riskBefore; }
    public int getRiskAfter() { return riskAfter; }
    public void setRiskAfter(int riskAfter) { this.riskAfter = riskAfter; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getTrackingCodeHash() { return trackingCodeHash; }
    public void setTrackingCodeHash(String trackingCodeHash) { this.trackingCodeHash = trackingCodeHash; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
