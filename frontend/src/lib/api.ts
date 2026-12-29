import type {
  AuthResponse,
  CondensedMessage,
  ExperienceLevel,
  Interview,
  InterviewTurnResponse,
  JobInfo,
  MeResponse,
  Plan,
  QuestionDifficulty,
  ResumeAnalysisResult,
} from "@/types"

const TOKEN_STORAGE_KEY = "landr_jwt_token"
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ""

export class ApiError extends Error {
  status: number
  code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.code = code
  }
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY)
}

export function setAuthToken(token: string | null) {
  if (token == null) {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
  } else {
    localStorage.setItem(TOKEN_STORAGE_KEY, token)
  }
}

function buildUrl(path: string): string {
  return `${API_BASE_URL}${path}`
}

function buildHeaders(extra?: HeadersInit, isJson = true): Headers {
  const headers = new Headers(extra)
  const token = getAuthToken()
  if (token) {
    headers.set("Authorization", `Bearer ${token}`)
  }
  if (isJson && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }
  return headers
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
  const contentType = res.headers.get("content-type") ?? ""
  if (contentType.includes("application/json")) {
    try {
      const data = await res.json()
      return new ApiError(
        data.message || res.statusText || "Request failed",
        res.status,
        data.code
      )
    } catch {
      // fall through to text
    }
  }
  const text = await res.text()
  return new ApiError(text || res.statusText || "Request failed", res.status)
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const isFormData = options.body instanceof FormData
  const res = await fetch(buildUrl(path), {
    ...options,
    headers: buildHeaders(options.headers, !isFormData && options.body != null),
  })

  if (!res.ok) {
    throw await parseErrorResponse(res)
  }
  if (res.status === 204) {
    return undefined as T
  }
  return res.json() as Promise<T>
}

export interface SseEventHandlers {
  onChunk?: (text: string) => void
  onDone?: (payload: Record<string, unknown>) => void
  onError?: (message: string) => void
}

async function streamSse(
  path: string,
  body: unknown,
  handlers: SseEventHandlers,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch(buildUrl(path), {
    method: "POST",
    headers: buildHeaders({ Accept: "text/event-stream" }, true),
    body: JSON.stringify(body),
    signal,
  })

  if (!res.ok) {
    throw await parseErrorResponse(res)
  }
  if (!res.body) {
    throw new ApiError("Streaming response body is empty", 500)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const blocks = buffer.split("\n\n")
    buffer = blocks.pop() ?? ""

    for (const block of blocks) {
      const lines = block.split("\n")
      let eventName = "message"
      const dataLines: string[] = []

      for (const line of lines) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim()
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim())
        }
      }

      if (dataLines.length === 0) continue
      const rawData = dataLines.join("\n")

      let parsed: Record<string, unknown> = {}
      try {
        parsed = JSON.parse(rawData)
      } catch {
        parsed = { text: rawData }
      }

      if (eventName === "chunk" && typeof parsed.text === "string") {
        handlers.onChunk?.(parsed.text)
      } else if (eventName === "done") {
        handlers.onDone?.(parsed)
      } else if (eventName === "error") {
        handlers.onError?.(
          typeof parsed.message === "string"
            ? parsed.message
            : "Streaming error occurred"
        )
      }
    }
  }
}

export const api = {
  auth: {
    register: (data: { name: string; email: string; password: string }) =>
      requestJson<AuthResponse>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    login: (data: { email: string; password: string }) =>
      requestJson<AuthResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    me: () => requestJson<MeResponse>("/api/auth/me"),
    updateProfile: (data: { name: string; imageUrl?: string }) =>
      requestJson<MeResponse>("/api/auth/me", {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    updatePlan: (plan: Plan) =>
      requestJson<MeResponse>("/api/auth/plan", {
        method: "POST",
        body: JSON.stringify({ plan }),
      }),
  },

  jobInfos: {
    list: () => requestJson<JobInfo[]>("/api/job-infos"),
    getById: (id: string) => requestJson<JobInfo>(`/api/job-infos/${id}`),
    create: (data: {
      name: string
      title: string | null
      experienceLevel: ExperienceLevel
      description: string
    }) =>
      requestJson<JobInfo>("/api/job-infos", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (
      id: string,
      data: {
        name: string
        title: string | null
        experienceLevel: ExperienceLevel
        description: string
      }
    ) =>
      requestJson<JobInfo>(`/api/job-infos/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      requestJson<void>(`/api/job-infos/${id}`, {
        method: "DELETE",
      }),
  },

  interviews: {
    listByJobInfo: (jobInfoId: string) =>
      requestJson<Interview[]>(
        `/api/interviews?jobInfoId=${encodeURIComponent(jobInfoId)}`
      ),
    canCreate: () =>
      requestJson<{ allowed: boolean }>("/api/interviews/can-create"),
    create: (jobInfoId: string) =>
      requestJson<Interview>("/api/interviews", {
        method: "POST",
        body: JSON.stringify({ jobInfoId }),
      }),
    getById: (id: string) => requestJson<Interview>(`/api/interviews/${id}`),
    update: (id: string, data: { duration?: string; completed?: boolean }) =>
      requestJson<Interview>(`/api/interviews/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    sendTurn: (id: string, message: string) =>
      requestJson<InterviewTurnResponse>(`/api/interviews/${id}/turn`, {
        method: "POST",
        body: JSON.stringify({ message }),
      }),
    end: (id: string, duration: string) =>
      requestJson<Interview>(`/api/interviews/${id}/end`, {
        method: "POST",
        body: JSON.stringify({ duration }),
      }),
    getMessages: (id: string) =>
      requestJson<CondensedMessage[]>(`/api/interviews/${id}/messages`),
    generateFeedback: (id: string) =>
      requestJson<Interview>(`/api/interviews/${id}/feedback`, {
        method: "POST",
      }),
  },

  ai: {
    canCreateQuestion: () =>
      requestJson<{ allowed: boolean }>("/api/ai/questions/can-create"),
    streamQuestion: (
      jobInfoId: string,
      difficulty: QuestionDifficulty,
      handlers: SseEventHandlers,
      signal?: AbortSignal
    ) =>
      streamSse(
        "/api/ai/questions/generate-question",
        { jobInfoId, difficulty },
        handlers,
        signal
      ),
    streamQuestionFeedback: (
      questionId: string,
      answer: string,
      handlers: SseEventHandlers,
      signal?: AbortSignal
    ) =>
      streamSse(
        "/api/ai/questions/generate-feedback",
        { questionId, answer },
        handlers,
        signal
      ),
    canAnalyzeResume: () =>
      requestJson<{ allowed: boolean }>("/api/ai/resumes/can-analyze"),
    analyzeResume: (file: File, jobInfoId: string) => {
      const formData = new FormData()
      formData.append("resumeFile", file)
      formData.append("jobInfoId", jobInfoId)
      return requestJson<ResumeAnalysisResult>("/api/ai/resumes/analyze", {
        method: "POST",
        body: formData,
      })
    },
  },
}
