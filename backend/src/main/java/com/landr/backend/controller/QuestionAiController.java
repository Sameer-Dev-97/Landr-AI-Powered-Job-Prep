package com.landr.backend.controller;

import com.landr.backend.dto.Dtos.GenerateFeedbackRequest;
import com.landr.backend.dto.Dtos.GenerateQuestionRequest;
import com.landr.backend.entity.JobInfo;
import com.landr.backend.entity.Question;
import com.landr.backend.entity.User;
import com.landr.backend.exception.ApiException;
import com.landr.backend.repository.JobInfoRepository;
import com.landr.backend.repository.QuestionRepository;
import com.landr.backend.service.CurrentUserService;
import com.landr.backend.service.GeminiService;
import com.landr.backend.service.PermissionService;
import jakarta.validation.Valid;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/ai/questions")
public class QuestionAiController {

    private final JobInfoRepository jobInfoRepository;
    private final QuestionRepository questionRepository;
    private final CurrentUserService currentUserService;
    private final PermissionService permissionService;
    private final GeminiService geminiService;
    private final ExecutorService executor = Executors.newCachedThreadPool();

    public QuestionAiController(
        JobInfoRepository jobInfoRepository,
        QuestionRepository questionRepository,
        CurrentUserService currentUserService,
        PermissionService permissionService,
        GeminiService geminiService
    ) {
        this.jobInfoRepository = jobInfoRepository;
        this.questionRepository = questionRepository;
        this.currentUserService = currentUserService;
        this.permissionService = permissionService;
        this.geminiService = geminiService;
    }

    @GetMapping("/can-create")
    public Map<String, Boolean> canCreate() {
        User user = currentUserService.getCurrentUser();
        return Map.of("allowed", permissionService.canCreateQuestion(user));
    }

    @PostMapping(value = "/generate-question", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter generateQuestion(@Valid @RequestBody GenerateQuestionRequest request) {
        User user = currentUserService.getCurrentUser();

        if (!permissionService.canCreateQuestion(user)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "PLAN_LIMIT", "PLAN_LIMIT");
        }

        JobInfo jobInfo = jobInfoRepository.findByIdAndUserId(request.jobInfoId(), user.getId())
            .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "You do not have permission to do this", "FORBIDDEN"));

        List<Question> previousQuestions = questionRepository.findByJobInfoIdOrderByCreatedAtAsc(jobInfo.getId());

        SseEmitter emitter = new SseEmitter(180_000L);
        executor.execute(() -> {
            try {
                String fullText = geminiService.streamQuestion(
                    jobInfo,
                    previousQuestions,
                    request.difficulty(),
                    chunk -> sendEvent(emitter, "chunk", Map.of("text", chunk))
                );

                Question question = new Question();
                question.setJobInfo(jobInfo);
                question.setText(fullText);
                question.setDifficulty(request.difficulty());
                Question saved = questionRepository.save(question);

                sendEvent(emitter, "done", Map.of(
                    "questionId", saved.getId().toString(),
                    "text", saved.getText()
                ));
                emitter.complete();
            } catch (Exception ex) {
                sendEvent(emitter, "error", Map.of("message", ex.getMessage() == null ? "Failed to generate question" : ex.getMessage()));
                emitter.complete();
            }
        });

        return emitter;
    }

    @PostMapping(value = "/generate-feedback", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter generateFeedback(@Valid @RequestBody GenerateFeedbackRequest request) {
        String userId = currentUserService.getCurrentUserId();

        Question question = questionRepository.findByIdAndUserId(request.questionId(), userId)
            .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "You do not have permission to do this", "FORBIDDEN"));

        SseEmitter emitter = new SseEmitter(180_000L);
        executor.execute(() -> {
            try {
                String fullText = geminiService.streamQuestionFeedback(
                    question.getText(),
                    request.answer(),
                    chunk -> sendEvent(emitter, "chunk", Map.of("text", chunk))
                );
                sendEvent(emitter, "done", Map.of("text", fullText));
                emitter.complete();
            } catch (Exception ex) {
                sendEvent(emitter, "error", Map.of("message", ex.getMessage() == null ? "Failed to generate feedback" : ex.getMessage()));
                emitter.complete();
            }
        });

        return emitter;
    }

    private void sendEvent(SseEmitter emitter, String name, Object data) {
        try {
            emitter.send(SseEmitter.event().name(name).data(data));
        } catch (IOException ex) {
            throw new RuntimeException("Client disconnected", ex);
        }
    }
}
