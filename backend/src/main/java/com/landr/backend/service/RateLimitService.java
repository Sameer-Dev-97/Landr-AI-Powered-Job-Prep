package com.landr.backend.service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * In-memory rate limiter replacing Arcjet middleware rules:
 * - Global sliding window per IP (default: 100 requests per minute)
 * - Per-user interview creation token bucket (default: capacity 12, refill 4 per day)
 */
@Service
public class RateLimitService {

    private static final long GLOBAL_WINDOW_MS = Duration.ofMinutes(1).toMillis();
    private static final long DAY_MS = Duration.ofDays(1).toMillis();

    private final int globalMaxPerMinute;
    private final double interviewCapacity;
    private final double interviewRefillPerMs;

    private final ConcurrentHashMap<String, Deque<Long>> globalWindows = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, TokenBucket> interviewBuckets = new ConcurrentHashMap<>();

    public RateLimitService(
        @Value("${app.rate-limit.global-requests-per-minute:100}") int globalMaxPerMinute,
        @Value("${app.rate-limit.interview-bucket-capacity:12}") int interviewCapacity,
        @Value("${app.rate-limit.interview-refill-per-day:4}") int interviewRefillPerDay
    ) {
        this.globalMaxPerMinute = globalMaxPerMinute;
        this.interviewCapacity = interviewCapacity;
        this.interviewRefillPerMs = (double) interviewRefillPerDay / DAY_MS;
    }

    public boolean allowGlobal(String clientKey) {
        long now = Instant.now().toEpochMilli();
        Deque<Long> timestamps = globalWindows.computeIfAbsent(clientKey, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            long cutoff = now - GLOBAL_WINDOW_MS;
            while (!timestamps.isEmpty() && timestamps.peekFirst() < cutoff) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= globalMaxPerMinute) {
                return false;
            }
            timestamps.addLast(now);
            return true;
        }
    }

    public boolean allowInterviewCreate(String userId) {
        long now = Instant.now().toEpochMilli();
        TokenBucket bucket = interviewBuckets.computeIfAbsent(
            userId,
            k -> new TokenBucket(interviewCapacity, now)
        );
        synchronized (bucket) {
            long elapsed = Math.max(0L, now - bucket.lastRefillMs);
            if (elapsed > 0) {
                bucket.tokens = Math.min(interviewCapacity, bucket.tokens + elapsed * interviewRefillPerMs);
                bucket.lastRefillMs = now;
            }
            if (bucket.tokens < 1.0) {
                return false;
            }
            bucket.tokens -= 1.0;
            return true;
        }
    }

    private static final class TokenBucket {
        double tokens;
        long lastRefillMs;

        TokenBucket(double tokens, long lastRefillMs) {
            this.tokens = tokens;
            this.lastRefillMs = lastRefillMs;
        }
    }
}
