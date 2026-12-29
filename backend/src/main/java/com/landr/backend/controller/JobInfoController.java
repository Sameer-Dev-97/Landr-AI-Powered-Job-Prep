package com.landr.backend.controller;

import com.landr.backend.dto.Dtos.JobInfoRequest;
import com.landr.backend.dto.Dtos.JobInfoResponse;
import com.landr.backend.entity.JobInfo;
import com.landr.backend.entity.User;
import com.landr.backend.exception.ApiException;
import com.landr.backend.repository.JobInfoRepository;
import com.landr.backend.service.CurrentUserService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/job-infos")
public class JobInfoController {

    private final JobInfoRepository jobInfoRepository;
    private final CurrentUserService currentUserService;

    public JobInfoController(
        JobInfoRepository jobInfoRepository,
        CurrentUserService currentUserService
    ) {
        this.jobInfoRepository = jobInfoRepository;
        this.currentUserService = currentUserService;
    }

    @GetMapping
    public List<JobInfoResponse> list() {
        String userId = currentUserService.getCurrentUserId();
        return jobInfoRepository.findByUserIdOrderByUpdatedAtDesc(userId)
            .stream()
            .map(JobInfoResponse::from)
            .toList();
    }

    @GetMapping("/{id}")
    public JobInfoResponse getById(@PathVariable UUID id) {
        String userId = currentUserService.getCurrentUserId();
        JobInfo jobInfo = jobInfoRepository.findByIdAndUserId(id, userId)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Job description not found", "NOT_FOUND"));
        return JobInfoResponse.from(jobInfo);
    }

    @PostMapping
    public ResponseEntity<JobInfoResponse> create(@Valid @RequestBody JobInfoRequest request) {
        User user = currentUserService.getCurrentUser();
        JobInfo jobInfo = new JobInfo();
        jobInfo.setName(request.name().trim());
        jobInfo.setTitle(normalizeTitle(request.title()));
        jobInfo.setExperienceLevel(request.experienceLevel());
        jobInfo.setDescription(request.description().trim());
        jobInfo.setUser(user);

        JobInfo saved = jobInfoRepository.save(jobInfo);
        return ResponseEntity.status(HttpStatus.CREATED).body(JobInfoResponse.from(saved));
    }

    @PutMapping("/{id}")
    public JobInfoResponse update(@PathVariable UUID id, @Valid @RequestBody JobInfoRequest request) {
        String userId = currentUserService.getCurrentUserId();
        JobInfo jobInfo = jobInfoRepository.findByIdAndUserId(id, userId)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Job description not found", "NOT_FOUND"));

        jobInfo.setName(request.name().trim());
        jobInfo.setTitle(normalizeTitle(request.title()));
        jobInfo.setExperienceLevel(request.experienceLevel());
        jobInfo.setDescription(request.description().trim());

        JobInfo saved = jobInfoRepository.save(jobInfo);
        return JobInfoResponse.from(saved);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        String userId = currentUserService.getCurrentUserId();
        JobInfo jobInfo = jobInfoRepository.findByIdAndUserId(id, userId)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Job description not found", "NOT_FOUND"));
        jobInfoRepository.delete(jobInfo);
        return ResponseEntity.noContent().build();
    }

    private String normalizeTitle(String title) {
        if (title == null || title.isBlank()) {
            return null;
        }
        return title.trim();
    }
}
