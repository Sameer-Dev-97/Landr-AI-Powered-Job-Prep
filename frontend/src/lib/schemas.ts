import { experienceLevels } from "@/types"
import { z } from "zod"

export const jobInfoSchema = z.object({
  name: z.string().min(1, "Required"),
  title: z.string().min(1).nullable(),
  experienceLevel: z.enum(experienceLevels),
  description: z.string().min(1, "Required"),
})

export type JobInfoFormData = z.infer<typeof jobInfoSchema>

export const formatExperienceLevel = (
  level: (typeof experienceLevels)[number]
) => {
  switch (level) {
    case "junior":
      return "Junior"
    case "mid-level":
      return "Mid-Level"
    case "senior":
      return "Senior"
  }
}

export const formatQuestionDifficulty = (
  difficulty: "easy" | "medium" | "hard"
) => {
  switch (difficulty) {
    case "easy":
      return "Easy"
    case "medium":
      return "Medium"
    case "hard":
      return "Hard"
  }
}
