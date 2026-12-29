package com.landr.backend.repository;

import com.landr.backend.entity.Interview;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InterviewRepository extends JpaRepository<Interview, UUID> {

    @Query("""
        SELECT i FROM Interview i
        JOIN FETCH i.jobInfo j
        WHERE j.id = :jobInfoId AND j.user.id = :userId AND i.completedAt IS NOT NULL
        ORDER BY i.updatedAt DESC
        """)
    List<Interview> findCompletedByJobInfoAndUser(
        @Param("jobInfoId") UUID jobInfoId,
        @Param("userId") String userId
    );

    @Query("""
        SELECT i FROM Interview i
        JOIN FETCH i.jobInfo j
        WHERE i.id = :id AND j.user.id = :userId
        """)
    Optional<Interview> findByIdAndUserId(
        @Param("id") UUID id,
        @Param("userId") String userId
    );

    @Query("""
        SELECT COUNT(i) FROM Interview i
        WHERE i.jobInfo.user.id = :userId AND i.completedAt IS NOT NULL
        """)
    long countCompletedByUserId(@Param("userId") String userId);
}
