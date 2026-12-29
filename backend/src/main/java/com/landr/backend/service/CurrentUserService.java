package com.landr.backend.service;

import com.landr.backend.entity.User;
import com.landr.backend.exception.ApiException;
import com.landr.backend.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

@Service
public class CurrentUserService {

    private final UserRepository userRepository;

    public CurrentUserService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public String getCurrentUserId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getPrincipal() == null || !(auth.getPrincipal() instanceof String userId)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "You are not logged in", "UNAUTHORIZED");
        }
        return userId;
    }

    public User getCurrentUser() {
        String userId = getCurrentUserId();
        return userRepository.findById(userId)
            .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "User not found", "UNAUTHORIZED"));
    }
}
