import { Loader2Icon } from "lucide-react"
import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { BackLink } from "@/components/BackLink"
import { MarkdownRenderer } from "@/components/MarkdownRenderer"
import { Button } from "@/components/ui/button"
import { LoadingSwap } from "@/components/ui/loading-swap"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { ApiError, api } from "@/lib/api"
import { errorToast } from "@/lib/errorToast"
import { formatQuestionDifficulty } from "@/lib/schemas"
import {
  questionDifficulties,
  type JobInfo,
  type QuestionDifficulty,
} from "@/types"

type Status = "awaiting-answer" | "awaiting-difficulty" | "init"

export function QuestionsPage() {
  const { jobInfoId } = useParams<{ jobInfoId: string }>()
  const navigate = useNavigate()

  const [jobInfo, setJobInfo] = useState<JobInfo | null>(null)
  const [status, setStatus] = useState<Status>("init")
  const [question, setQuestion] = useState("")
  const [questionId, setQuestionId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState("")
  const [answer, setAnswer] = useState("")
  const [isGeneratingQuestion, setIsGeneratingQuestion] = useState(false)
  const [isGeneratingFeedback, setIsGeneratingFeedback] = useState(false)

  useEffect(() => {
    if (!jobInfoId) return
    let active = true

    Promise.all([
      api.ai.canCreateQuestion(),
      api.jobInfos.getById(jobInfoId),
    ])
      .then(([perm, job]) => {
        if (!active) return
        if (!perm.allowed) {
          navigate("/app/upgrade", { replace: true })
          return
        }
        setJobInfo(job)
      })
      .catch(() => {
        if (active) navigate("/app", { replace: true })
      })

    return () => {
      active = false
    }
  }, [jobInfoId, navigate])

  async function handleGenerateQuestion(difficulty: QuestionDifficulty) {
    if (!jobInfo) return
    setQuestion("")
    setQuestionId(null)
    setFeedback("")
    setAnswer("")
    setIsGeneratingQuestion(true)

    try {
      await api.ai.streamQuestion(jobInfo.id, difficulty, {
        onChunk: text => setQuestion(prev => prev + text),
        onDone: payload => {
          if (typeof payload.questionId === "string") {
            setQuestionId(payload.questionId)
          }
          setStatus("awaiting-answer")
        },
        onError: message => errorToast(message),
      })
    } catch (err) {
      if (err instanceof ApiError) {
        errorToast(err.code === "PLAN_LIMIT" ? "PLAN_LIMIT" : err.message)
      } else {
        errorToast(
          err instanceof Error ? err.message : "Failed to generate question"
        )
      }
    } finally {
      setIsGeneratingQuestion(false)
    }
  }

  async function handleGenerateFeedback() {
    if (!questionId || answer.trim() === "") return
    setFeedback("")
    setIsGeneratingFeedback(true)

    try {
      await api.ai.streamQuestionFeedback(questionId, answer.trim(), {
        onChunk: text => setFeedback(prev => prev + text),
        onDone: () => setStatus("awaiting-difficulty"),
        onError: message => errorToast(message),
      })
    } catch (err) {
      errorToast(
        err instanceof Error ? err.message : "Failed to generate feedback"
      )
    } finally {
      setIsGeneratingFeedback(false)
    }
  }

  function handleReset() {
    setStatus("init")
    setQuestion("")
    setQuestionId(null)
    setFeedback("")
    setAnswer("")
  }

  if (!jobInfo) {
    return (
      <div className="h-screen-header flex items-center justify-center">
        <Loader2Icon className="animate-spin size-24" />
      </div>
    )
  }

  const isLoading = isGeneratingQuestion || isGeneratingFeedback
  const disableAnswerButton = answer.trim() === "" || questionId == null

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-[2000px] mx-auto flex-grow h-screen-header">
      <div className="container flex gap-4 mt-4 items-center justify-between">
        <div className="flex-grow basis-0">
          <BackLink href={`/app/job-infos/${jobInfo.id}`}>
            {jobInfo.name}
          </BackLink>
        </div>

        <div className="flex gap-2">
          {status === "awaiting-answer" ? (
            <>
              <Button
                onClick={handleReset}
                disabled={isLoading}
                variant="outline"
                size="sm"
              >
                <LoadingSwap isLoading={isLoading}>Skip</LoadingSwap>
              </Button>
              <Button
                onClick={handleGenerateFeedback}
                disabled={disableAnswerButton || isLoading}
                size="sm"
              >
                <LoadingSwap isLoading={isLoading}>Answer</LoadingSwap>
              </Button>
            </>
          ) : (
            questionDifficulties.map(difficulty => (
              <Button
                key={difficulty}
                size="sm"
                disabled={isLoading}
                onClick={() => handleGenerateQuestion(difficulty)}
              >
                <LoadingSwap isLoading={isLoading}>
                  {formatQuestionDifficulty(difficulty)}
                </LoadingSwap>
              </Button>
            ))
          )}
        </div>

        <div className="flex-grow hidden md:block" />
      </div>

      <ResizablePanelGroup direction="horizontal" className="flex-grow border-t">
        <ResizablePanel id="question-and-feedback" defaultSize={50} minSize={5}>
          <ResizablePanelGroup direction="vertical" className="flex-grow">
            <ResizablePanel id="question" defaultSize={25} minSize={5}>
              <ScrollArea className="h-full min-w-48 *:h-full">
                {status === "init" && !question ? (
                  <p className="text-base md:text-lg flex items-center justify-center h-full p-6">
                    Get started by selecting a question difficulty above.
                  </p>
                ) : (
                  question && (
                    <MarkdownRenderer className="p-6">
                      {question}
                    </MarkdownRenderer>
                  )
                )}
              </ScrollArea>
            </ResizablePanel>
            {feedback && (
              <>
                <ResizableHandle withHandle />
                <ResizablePanel id="feedback" defaultSize={75} minSize={5}>
                  <ScrollArea className="h-full min-w-48 *:h-full">
                    <MarkdownRenderer className="p-6">
                      {feedback}
                    </MarkdownRenderer>
                  </ScrollArea>
                </ResizablePanel>
              </>
            )}
          </ResizablePanelGroup>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel id="answer" defaultSize={50} minSize={5}>
          <ScrollArea className="h-full min-w-48 *:h-full">
            <Textarea
              disabled={status !== "awaiting-answer"}
              onChange={e => setAnswer(e.target.value)}
              value={answer}
              placeholder="Type your answer here..."
              className="w-full h-full resize-none border-none rounded-none focus-visible:ring focus-visible:ring-inset !text-base p-6"
            />
          </ScrollArea>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  )
}
