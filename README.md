# Landr — AI-Powered Job Prep

Migrated from Next.js + Drizzle + Clerk to a decoupled architecture:

- **`frontend/`**: React 19 + Vite + TypeScript + Tailwind CSS v4 + React Router + Radix UI (shadcn/ui) + Web Speech API
- **`backend/`**: Java 21 + Spring Boot 3.2 + Spring Security (JWT) + Spring Data JPA + Neon PostgreSQL
- **Database**: Neon Serverless PostgreSQL (`sslmode=require`)

## Project Structure

```
.
├── backend/                  # Java Spring Boot REST & SSE API
│   ├── pom.xml
│   ├── .env.example
│   └── src/
│       ├── main/java/com/landr/backend/
│       │   ├── controller/   # Auth, JobInfo, Interview, AI Questions, AI Resume, Health
│       │   ├── dto/          # Request/Response Java records
│       │   ├── entity/       # User, JobInfo, Interview, Question + enum converters
│       │   ├── exception/    # ApiException & GlobalExceptionHandler
│       │   ├── repository/   # Spring Data JPA repositories
│       │   ├── security/     # JWT service/filter, RateLimit filter, SecurityConfig
│       │   └── service/      # Gemini AI, Permissions, RateLimit, CurrentUser
│       ├── main/resources/
│       │   ├── application.yml
│       │   └── schema.sql    # Idempotent Neon PostgreSQL schema
│       └── test/java/com/landr/backend/
│           └── LandrBackendUnitTests.java
└── frontend/                 # React + Vite SPA
    ├── package.json
    ├── vite.config.ts        # Proxies /api -> http://localhost:8080 in dev
    ├── .env.example
    └── src/
        ├── components/       # UI primitives, AppLayout, JobInfoForm, PricingCards, etc.
        ├── contexts/         # AuthContext (JWT auth + permissions)
        ├── lib/              # REST/SSE API client, Zod schemas, formatters
        └── pages/            # Landing, SignIn, Dashboard, JobInfo, Interviews, Questions, Resume, Upgrade
```

## Key Features & Parity

- **Authentication & Plans**: Custom email/password registration & login with BCrypt password hashing and HS256 JWT tokens (no Clerk dependency). Plan tiers (`FREE` / `PRO`) stored in PostgreSQL with original limits:
  - `FREE`: 1 completed interview, 5 technical questions, no resume analysis
  - `PRO`: Unlimited interviews, questions, and resume analysis
- **Job Descriptions**: Full CRUD (`/api/job-infos`) scoped to the authenticated user.
- **Technical Questions**: Real-time SSE streaming from Google Gemini (`gemini-2.5-flash`) with difficulty selection (`easy`, `medium`, `hard`), persistent history, and AI answer grading/feedback.
- **Voice Mock Interviews**: Live voice interviews using the browser's free Web Speech API (`SpeechRecognition` + `speechSynthesis`) paired with Gemini AI (`gemini-2.5-flash`) acting as the interviewer. Transcripts are stored directly in Neon PostgreSQL (`interview_messages`), with a built-in text input fallback for browsers without speech recognition support.
- **Resume Analysis**: Multipart upload (PDF, DOC, DOCX, TXT up to 10MB) analyzed by Gemini AI returning structured JSON scores across ATS, Job Match, Writing & Formatting, Keyword Coverage, and Additional Insights.
- **Rate Limiting**: In-memory replacement for Arcjet middleware (100 req/min sliding window per IP + 12 capacity / 4 per day token bucket per user for interview creation).

## Setup & Running Locally

### 1. Configure Neon PostgreSQL

