package com.landr.backend.repository;

import com.landr.backend.entity.JobInfo;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface JobInfoRepository extends JpaRepository<JobInfo, UUID> {
    List<JobInfo> findByUserIdOrderByUpdatedAtDesc(String userId);
    Optional<JobInfo> findByIdAndUserId(UUID id, String userId);
}
