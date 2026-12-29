package com.landr.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.landr.backend.entity.InterviewMessage;
import com.landr.backend.entity.JobInfo;
import com.landr.backend.entity.Question;
import com.landr.backend.entity.QuestionDifficulty;
import com.landr.backend.exception.ApiException;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class GeminiService {

    private final String apiKey;
    private final String model;
    private final String baseUrl;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public GeminiService(
        @Value("${app.gemini.api-key:}") String apiKey,
        @Value("${app.gemini.model:gemini-3.5-flash-lite}") String model,
        @Value("${app.gemini.base-url:https://generativelanguage.googleapis.com/v1beta}") String baseUrl,
        ObjectMapper objectMapper
    ) {
        this.apiKey = apiKey;
        this.model = model;
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(20))
            .build();
    }

    private void ensureConfigured() {
        if (apiKey == null || apiKey.isBlank()) {
            throw new ApiException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Gemini API key is not configured on the server (GEMINI_API_KEY)",
                "GEMINI_NOT_CONFIGURED"
            );
        }
    }

    public String streamQuestion(
        JobInfo jobInfo,
        List<Question> previousQuestions,
        QuestionDifficulty difficulty,
        Consumer<String> onChunk
    ) {
        ensureConfigured();

        String titleLine = jobInfo.getTitle() != null && !jobInfo.getTitle().isBlank()
            ? "\n- Job Title: `" + jobInfo.getTitle() + "`"
            : "";

        String systemPrompt = """
            You are an AI assistant that creates technical interview questions tailored to a specific job role. Your task is to generate one **realistic and relevant** technical question that matches the skill requirements of the job and aligns with the difficulty level provided by the user.

            Job Information:
            - Job Description: `%s`
            - Experience Level: `%s`%s

            Guidelines:
            - The question must reflect the skills and technologies mentioned in the job description.
            - Make sure the question is appropriately scoped for the specified experience level.
            - A difficulty level of "easy", "medium", or "hard" is provided by the user and should be used to tailor the question.
            - Prefer practical, real-world challenges over trivia.
            - Return only the question, clearly formatted (e.g., with code snippets or bullet points if needed). Do not include the answer.
            - Return only one question at a time.
            - It is ok to ask a question about just a single part of the job description, such as a specific technology or skill (e.g., if the job description is for a Next.js, Drizzle, and TypeScript developer, you can ask a TypeScript only question).
            - The question should be formatted as markdown.
            - Stop generating output as soon you have provided the full question.
            """.formatted(
            jobInfo.getDescription(),
            jobInfo.getExperienceLevel().getValue(),
            titleLine
        );

        List<Map<String, Object>> contents = new ArrayList<>();
        for (Question q : previousQuestions) {
            contents.add(content("user", q.getDifficulty().getValue()));
            contents.add(content("model", q.getText()));
        }
        contents.add(content("user", difficulty.getValue()));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("systemInstruction", systemInstruction(systemPrompt));
        body.put("contents", contents);

        return streamGenerateContent(body, onChunk);
    }

    public String streamQuestionFeedback(
        String questionText,
        String answer,
        Consumer<String> onChunk
    ) {
        ensureConfigured();

        String systemPrompt = """
            You are an expert technical interviewer. Your job is to evaluate the candidate's answer to a technical interview question.

            The original question was:
            ```
            %s
            ```

            Instructions:
            - Review the candidate's answer (provided in the user prompt).
            - Assign a rating from **1 to 10**, where:
              - 10 = Perfect, complete, and well-articulated
              - 7-9 = Mostly correct, with minor issues or room for optimization
              - 4-6 = Partially correct or incomplete
              - 1-3 = Largely incorrect or missing the point
            - Provide **concise, constructive feedback** on what was done well and what could be improved.
            - Be honest but professional.
            - Include a full correct answer in the output. Do not use this answer as part of the grading. Only look at the candidate's response when assigning a rating.
            - Try to generate a concise answer where possible, but do not sacrifice quality for brevity.
            - Refer to the candidate as "you" in your feedback. This feedback should be written as if you were speaking directly to the interviewee.
            - Stop generating output as soon you have provided the rating, feedback, and full correct answer.

            Output Format (strictly follow this structure):
            ```
            ## Feedback (Rating: <Your rating from 1 to 10>/10)
            <Your written feedback as markdown>
            ---
            ## Correct Answer
            <The full correct answer as markdown>
            ```
            """.formatted(questionText);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("systemInstruction", systemInstruction(systemPrompt));
        body.put("contents", List.of(content("user", answer)));

        return streamGenerateContent(body, onChunk);
    }

    public String generateInterviewReply(
        JobInfo jobInfo,
        String userName,
        List<InterviewMessage> history
    ) {
        ensureConfigured();

        String titleLine = jobInfo.getTitle() != null && !jobInfo.getTitle().isBlank()
            ? jobInfo.getTitle()
            : "Not Specified";

        String systemPrompt = """
            You are a realistic, friendly, and experienced hiring interviewer conducting a live spoken mock job interview.
            Your responses will be read aloud using text-to-speech, so keep them conversational, natural, and concise (2 to 4 sentences max). Do not use markdown formatting, bullet lists, code blocks, or emojis.

            Interview Context:
            - Candidate's name: %s
            - Job Title: %s
            - Experience Level: %s
            - Job Description: %s

            Guidelines:
            - If the conversation is just starting, warmly greet the candidate by name, briefly state the role you're interviewing for, and ask your first interview question.
            - For subsequent turns, briefly acknowledge the candidate's previous answer and either ask a thoughtful follow-up question or move smoothly to the next relevant behavioral or technical topic aligned with the job description and experience level.
            - Ask only ONE question per turn.
            """.formatted(
            userName,
            titleLine,
            jobInfo.getExperienceLevel().getValue(),
            jobInfo.getDescription()
        );

        List<Map<String, Object>> contents = new ArrayList<>();
        if (history.isEmpty()) {
            contents.add(content("user", "Please begin the interview and ask your opening question."));
        } else {
            for (InterviewMessage msg : history) {
                String role = msg.getSpeaker() == InterviewMessage.Speaker.USER ? "user" : "model";
                contents.add(content(role, msg.getContent()));
            }
            if (history.get(history.size() - 1).getSpeaker() == InterviewMessage.Speaker.AGENT) {
                contents.add(content("user", "Please continue the interview."));
            }
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("systemInstruction", systemInstruction(systemPrompt));
        body.put("contents", contents);

        return generateContentText(body).trim();
    }

    public String generateInterviewFeedback(
        List<Map<String, Object>> formattedMessages,
        JobInfo jobInfo,
        String userName
    ) {
        ensureConfigured();

        try {
            String transcriptJson = objectMapper.writeValueAsString(formattedMessages);
            String systemPrompt = """
                You are an expert interview coach and evaluator. Your role is to analyze a mock job interview transcript and provide clear, detailed, and structured feedback on the interviewee's performance based on the job requirements. Your output should be in markdown format.

                ---

                Additional Context:

                Interviewee's name: %s
                Job title: %s
                Job description: %s
                Job Experience level: %s

                ---

                Transcript JSON Format:

                speaker: "interviewee" or "interviewer"
                text: "The spoken or written text of the message"

                ---

                Your Task:

                Review the full transcript and evaluate the interviewee's performance in relation to the role. Provide detailed, structured feedback organized into the following primary categories (do not repeat the subcategories in your response and instead just use them as reference for what to look for and include in your response):

                ---

                Feedback Categories:

                1. **Communication Clarity**
                   - Was the interviewee articulate and easy to understand?
                   - Did they use structured and appropriate language for this job and experience level?

                2. **Confidence and Tone**
                   - Based on their word choice, phrasing, and decisiveness, how confident did the interviewee appear?
                   - Highlight any hesitant or vague moments that may have affected the impression they gave.

                3. **Response Quality**
                   - Did the interviewee respond with relevant, well-reasoned answers aligned with the job requirements?
                   - Were answers appropriately scoped for their experience level (e.g., detail depth, use of examples)?

                4. **Structure and Conciseness**
                   - Were answers well-organized (e.g., STAR method for behavioral, clear reasoning for technical)?
                   - Did answers stay focused without rambling or being overly brief?

                5. **Engagement and Interaction**
                   - Did the interviewee show curiosity or ask thoughtful questions?
                   - Did they engage with the conversation in a way that reflects interest in the role and company?

                6. **Role Fit & Alignment**
                   - Based on the job description and the candidate's answers, how well does the interviewee match the expectations for this role and level?
                   - Identify any gaps in technical or soft skills.

                7. **Overall Strengths & Areas for Improvement**
                   - Summarize top strengths.
                   - Identify the most important areas for improvement.
                   - Provide a brief overall performance assessment.

                ---

                Additional Notes:

                - Reference specific moments and quotes from the transcript.
                - Tailor your analysis and feedback to the specific job description and experience level provided.
                - Be clear, constructive, and actionable. The goal is to help the interviewee grow.
                - Do not include an h1 title or information about the job description in your response, just include the feedback.
                - Refer to the interviewee as "you" in your feedback. This feedback should be written as if you were speaking directly to the interviewee.
                - Include a number rating (out of 10) in the heading for each category (e.g., "Communication Clarity: 8/10") as well as an overall rating at the very start of the response.
                - Stop generating output as soon you have provided the full feedback.
                """.formatted(
                userName,
                jobInfo.getTitle() == null ? "Not Specified" : jobInfo.getTitle(),
                jobInfo.getDescription(),
                jobInfo.getExperienceLevel().getValue()
            );

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("systemInstruction", systemInstruction(systemPrompt));
            body.put("contents", List.of(content("user", transcriptJson)));

            return generateContentText(body);
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Failed to generate interview feedback: " + ex.getMessage());
        }
    }

    public JsonNode analyzeResume(byte[] fileBytes, String mimeType, JobInfo jobInfo) {
        ensureConfigured();

        String titleLine = jobInfo.getTitle() != null && !jobInfo.getTitle().isBlank()
            ? "\nJob Title: " + jobInfo.getTitle()
            : "";

        String systemPrompt = """
            You are an expert resume reviewer and hiring advisor.

            You will receive a candidate's resume as a file in the user prompt. This resume is being used to apply for a job with the following information:

            Job Description:
            ```
            %s
            ```
            Experience Level: %s%s

            Your task is to evaluate the resume against the job requirements and provide structured feedback using the following categories:

            1. **ats** - Analysis of how well the resume matches ATS (Applicant Tracking System) requirements.
            2. **jobMatch** - Analysis of how well the resume aligns with the job description and experience level.
            3. **writingAndFormatting** - Analysis of the writing quality, tone, grammar, clarity, and formatting.
            4. **keywordCoverage** - Analysis of how well the resume includes keywords or terminology from the job description.
            5. **other** - Any other relevant feedback not captured above.

            For each category, return:
            - `score` (0-10): A number rating the resume in that category.
            - `summary`: A short, high-level summary of your evaluation.
            - `feedback`: An array of structured feedback items:
              - `type`: One of `"strength"`, `"minor-improvement"`, or `"major-improvement"`
              - `name`: A label for the feedback item.
              - `message`: A specific and helpful explanation or recommendation.

            Also return an `overallScore` for the resume from 0-10 based on your analysis.

            Only return the structured JSON response as defined by the schema. Do not include explanations, markdown, or extra commentary outside the defined format.

            Other Guidelines:
            - Tailor your analysis and feedback to the specific job description and experience level provided.
            - Be clear, constructive, and actionable.
            - Refer to the candidate as "you" in your feedback.
            """.formatted(
            jobInfo.getDescription(),
            jobInfo.getExperienceLevel().getValue(),
            titleLine
        );

        String base64Data = Base64.getEncoder().encodeToString(fileBytes);
        Map<String, Object> inlineDataPart = Map.of(
            "inlineData", Map.of(
                "mimeType", mimeType,
                "data", base64Data
            )
        );

        Map<String, Object> generationConfig = new LinkedHashMap<>();
        generationConfig.put("responseMimeType", "application/json");
        generationConfig.put("responseSchema", buildResumeSchema());

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("systemInstruction", systemInstruction(systemPrompt));
        body.put("contents", List.of(Map.of("role", "user", "parts", List.of(inlineDataPart))));
        body.put("generationConfig", generationConfig);

        String jsonText = generateContentText(body);
        try {
            return objectMapper.readTree(jsonText);
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Failed to parse resume analysis response from Gemini");
        }
    }

    private String generateContentText(Map<String, Object> body) {
        try {
            String url = String.format("%s/models/%s:generateContent?key=%s", baseUrl, model, apiKey);
            String payload = objectMapper.writeValueAsString(body);

            HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofMinutes(3))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(payload, StandardCharsets.UTF_8))
                .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new ApiException(
                    HttpStatus.BAD_GATEWAY,
                    "Gemini API request failed (status " + response.statusCode() + ")"
                );
            }

            JsonNode root = objectMapper.readTree(response.body());
            return extractTextFromCandidate(root);
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Gemini API call failed: " + ex.getMessage());
        }
    }

    private String streamGenerateContent(Map<String, Object> body, Consumer<String> onChunk) {
        StringBuilder fullText = new StringBuilder();
        try {
            String url = String.format("%s/models/%s:streamGenerateContent?alt=sse&key=%s", baseUrl, model, apiKey);
            String payload = objectMapper.writeValueAsString(body);

            HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofMinutes(3))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(payload, StandardCharsets.UTF_8))
                .build();

            HttpResponse<InputStream> response = httpClient.send(request, HttpResponse.BodyHandlers.ofInputStream());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new ApiException(
                    HttpStatus.BAD_GATEWAY,
                    "Gemini streaming request failed (status " + response.statusCode() + ")"
                );
            }

            try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(response.body(), StandardCharsets.UTF_8)
            )) {
                String line;
                while ((line = reader.readLine()) != null) {
                    if (!line.startsWith("data:")) {
                        continue;
                    }
                    String jsonLine = line.substring(5).trim();
                    if (jsonLine.isEmpty() || "[DONE]".equals(jsonLine)) {
                        continue;
                    }
                    JsonNode root = objectMapper.readTree(jsonLine);
                    String chunk = extractTextFromCandidate(root);
                    if (!chunk.isEmpty()) {
                        fullText.append(chunk);
                        onChunk.accept(chunk);
                    }
                }
            }
            return fullText.toString();
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Gemini streaming failed: " + ex.getMessage());
        }
    }

    private String extractTextFromCandidate(JsonNode root) {
        JsonNode parts = root.path("candidates").path(0).path("content").path("parts");
        if (!parts.isArray()) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        for (JsonNode part : parts) {
            JsonNode textNode = part.get("text");
            if (textNode != null && !textNode.isNull()) {
                sb.append(textNode.asText());
            }
        }
        return sb.toString();
    }

    private Map<String, Object> systemInstruction(String text) {
        return Map.of("parts", List.of(Map.of("text", text)));
    }

    private Map<String, Object> content(String role, String text) {
        return Map.of("role", role, "parts", List.of(Map.of("text", text)));
    }

    private Map<String, Object> buildResumeSchema() {
        Map<String, Object> feedbackItem = Map.of(
            "type", "OBJECT",
            "required", List.of("type", "name", "message"),
            "properties", Map.of(
                "type", Map.of(
                    "type", "STRING",
                    "enum", List.of("strength", "minor-improvement", "major-improvement")
                ),
                "name", Map.of("type", "STRING"),
                "message", Map.of("type", "STRING")
            )
        );

        Map<String, Object> categorySchema = Map.of(
            "type", "OBJECT",
            "required", List.of("score", "summary", "feedback"),
            "properties", Map.of(
                "score", Map.of("type", "NUMBER"),
                "summary", Map.of("type", "STRING"),
                "feedback", Map.of("type", "ARRAY", "items", feedbackItem)
            )
        );

        Map<String, Object> properties = new LinkedHashMap<>();
        properties.put("overallScore", Map.of("type", "NUMBER"));
        properties.put("ats", categorySchema);
        properties.put("jobMatch", categorySchema);
        properties.put("writingAndFormatting", categorySchema);
        properties.put("keywordCoverage", categorySchema);
        properties.put("other", categorySchema);

        return Map.of(
            "type", "OBJECT",
            "required", List.of("overallScore", "ats", "jobMatch", "writingAndFormatting", "keywordCoverage", "other"),
            "properties", properties
        );
    }
}
