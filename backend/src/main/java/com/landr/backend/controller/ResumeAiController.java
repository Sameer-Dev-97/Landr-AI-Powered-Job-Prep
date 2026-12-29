package com.landr.backend.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.landr.backend.entity.JobInfo;
import com.landr.backend.entity.User;
import com.landr.backend.exception.ApiException;
import com.landr.backend.repository.JobInfoRepository;
import com.landr.backend.service.CurrentUserService;
import com.landr.backend.service.GeminiService;
import com.landr.backend.service.PermissionService;
import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/ai/resumes")
public class ResumeAiController {

    private static final long MAX_FILE_SIZE_BYTES = 10L * 1024L * 1024L;
    private static final Set<String> ALLOWED_MIME_TYPES = Set.of(
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text/plain"
    );

    private final JobInfoRepository jobInfoRepository;
    private final CurrentUserService currentUserService;
    private final PermissionService permissionService;
    private final GeminiService geminiService;

    public ResumeAiController(
        JobInfoRepository jobInfoRepository,
        CurrentUserService currentUserService,
        PermissionService permissionService,
        GeminiService geminiService
    ) {
        this.jobInfoRepository = jobInfoRepository;
        this.currentUserService = currentUserService;
        this.permissionService = permissionService;
        this.geminiService = geminiService;
    }

    @GetMapping("/can-analyze")
    public Map<String, Boolean> canAnalyze() {
        User user = currentUserService.getCurrentUser();
        return Map.of("allowed", permissionService.canRunResumeAnalysis(user));
    }

    @PostMapping(value = "/analyze", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public JsonNode analyze(
        @RequestParam("resumeFile") MultipartFile resumeFile,
        @RequestParam("jobInfoId") UUID jobInfoId
    ) throws IOException {
        User user = currentUserService.getCurrentUser();

        if (resumeFile == null || resumeFile.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid request: resumeFile is required");
        }
        if (resumeFile.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "File size exceeds 10MB limit");
        }

        String contentType = resumeFile.getContentType();
        if (contentType == null || !ALLOWED_MIME_TYPES.contains(contentType)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please upload a PDF, Word document, or text file");
        }

        JobInfo jobInfo = jobInfoRepository.findByIdAndUserId(jobInfoId, user.getId())
            .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "You do not have permission to do this", "FORBIDDEN"));

        if (!permissionService.canRunResumeAnalysis(user)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "PLAN_LIMIT", "PLAN_LIMIT");
        }

        return geminiService.analyzeResume(resumeFile.getBytes(), contentType, jobInfo);
    }
}
