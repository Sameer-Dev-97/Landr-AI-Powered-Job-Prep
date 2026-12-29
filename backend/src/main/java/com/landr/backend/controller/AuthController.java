package com.landr.backend.controller;

import com.landr.backend.dto.Dtos.AuthResponse;
import com.landr.backend.dto.Dtos.LoginRequest;
import com.landr.backend.dto.Dtos.MeResponse;
import com.landr.backend.dto.Dtos.PermissionsResponse;
import com.landr.backend.dto.Dtos.RegisterRequest;
import com.landr.backend.dto.Dtos.UpdatePlanRequest;
import com.landr.backend.dto.Dtos.UpdateProfileRequest;
import com.landr.backend.dto.Dtos.UserResponse;
import com.landr.backend.entity.Plan;
import com.landr.backend.entity.User;
import com.landr.backend.exception.ApiException;
import com.landr.backend.repository.UserRepository;
import com.landr.backend.security.JwtService;
import com.landr.backend.service.CurrentUserService;
import com.landr.backend.service.PermissionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final CurrentUserService currentUserService;
    private final PermissionService permissionService;

    public AuthController(
        UserRepository userRepository,
        PasswordEncoder passwordEncoder,
        JwtService jwtService,
        CurrentUserService currentUserService,
        PermissionService permissionService
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.currentUserService = currentUserService;
        this.permissionService = permissionService;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ApiException(HttpStatus.CONFLICT, "An account with this email already exists", "EMAIL_EXISTS");
        }

        User user = new User();
        user.setName(request.name().trim());
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setImageUrl("");
        user.setPlan(Plan.FREE);

        User saved = userRepository.save(user);
        String token = jwtService.generateToken(saved);
        return ResponseEntity.status(HttpStatus.CREATED).body(new AuthResponse(token, UserResponse.from(saved)));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
            .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password", "INVALID_CREDENTIALS"));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password", "INVALID_CREDENTIALS");
        }

        String token = jwtService.generateToken(user);
        return ResponseEntity.ok(new AuthResponse(token, UserResponse.from(user)));
    }

    @GetMapping("/me")
    public MeResponse me() {
        User user = currentUserService.getCurrentUser();
        return toMeResponse(user);
    }

    @PatchMapping("/me")
    public MeResponse updateProfile(@Valid @RequestBody UpdateProfileRequest request) {
        User user = currentUserService.getCurrentUser();
        user.setName(request.name().trim());
        if (request.imageUrl() != null) {
            user.setImageUrl(request.imageUrl().trim());
        }
        User saved = userRepository.save(user);
        return toMeResponse(saved);
    }

    /**
     * Switches user plan tier (FREE / PRO).
     * For production billing, gate PRO upgrades behind verified payment provider webhooks (e.g., Stripe).
     */
    @PostMapping("/plan")
    public MeResponse updatePlan(@Valid @RequestBody UpdatePlanRequest request) {
        User user = currentUserService.getCurrentUser();
        user.setPlan(request.plan());
        User saved = userRepository.save(user);
        return toMeResponse(saved);
    }

    private MeResponse toMeResponse(User user) {
        PermissionsResponse permissions = new PermissionsResponse(
            permissionService.canCreateInterview(user),
            permissionService.canCreateQuestion(user),
            permissionService.canRunResumeAnalysis(user),
            permissionService.getInterviewCount(user.getId()),
            permissionService.getQuestionCount(user.getId()),
            PermissionService.FREE_INTERVIEW_LIMIT,
            PermissionService.FREE_QUESTION_LIMIT
        );
        return new MeResponse(UserResponse.from(user), permissions);
    }
}
