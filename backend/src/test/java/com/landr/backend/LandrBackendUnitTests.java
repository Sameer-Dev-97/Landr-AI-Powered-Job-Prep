package com.landr.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.landr.backend.entity.Plan;
import com.landr.backend.entity.User;
import com.landr.backend.repository.InterviewRepository;
import com.landr.backend.repository.QuestionRepository;
import com.landr.backend.security.JwtService;
import com.landr.backend.service.PermissionService;
import com.landr.backend.service.RateLimitService;
import org.junit.jupiter.api.Test;

class LandrBackendUnitTests {

    @Test
    void jwtServiceGeneratesAndValidatesToken() {
        JwtService jwtService = new JwtService(
            "test-secret-key-that-is-definitely-longer-than-32-bytes",
            60_000L
        );
        User user = new User();
        user.setId("user-123");
        user.setEmail("dev@example.com");
        user.setName("Dev User");

        String token = jwtService.generateToken(user);
        assertTrue(jwtService.isValid(token));
        assertEquals("user-123", jwtService.extractUserId(token));
        assertFalse(jwtService.isValid("invalid.token.here"));
    }

    @Test
    void rateLimitServiceEnforcesGlobalAndInterviewLimits() {
        RateLimitService rateLimitService = new RateLimitService(2, 2, 1);

        assertTrue(rateLimitService.allowGlobal("127.0.0.1"));
        assertTrue(rateLimitService.allowGlobal("127.0.0.1"));
        assertFalse(rateLimitService.allowGlobal("127.0.0.1"));
        assertTrue(rateLimitService.allowGlobal("10.0.0.1"));

        assertTrue(rateLimitService.allowInterviewCreate("user-1"));
        assertTrue(rateLimitService.allowInterviewCreate("user-1"));
        assertFalse(rateLimitService.allowInterviewCreate("user-1"));
    }

    @Test
    void permissionServiceEnforcesFreeAndProLimits() {
        InterviewRepository interviewRepo = mock(InterviewRepository.class);
        QuestionRepository questionRepo = mock(QuestionRepository.class);
        PermissionService permissions = new PermissionService(interviewRepo, questionRepo);

        User freeUser = new User();
        freeUser.setId("free-1");
        freeUser.setPlan(Plan.FREE);

        when(interviewRepo.countCompletedByUserId("free-1")).thenReturn(0L);
        when(questionRepo.countByUserId("free-1")).thenReturn(5L);

        assertTrue(permissions.canCreateInterview(freeUser));
        assertFalse(permissions.canCreateQuestion(freeUser));
        assertFalse(permissions.canRunResumeAnalysis(freeUser));

        when(interviewRepo.countCompletedByUserId("free-1")).thenReturn(1L);
        assertFalse(permissions.canCreateInterview(freeUser));

        User proUser = new User();
        proUser.setId("pro-1");
        proUser.setPlan(Plan.PRO);

        assertTrue(permissions.canCreateInterview(proUser));
        assertTrue(permissions.canCreateQuestion(proUser));
        assertTrue(permissions.canRunResumeAnalysis(proUser));
    }
}
