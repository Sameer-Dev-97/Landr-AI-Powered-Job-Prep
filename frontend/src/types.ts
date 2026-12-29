export const experienceLevels = ["junior", "mid-level", "senior"] as const
export type ExperienceLevel = (typeof experienceLevels)[number]

export const questionDifficulties = ["easy", "medium", "hard"] as const
export type QuestionDifficulty = (typeof questionDifficulties)[number]

export type Plan = "FREE" | "PRO"

export interface User {
  id: string
  name: string
  email: string
  imageUrl: string
  plan: Plan
  createdAt: string
  updatedAt: string
}

export interface Permissions {
  canCreateInterview: boolean
  canCreateQuestion: boolean
  canRunResumeAnalysis: boolean
  interviewCount: number
  questionCount: number
  freeInterviewLimit: number
  freeQuestionLimit: number
}

export interface AuthResponse {
  token: string
  user: User
}

export interface MeResponse {
  user: User
  permissions: Permissions
}

export interface JobInfo {
  id: string
  title: string | null
  name: string
  experienceLevel: ExperienceLevel
  description: string
  userId: string
  createdAt: string
  updatedAt: string
}

export interface Interview {
  id: string
  jobInfoId: string
  duration: string
  completedAt: string | null
  feedback: string | null
  createdAt: string
  updatedAt: string
}

export interface InterviewTurnResponse {
  reply: string
  messages: CondensedMessage[]
}

export interface CondensedMessage {
  isUser: boolean
  content: string[]
}

export interface ResumeFeedbackItem {
  type: "strength" | "minor-improvement" | "major-improvement"
  name: string
  message: string
}

export interface ResumeCategory {
  score: number
  summary: string
  feedback: ResumeFeedbackItem[]
}

export interface ResumeAnalysisResult {
  overallScore: number
  ats: ResumeCategory
  jobMatch: ResumeCategory
  writingAndFormatting: ResumeCategory
  keywordCoverage: ResumeCategory
  other: ResumeCategory
}
