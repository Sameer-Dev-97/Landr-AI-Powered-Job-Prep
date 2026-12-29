package com.landr.backend.controller;

import com.landr.backend.dto.Dtos.CondensedMessageResponse;
import com.landr.backend.dto.Dtos.CreateInterviewRequest;
import com.landr.backend.dto.Dtos.EndInterviewRequest;
import com.landr.backend.dto.Dtos.InterviewResponse;
import com.landr.backend.dto.Dtos.InterviewTurnRequest;
import com.landr.backend.dto.Dtos.InterviewTurnResponse;
import com.landr.backend.dto.Dtos.UpdateInterviewRequest;
import com.landr.backend.entity.Interview;
import com.landr.backend.entity.InterviewMessage;
import com.landr.backend.entity.JobInfo;
import com.landr.backend.entity.User;
import com.landr.backend.exception.ApiException;
import com.landr.backend.repository.InterviewMessageRepository;
import com.landr.backend.repository.InterviewRepository;
import com.landr.backend.repository.JobInfoRepository;
import com.landr.backend.service.CurrentUserService;
import com.landr.backend.service.GeminiService;
import com.landr.backend.service.PermissionService;
import com.landr.backend.service.RateLimitService;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/interviews")
public class InterviewController {

    private final InterviewRepository interviewRepository;
    private final InterviewMessageRepository messageRepository;
    private final JobInfoRepository jobInfoRepository;
    private final CurrentUserService currentUserService;
    private final PermissionService permissionService;
    private final RateLimitService rateLimitService;
    private final GeminiService geminiService;

    public InterviewController(
        InterviewRepository interviewRepository,
        InterviewMessageRepository messageRepository,
        JobInfoRepository jobInfoRepository,
        CurrentUserService currentUserService,
        PermissionService permissionService,
        RateLimitService rateLimitService,
        GeminiService geminiService
    ) {
        this.interviewRepository = interviewRepository;
        this.messageRepository = messageRepository;
        this.jobInfoRepository = jobInfoRepository;
        this.currentUserService = currentUserService;
        this.permissionService = permissionService;
        this.rateLimitService = rateLimitService;
        this.geminiService = geminiService;
    }

    @GetMapping
    public List<InterviewResponse> listByJobInfo(@RequestParam UUID jobInfoId) {
        String userId = currentUserService.getCurrentUserId();
        return interviewRepository.findCompletedByJobInfoAndUser(jobInfoId, userId)
            .stream()
            .map(InterviewResponse::from)
            .toList();
    }

    @GetMapping("/can-create")
    public Map<String, Boolean> canCreate() {
        User user = currentUserService.getCurrentUser();
        return Map.of("allowed", permissionService.canCreateInterview(user));
    }

    @PostMapping
    public ResponseEntity<InterviewResponse> create(@Valid @RequestBody CreateInterviewRequest request) {
        User user = currentUserService.getCurrentUser();
        if (!permissionService.canCreateInterview(user)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "PLAN_LIMIT", "PLAN_LIMIT");
        }

