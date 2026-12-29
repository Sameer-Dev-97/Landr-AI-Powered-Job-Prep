import {
  AlertCircleIcon,
  CheckCircleIcon,
  Loader2Icon,
  UploadIcon,
  XCircleIcon,
} from "lucide-react"
import { type ReactNode, useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import { JobInfoBackLink } from "@/components/JobInfoBackLink"
import { Skeleton } from "@/components/Skeleton"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { LoadingSwap } from "@/components/ui/loading-swap"
import { ApiError, api } from "@/lib/api"
import { errorToast } from "@/lib/errorToast"
import { cn } from "@/lib/utils"
import type { ResumeAnalysisResult, ResumeFeedbackItem } from "@/types"

type CategoryKey = Exclude<keyof ResumeAnalysisResult, "overallScore">

export function ResumePage() {
  const { jobInfoId } = useParams<{ jobInfoId: string }>()
  const navigate = useNavigate()

  const [checking, setChecking] = useState(true)
  const [isDragOver, setIsDragOver] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [aiAnalysis, setAiAnalysis] = useState<ResumeAnalysisResult | null>(
    null
  )

  useEffect(() => {
    let active = true
    api.ai
      .canAnalyzeResume()
      .then(perm => {
        if (!active) return
        if (!perm.allowed) {
          navigate("/app/upgrade", { replace: true })
          return
        }
        setChecking(false)
      })
      .catch(() => {
        if (active) setChecking(false)
      })
    return () => {
      active = false
    }
  }, [navigate])

  async function handleFileUpload(file: File | null) {
    if (!file || !jobInfoId) return

    if (file.size > 10 * 1024 * 1024) {
      toast.error("File size exceeds 10MB limit")
      return
    }

    const allowedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "text/plain",
    ]

    if (!allowedTypes.includes(file.type)) {
      toast.error("Please upload a PDF, Word document, or text file")
      return
    }

    setIsLoading(true)
    setAiAnalysis(null)
    try {
      const result = await api.ai.analyzeResume(file, jobInfoId)
      setAiAnalysis(result)
    } catch (err) {
      if (err instanceof ApiError && err.code === "PLAN_LIMIT") {
        errorToast("PLAN_LIMIT")
      } else {
        errorToast(
          err instanceof Error ? err.message : "Failed to analyze resume"
        )
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="container py-4 space-y-4 h-screen-header flex flex-col items-start">
      {jobInfoId && <JobInfoBackLink jobInfoId={jobInfoId} />}

      {checking ? (
        <Loader2Icon className="size-24 animate-spin m-auto" />
      ) : (
        <div className="space-y-8 w-full pb-8">
          <Card>
            <CardHeader>
              <CardTitle>
                {isLoading ? "Analyzing your resume" : "Upload your resume"}
              </CardTitle>
              <CardDescription>
                {isLoading
                  ? "This may take a couple minutes"
                  : "Get personalized feedback on your resume based on the job"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LoadingSwap loadingIconClassName="size-16" isLoading={isLoading}>
                <div
                  className={cn(
                    "mt-2 border-2 border-dashed rounded-lg p-6 transition-colors relative",
                    isDragOver
                      ? "border-primary bg-primary/5"
                      : "border-muted-foreground/50 bg-muted/10"
                  )}
                  onDragOver={e => {
                    e.preventDefault()
                    setIsDragOver(true)
                  }}
                  onDragLeave={e => {
                    e.preventDefault()
                    setIsDragOver(false)
                  }}
                  onDrop={e => {
                    e.preventDefault()
                    setIsDragOver(false)
                    handleFileUpload(e.dataTransfer.files[0] ?? null)
                  }}
                >
                  <label htmlFor="resume-upload" className="sr-only">
                    Upload your resume
                  </label>
                  <input
                    id="resume-upload"
                    type="file"
                    accept=".pdf,.doc,.docx,.txt"
                    className="opacity-0 absolute inset-0 cursor-pointer"
                    onChange={e => {
                      handleFileUpload(e.target.files?.[0] ?? null)
                    }}
                  />
                  <div className="flex flex-col items-center justify-center text-center gap-4">
                    <UploadIcon className="size-12 text-muted-foreground" />
                    <div className="space-y-2">
                      <p className="text-lg">
                        Drag your resume here or click to upload
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Supported formats: PDF, Word docs, and text files
                      </p>
                    </div>
                  </div>
                </div>
              </LoadingSwap>
            </CardContent>
          </Card>

          {(isLoading || aiAnalysis) && (
            <AnalysisResults aiAnalysis={aiAnalysis} />
          )}
        </div>
      )}
    </div>
  )
}

function AnalysisResults({
  aiAnalysis,
}: {
  aiAnalysis: ResumeAnalysisResult | null
}) {
  const sections: Record<CategoryKey, string> = {
    ats: "ATS Compatibility",
    jobMatch: "Job Match",
    writingAndFormatting: "Writing and Formatting",
    keywordCoverage: "Keyword Coverage",
    other: "Additional Insights",
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Analysis Results</CardTitle>
        <CardDescription>
          {aiAnalysis?.overallScore == null ? (
            <Skeleton className="w-32" />
          ) : (
            `Overall Score: ${aiAnalysis.overallScore}/10`
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Accordion type="multiple">
          {Object.entries(sections).map(([key, title]) => {
            const category = aiAnalysis?.[key as CategoryKey]
            return (
              <AccordionItem value={title} key={key}>
                <AccordionTrigger>
                  <CategoryAccordionHeader
                    title={title}
                    score={category?.score}
                  />
                </AccordionTrigger>
                <AccordionContent>
                  <div className="space-y-4">
                    <div className="text-muted-foreground">
                      {category?.summary == null ? (
                        <span className="space-y-2">
                          <Skeleton />
                          <Skeleton className="w-3/4" />
                        </span>
                      ) : (
                        category.summary
                      )}
                    </div>
                    <div className="space-y-3">
                      {category?.feedback == null ? (
                        <>
                          <Skeleton className="h-16" />
                          <Skeleton className="h-16" />
                          <Skeleton className="h-16" />
                        </>
                      ) : (
                        category.feedback.map((item, index) => (
                          <FeedbackItem key={index} {...item} />
                        ))
                      )}
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            )
          })}
        </Accordion>
      </CardContent>
    </Card>
  )
}

function CategoryAccordionHeader({
  title,
  score,
}: {
  title: string
  score: number | undefined | null
}) {
  let badge: ReactNode
  if (score == null) {
    badge = <Skeleton className="w-16" />
  } else if (score >= 8) {
    badge = <Badge>Excellent</Badge>
  } else if (score >= 6) {
    badge = <Badge variant="warning">Ok</Badge>
  } else {
    badge = <Badge variant="destructive">Needs Work</Badge>
  }

  return (
    <div className="flex items-start justify-between w-full">
      <div className="flex flex-col items-start gap-1">
        <span>{title}</span>
        <div className="no-underline">{badge}</div>
      </div>
      {score == null ? <Skeleton className="w-12" /> : `${score}/10`}
    </div>
  )
}

function FeedbackItem({ message, name, type }: ResumeFeedbackItem) {
  const getColors = () => {
    switch (type) {
      case "strength":
        return "bg-primary/10 border border-primary/50"
      case "major-improvement":
        return "bg-destructive/10 dark:bg-destructive/20 border border-destructive/50 dark:border-destructive/70"
      case "minor-improvement":
        return "bg-warning/10 border border-warning/40"
    }
  }

  const getIcon = () => {
    switch (type) {
      case "strength":
        return <CheckCircleIcon className="size-4 text-primary" />
      case "minor-improvement":
        return <AlertCircleIcon className="size-4 text-warning" />
      case "major-improvement":
        return <XCircleIcon className="size-4 text-destructive" />
    }
  }

  return (
    <div
      className={cn(
        "flex items-baseline gap-3 pl-3 pr-5 py-5 rounded-lg",
        getColors()
      )}
    >
      <div>{getIcon()}</div>
      <div className="flex flex-col gap-1">
        <div className="text-base">{name}</div>
        <div className="text-muted-foreground">{message}</div>
      </div>
    </div>
  )
}
