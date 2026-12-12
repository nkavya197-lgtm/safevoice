package com.kavya.safevoice;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CaseUpdateRepository extends JpaRepository<CaseUpdateEntity, Long> {
    List<CaseUpdateEntity> findByCaseIdOrderByCreatedAtAsc(Long caseId);
}
