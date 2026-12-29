package com.landr.backend.repository;

import com.landr.backend.entity.InterviewMessage;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InterviewMessageRepository extends JpaRepository<InterviewMessage, UUID> {
    List<InterviewMessage> findByInterviewIdOrderByCreatedAtAsc(UUID interviewId);
}
