import { Loader2Icon } from "lucide-react"
import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import { BackLink } from "@/components/BackLink"
import { CondensedMessages } from "@/components/CondensedMessages"
import { MarkdownRenderer } from "@/components/MarkdownRenderer"
import { Skeleton, SkeletonButton } from "@/components/Skeleton"
import { ActionButton } from "@/components/ui/action-button"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useAuth } from "@/contexts/AuthContext"
import { api } from "@/lib/api"
import { formatDateTime } from "@/lib/formatters"
import type { CondensedMessage, Interview } from "@/types"

export function InterviewDetailPage() {
  const { jobInfoId, interviewId } = useParams<{
    jobInfoId: string
    interviewId: string
  }>()
  const { user } = useAuth()
  const navigate = useNavigate()

  const [interview, setInterview] = useState<Interview | null>(null)
  const [messages, setMessages] = useState<CondensedMessage[] | null>(null)
  const [messagesError, setMessagesError] = useState<string | null>(null)

  useEffect(() => {
    if (!interviewId || !jobInfoId) return
    let active = true

    api.interviews
      .getById(interviewId)
      .then(data => {
        if (!active) return
        setInterview(data)
        return api.interviews
          .getMessages(interviewId)
          .then(msgs => {
            if (active) setMessages(msgs)
          })
          .catch(err => {
            if (active) {
              setMessagesError(
                err instanceof Error ? err.message : "Failed to load transcript"
              )
              setMessages([])
            }
          })
      })
      .catch(() => {
        if (active) navigate(`/app/job-infos/${jobInfoId}/interviews`, { replace: true })
      })

    return () => {
      active = false
    }
  }, [interviewId, jobInfoId, navigate])

  async function handleGenerateFeedback() {
    if (!interviewId) return { error: true, message: "Missing interview ID" }
    try {
      const updated = await api.interviews.generateFeedback(interviewId)
      setInterview(updated)
      toast.success("Feedback generated!")
      return { error: false }
    } catch (err) {
      return {
        error: true,
        message:
          err instanceof Error ? err.message : "Failed to generate feedback",
      }
    }
  }

  return (
    <div className="container my-4 space-y-4">
      <BackLink href={`/app/job-infos/${jobInfoId}/interviews`}>
        All Interviews
      </BackLink>

      <div className="space-y-6">
        <div className="flex gap-2 justify-between items-start">
          <div className="space-y-2 mb-6">
            <h1 className="text-3xl md:text-4xl">
              Interview:{" "}
              {interview ? (
                formatDateTime(new Date(interview.createdAt))
              ) : (
                <Skeleton className="w-48" />
              )}
            </h1>
            <p className="text-muted-foreground">
              {interview ? interview.duration : <Skeleton className="w-24" />}
            </p>
          </div>

          {!interview ? (
            <SkeletonButton className="w-32" />
          ) : interview.feedback == null ? (
            <ActionButton action={handleGenerateFeedback}>
              Generate Feedback
            </ActionButton>
          ) : (
            <Dialog>
              <DialogTrigger asChild>
                <Button>View Feedback</Button>
              </DialogTrigger>
              <DialogContent className="md:max-w-3xl lg:max-w-4xl max-h-[calc(100%-2rem)] overflow-y-auto flex flex-col">
                <DialogTitle>Feedback</DialogTitle>
                <MarkdownRenderer>{interview.feedback}</MarkdownRenderer>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {messages == null ? (
          <Loader2Icon className="animate-spin size-24 mx-auto" />
        ) : messagesError ? (
          <p className="text-center text-muted-foreground py-8">{messagesError}</p>
        ) : messages.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">
            No transcript messages recorded for this interview.
          </p>
        ) : (
          user && (
            <CondensedMessages
              messages={messages}
              user={user}
              className="max-w-5xl mx-auto"
            />
          )
        )}
      </div>
    </div>
  )
}
