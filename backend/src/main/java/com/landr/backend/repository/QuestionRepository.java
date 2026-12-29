package com.landr.backend.repository;

import com.landr.backend.entity.Question;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface QuestionRepository extends JpaRepository<Question, UUID> {

    List<Question> findByJobInfoIdOrderByCreatedAtAsc(UUID jobInfoId);

    @Query("""
        SELECT q FROM Question q
        JOIN FETCH q.jobInfo j
        WHERE q.id = :id AND j.user.id = :userId
        """)
    Optional<Question> findByIdAndUserId(
        @Param("id") UUID id,
        @Param("userId") String userId
    );

    @Query("SELECT COUNT(q) FROM Question q WHERE q.jobInfo.user.id = :userId")
    long countByUserId(@Param("userId") String userId);
}