        if (!rateLimitService.allowInterviewCreate(user.getId())) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMIT", "RATE_LIMIT");
        }

        JobInfo jobInfo = jobInfoRepository.findByIdAndUserId(request.jobInfoId(), user.getId())
            .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "You don't have permission to do this", "FORBIDDEN"));

        Interview interview = new Interview();
        interview.setJobInfo(jobInfo);
        interview.setDuration("00:00:00");
        Interview saved = interviewRepository.save(interview);

        // Generate and persist the interviewer's opening question via Gemini
        String openingReply = geminiService.generateInterviewReply(jobInfo, user.getName(), List.of());
        InterviewMessage openingMessage = new InterviewMessage();
        openingMessage.setInterview(saved);
        openingMessage.setSpeaker(InterviewMessage.Speaker.AGENT);
        openingMessage.setContent(openingReply);
        messageRepository.save(openingMessage);

        return ResponseEntity.status(HttpStatus.CREATED).body(InterviewResponse.from(saved));
    }

    @GetMapping("/{id}")
    public InterviewResponse getById(@PathVariable UUID id) {
        String userId = currentUserService.getCurrentUserId();
        Interview interview = interviewRepository.findByIdAndUserId(id, userId)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Interview not found", "NOT_FOUND"));
        return InterviewResponse.from(interview);
    }

    @PatchMapping("/{id}")
    public InterviewResponse update(
        @PathVariable UUID id,
        @RequestBody UpdateInterviewRequest request
    ) {
        String userId = currentUserService.getCurrentUserId();
        Interview interview = interviewRepository.findByIdAndUserId(id, userId)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Interview not found", "NOT_FOUND"));

        if (request.duration() != null && !request.duration().isBlank()) {
            interview.setDuration(request.duration());
        }
        if (Boolean.TRUE.equals(request.completed()) && interview.getCompletedAt() == null) {
            interview.setCompletedAt(Instant.now());
        }

        Interview saved = interviewRepository.save(interview);
        return InterviewResponse.from(saved);
    }

    @PostMapping("/{id}/turn")
    public InterviewTurnResponse sendTurn(
        @PathVariable UUID id,
        @Valid @RequestBody InterviewTurnRequest request
    ) {
        User user = currentUserService.getCurrentUser();
        Interview interview = interviewRepository.findByIdAndUserId(id, user.getId())
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Interview not found", "NOT_FOUND"));

        if (interview.getCompletedAt() != null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Interview has already ended", "BAD_REQUEST");
        }

        InterviewMessage userMessage = new InterviewMessage();
        userMessage.setInterview(interview);
        userMessage.setSpeaker(InterviewMessage.Speaker.USER);
        userMessage.setContent(request.message().trim());
        messageRepository.save(userMessage);

        List<InterviewMessage> history = messageRepository.findByInterviewIdOrderByCreatedAtAsc(interview.getId());
        String reply = geminiService.generateInterviewReply(interview.getJobInfo(), user.getName(), history);

        InterviewMessage agentMessage = new InterviewMessage();
        agentMessage.setInterview(interview);
        agentMessage.setSpeaker(InterviewMessage.Speaker.AGENT);
        agentMessage.setContent(reply);
        messageRepository.save(agentMessage);

        List<InterviewMessage> updatedHistory = new ArrayList<>(history);
        updatedHistory.add(agentMessage);

        return new InterviewTurnResponse(reply, condenseMessages(updatedHistory));
    }

    @PostMapping("/{id}/end")
    public InterviewResponse endInterview(
        @PathVariable UUID id,
        @RequestBody(required = false) EndInterviewRequest request
    ) {
        String userId = currentUserService.getCurrentUserId();
        Interview interview = interviewRepository.findByIdAndUserId(id, userId)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Interview not found", "NOT_FOUND"));

        if (request != null && request.duration() != null && !request.duration().isBlank()) {
            interview.setDuration(request.duration());
        }
        if (interview.getCompletedAt() == null) {
            interview.setCompletedAt(Instant.now());
        }

        Interview saved = interviewRepository.save(interview);
        return InterviewResponse.from(saved);
    }

    @GetMapping("/{id}/messages")
    public List<CondensedMessageResponse> getMessages(@PathVariable UUID id) {
        String userId = currentUserService.getCurrentUserId();
        interviewRepository.findByIdAndUserId(id, userId)
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Interview not found", "NOT_FOUND"));

        List<InterviewMessage> messages = messageRepository.findByInterviewIdOrderByCreatedAtAsc(id);
        return condenseMessages(messages);
    }

    @PostMapping("/{id}/feedback")
    public InterviewResponse generateFeedback(@PathVariable UUID id) {
        User user = currentUserService.getCurrentUser();
        Interview interview = interviewRepository.findByIdAndUserId(id, user.getId())
            .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Interview not found", "NOT_FOUND"));

        List<InterviewMessage> messages = messageRepository.findByInterviewIdOrderByCreatedAtAsc(id);
        if (messages.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Interview has no transcript messages yet", "BAD_REQUEST");
        }

        List<Map<String, Object>> formattedMessages = new ArrayList<>();
        for (InterviewMessage msg : messages) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("speaker", msg.getSpeaker() == InterviewMessage.Speaker.USER ? "interviewee" : "interviewer");
            item.put("text", msg.getContent());
            formattedMessages.add(item);
        }

        String feedback = geminiService.generateInterviewFeedback(
            formattedMessages,
            interview.getJobInfo(),
            user.getName()
        );

        if (feedback == null || feedback.isBlank()) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Failed to generate feedback");
        }

        interview.setFeedback(feedback);
        if (interview.getCompletedAt() == null) {
            interview.setCompletedAt(Instant.now());
        }
        Interview saved = interviewRepository.save(interview);
        return InterviewResponse.from(saved);
    }

    private List<CondensedMessageResponse> condenseMessages(List<InterviewMessage> messages) {
        List<CondensedMessageResponse> condensed = new ArrayList<>();
        for (InterviewMessage msg : messages) {
            boolean isUser = msg.getSpeaker() == InterviewMessage.Speaker.USER;
            if (!condensed.isEmpty() && condensed.get(condensed.size() - 1).isUser() == isUser) {
                CondensedMessageResponse prev = condensed.get(condensed.size() - 1);
                List<String> merged = new ArrayList<>(prev.content());
                merged.add(msg.getContent());
                condensed.set(condensed.size() - 1, new CondensedMessageResponse(isUser, merged));
            } else {
                condensed.add(new CondensedMessageResponse(isUser, List.of(msg.getContent())));
            }
        }
        return condensed;
    }
}