1. Create a database in [Neon](https://neon.tech/).
2. Copy your connection details (host, database name, username, password).
3. Build your JDBC URL:
   ```
   jdbc:postgresql://<your-neon-host>.neon.tech/<your-db-name>?sslmode=require
   ```
4. The backend runs `backend/src/main/resources/schema.sql` automatically on startup (`SQL_INIT_MODE=always`) to create the tables idempotently, and Hibernate validates the schema (`JPA_DDL_AUTO=validate`).

### 2. Run the Spring Boot Backend

Copy `backend/.env.example` or export the environment variables:

```powershell
$env:SPRING_DATASOURCE_URL="jdbc:postgresql://<your-neon-host>.neon.tech/<db>?sslmode=require"
$env:SPRING_DATASOURCE_USERNAME="<your-neon-user>"
$env:SPRING_DATASOURCE_PASSWORD="<your-neon-password>"
$env:JWT_SECRET="<random-secret-at-least-32-chars>"
$env:GEMINI_API_KEY="<your-gemini-api-key>"

cd backend
mvn spring-boot:run
```

Backend starts on `http://localhost:8080`. Health check: `GET http://localhost:8080/api/health`.

### 3. Run the React Frontend

```powershell
cd frontend
npm install
npm run dev
```

Frontend starts on `http://localhost:5173` and automatically proxies `/api` requests to `http://localhost:8080`.

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/health` | Public | Health check |
| `POST` | `/api/auth/register` | Public | Register a new user (`FREE` plan) |
| `POST` | `/api/auth/login` | Public | Authenticate and receive JWT |
| `GET` | `/api/auth/me` | JWT | Current user profile + permissions |
| `PATCH` | `/api/auth/me` | JWT | Update profile name/avatar |
| `POST` | `/api/auth/plan` | JWT | Switch plan (`FREE`/`PRO`) |
| `GET` | `/api/job-infos` | JWT | List user's job descriptions |
| `POST` | `/api/job-infos` | JWT | Create job description |
| `GET` | `/api/job-infos/{id}` | JWT | Get job description |
| `PUT` | `/api/job-infos/{id}` | JWT | Update job description |
| `DELETE` | `/api/job-infos/{id}` | JWT | Delete job description |
| `GET` | `/api/interviews?jobInfoId=...` | JWT | List completed interviews |
| `GET` | `/api/interviews/can-create` | JWT | Check interview plan limit |
| `POST` | `/api/interviews` | JWT | Start a new interview (creates opening Gemini question) |
| `GET` | `/api/interviews/{id}` | JWT | Get interview details |
| `PATCH` | `/api/interviews/{id}` | JWT | Update `duration` / `completed` |
| `POST` | `/api/interviews/{id}/turn` | JWT | Submit candidate answer & get next Gemini interviewer reply |
| `POST` | `/api/interviews/{id}/end` | JWT | Mark interview completed with final duration |
| `GET` | `/api/interviews/{id}/messages` | JWT | Fetch condensed interview transcript from PostgreSQL |
| `POST` | `/api/interviews/{id}/feedback` | JWT | Generate & save AI interview feedback |
| `GET` | `/api/ai/questions/can-create` | JWT | Check question plan limit |
| `POST` | `/api/ai/questions/generate-question` | JWT | SSE stream new technical question |
| `POST` | `/api/ai/questions/generate-feedback` | JWT | SSE stream graded answer feedback |
| `GET` | `/api/ai/resumes/can-analyze` | JWT | Check resume analysis plan limit |
| `POST` | `/api/ai/resumes/analyze` | JWT | Multipart upload resume analysis JSON |

## Production Notes

- **Payments**: `POST /api/auth/plan` currently lets authenticated users switch plans directly for local/demo parity. In production, gate `PRO` upgrades behind verified payment provider webhooks (e.g., Stripe Checkout + webhook signature verification).
- **Rate Limiting**: `RateLimitService` uses in-memory storage suitable for a single instance; for horizontally scaled deployments, back it with Redis.
- **Neon Connection Pooling**: Use Neon's pooled connection string (`-pooler` host) with `sslmode=require` and keep `DB_POOL_MAX_SIZE` modest (e.g., 5–10).
