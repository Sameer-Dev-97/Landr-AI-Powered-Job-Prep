package com.landr.backend.service;

import com.landr.backend.entity.Plan;
import com.landr.backend.entity.User;
import com.landr.backend.repository.InterviewRepository;
import com.landr.backend.repository.QuestionRepository;
import org.springframework.stereotype.Service;

/**
 * Plan-based permission checks preserving original Clerk Billing limits:
 * - FREE: 1 completed interview, 5 questions, no resume analysis
 * - PRO: unlimited interviews, unlimited questions, unlimited resume analysis
 */
@Service
public class PermissionService {

    public static final int FREE_INTERVIEW_LIMIT = 1;
    public static final int FREE_QUESTION_LIMIT = 5;

    private final InterviewRepository interviewRepository;
    private final QuestionRepository questionRepository;

    public PermissionService(
        InterviewRepository interviewRepository,
        QuestionRepository questionRepository
    ) {
        this.interviewRepository = interviewRepository;
        this.questionRepository = questionRepository;
    }

    public boolean canCreateInterview(User user) {
        if (user.getPlan() == Plan.PRO) {
            return true;
        }
        return interviewRepository.countCompletedByUserId(user.getId()) < FREE_INTERVIEW_LIMIT;
    }

    public boolean canCreateQuestion(User user) {
        if (user.getPlan() == Plan.PRO) {
            return true;
        }
        return questionRepository.countByUserId(user.getId()) < FREE_QUESTION_LIMIT;
    }

    public boolean canRunResumeAnalysis(User user) {
        return user.getPlan() == Plan.PRO;
    }

    public long getInterviewCount(String userId) {
        return interviewRepository.countCompletedByUserId(userId);
    }

    public long getQuestionCount(String userId) {
        return questionRepository.countByUserId(userId);
    }
}
