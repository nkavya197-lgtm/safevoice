package com.kavya.safevoice;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AuditEventRepository extends JpaRepository<AuditEventEntity, Long> {
    List<AuditEventEntity> findByCaseIdOrderByCreatedAtAsc(Long caseId);
}
