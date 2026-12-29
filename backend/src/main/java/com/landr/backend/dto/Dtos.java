package com.landr.backend.dto;

import com.landr.backend.entity.ExperienceLevel;
import com.landr.backend.entity.Interview;
import com.landr.backend.entity.JobInfo;
import com.landr.backend.entity.Plan;
import com.landr.backend.entity.QuestionDifficulty;
import com.landr.backend.entity.User;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class Dtos {

    private Dtos() {}

    // Auth
    public record RegisterRequest(
        @NotBlank(message = "Name is required")
        @Size(max = 255, message = "Name is too long")
        String name,

        @NotBlank(message = "Email is required")
        @Email(message = "Please enter a valid email address")
        String email,

        @NotBlank(message = "Password is required")
        @Size(min = 6, max = 128, message = "Password must be at least 6 characters")
        String password
    ) {}

    public record LoginRequest(
        @NotBlank(message = "Email is required")
        @Email(message = "Please enter a valid email address")
        String email,

        @NotBlank(message = "Password is required")
        String password
    ) {}

    public record UpdateProfileRequest(
        @NotBlank(message = "Name is required")
        @Size(max = 255, message = "Name is too long")
        String name,

        String imageUrl
    ) {}

    public record UpdatePlanRequest(
        @NotNull(message = "Plan is required")
        Plan plan
    ) {}

    public record UserResponse(
        String id,
        String name,
        String email,
        String imageUrl,
        Plan plan,
        Instant createdAt,
        Instant updatedAt
    ) {
        public static UserResponse from(User user) {
            return new UserResponse(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getImageUrl(),
                user.getPlan(),
                user.getCreatedAt(),
                user.getUpdatedAt()
            );
        }
    }

    public record PermissionsResponse(
        boolean canCreateInterview,
        boolean canCreateQuestion,
        boolean canRunResumeAnalysis,
        long interviewCount,
        long questionCount,
        int freeInterviewLimit,
        int freeQuestionLimit
    ) {}

    public record AuthResponse(String token, UserResponse user) {}

    public record MeResponse(UserResponse user, PermissionsResponse permissions) {}

    // Job Info
    public record JobInfoRequest(
        @NotBlank(message = "Name is required")
        @Size(max = 255, message = "Name is too long")
        String name,

        @Size(max = 255, message = "Job title is too long")
        String title,

        @NotNull(message = "Experience level is required")
        ExperienceLevel experienceLevel,

        @NotBlank(message = "Description is required")
        String description
    ) {}

    public record JobInfoResponse(
        UUID id,
        String title,
        String name,
        ExperienceLevel experienceLevel,
        String description,
        String userId,
        Instant createdAt,
        Instant updatedAt
    ) {
        public static JobInfoResponse from(JobInfo jobInfo) {
            return new JobInfoResponse(
                jobInfo.getId(),
                jobInfo.getTitle(),
                jobInfo.getName(),
                jobInfo.getExperienceLevel(),
                jobInfo.getDescription(),
                jobInfo.getUser().getId(),
                jobInfo.getCreatedAt(),
                jobInfo.getUpdatedAt()
            );
        }
    }

    // Interviews
    public record CreateInterviewRequest(
        @NotNull(message = "jobInfoId is required")
        UUID jobInfoId
    ) {}

    public record UpdateInterviewRequest(
        String duration,
        Boolean completed
    ) {}

    public record InterviewTurnRequest(
        @NotBlank(message = "message is required")
        String message
    ) {}

    public record EndInterviewRequest(
        String duration
    ) {}

    public record InterviewResponse(
        UUID id,
        UUID jobInfoId,
        String duration,
        Instant completedAt,
        String feedback,
        Instant createdAt,
        Instant updatedAt
    ) {
        public static InterviewResponse from(Interview interview) {
            return new InterviewResponse(
                interview.getId(),
                interview.getJobInfo().getId(),
                interview.getDuration(),
                interview.getCompletedAt(),
                interview.getFeedback(),
                interview.getCreatedAt(),
                interview.getUpdatedAt()
            );
        }
    }

    public record CondensedMessageResponse(boolean isUser, List<String> content) {}

    public record InterviewTurnResponse(
        String reply,
        List<CondensedMessageResponse> messages
    ) {}

    // AI Questions
    public record GenerateQuestionRequest(
        @NotNull(message = "jobInfoId is required")
        UUID jobInfoId,

        @NotNull(message = "difficulty is required")
        QuestionDifficulty difficulty
    ) {}

    public record GenerateFeedbackRequest(
        @NotNull(message = "questionId is required")
        UUID questionId,

        @NotBlank(message = "answer is required")
        String answer
    ) {}
}
