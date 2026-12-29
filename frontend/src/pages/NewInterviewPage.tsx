import {
  Loader2Icon,
  MicIcon,
  MicOffIcon,
  PhoneOffIcon,
  SendIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { CondensedMessages } from "@/components/CondensedMessages"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useAuth } from "@/contexts/AuthContext"
import { ApiError, api } from "@/lib/api"
import { errorToast, PLAN_LIMIT_MESSAGE } from "@/lib/errorToast"
import type { CondensedMessage, JobInfo } from "@/types"

interface SpeechRecognitionAlternativeLike {
  transcript: string
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  0: SpeechRecognitionAlternativeLike
}

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600)
  const mins = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60
  return [hrs, mins, secs].map(v => String(v).padStart(2, "0")).join(":")
}

type CallState = "idle" | "starting" | "active" | "ending"

export function NewInterviewPage() {
  const { jobInfoId } = useParams<{ jobInfoId: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()

  const [jobInfo, setJobInfo] = useState<JobInfo | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!jobInfoId) return
    let active = true

    Promise.all([api.jobInfos.getById(jobInfoId), api.interviews.canCreate()])
      .then(([job, perm]) => {
        if (!active) return
        if (!perm.allowed) {
          navigate("/app/upgrade", { replace: true })
          return
        }
        setJobInfo(job)
      })
      .catch(err => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : "Failed to initialize interview page"
        )
      })

    return () => {
      active = false
    }
  }, [jobInfoId, navigate])

  if (error) {
    return (
      <div className="h-screen-header flex flex-col items-center justify-center gap-4 container text-center">
        <p className="text-lg font-medium">Unable to start interview</p>
        <p className="text-sm text-muted-foreground max-w-md">{error}</p>
        <Button
          variant="outline"
          onClick={() => navigate(`/app/job-infos/${jobInfoId}`)}
        >
          Back to Job Description
        </Button>
      </div>
    )
  }

  if (!jobInfo || !user) {
    return (
      <div className="h-screen-header flex items-center justify-center">
        <Loader2Icon className="animate-spin size-24" />
      </div>
    )
  }

  return <VoiceInterviewSession jobInfo={jobInfo} user={user} />
}

const AUTO_SEND_SILENCE_MS = 1800

function VoiceInterviewSession({
  jobInfo,
  user,
}: {
  jobInfo: JobInfo
  user: { name: string; imageUrl?: string }
}) {
  const navigate = useNavigate()
  const [callState, setCallState] = useState<CallState>("idle")
  const [interviewId, setInterviewId] = useState<string | null>(null)
  const [messages, setMessages] = useState<CondensedMessage[]>([])
  const [elapsedSeconds, setElapsedSeconds] = useState(0)

  const [isMicOn, setIsMicOn] = useState(true)
  const [isSpeechOutputOn, setIsSpeechOutputOn] = useState(true)
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [autoSendArmed, setAutoSendArmed] = useState(false)

  const [draftText, setDraftText] = useState("")
  const [interimText, setInterimText] = useState("")

  const recognitionSupported = getSpeechRecognitionCtor() != null
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const shouldListenRef = useRef(false)
  const isMicOnRef = useRef(true)
  const isSendingRef = useRef(false)
  const interviewIdRef = useRef<string | null>(null)
  const elapsedRef = useRef(0)
  const speechOutputRef = useRef(true)
  const spokenFinalRef = useRef("")
  const spokenInterimRef = useRef("")
  const autoSendTimerRef = useRef<number | null>(null)
  const submitTurnRef = useRef<(text: string) => void>(() => {})
  const startListeningRef = useRef<() => void>(() => {})
  const bottomRef = useRef<HTMLDivElement | null>(null)

  interviewIdRef.current = interviewId
  elapsedRef.current = elapsedSeconds
  isMicOnRef.current = isMicOn
  isSendingRef.current = isSending
  speechOutputRef.current = isSpeechOutputOn

  const clearAutoSendTimer = useCallback(() => {
    if (autoSendTimerRef.current != null) {
      window.clearTimeout(autoSendTimerRef.current)
      autoSendTimerRef.current = null
    }
    setAutoSendArmed(false)
  }, [])

  // Auto-scroll transcript to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, interimText, isSending])

  // Call timer
  useEffect(() => {
    if (callState !== "active") return
    const timer = setInterval(() => {
      setElapsedSeconds(prev => prev + 1)
    }, 1000)
    return () => clearInterval(timer)
  }, [callState])

  // Periodic duration sync
  useEffect(() => {
    if (callState !== "active" || !interviewId) return
    const sync = setInterval(() => {
      api.interviews
        .update(interviewId, { duration: formatDuration(elapsedRef.current) })
        .catch(() => {})
    }, 10000)
    return () => clearInterval(sync)
  }, [callState, interviewId])

  // Cleanup speech recognition, timers & synthesis on unmount
  useEffect(() => {
    return () => {
      clearAutoSendTimer()
      shouldListenRef.current = false
      recognitionRef.current?.stop()
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [clearAutoSendTimer])

  const stopListening = useCallback(() => {
    clearAutoSendTimer()
    shouldListenRef.current = false
    try {
      recognitionRef.current?.stop()
    } catch {
      // ignore if already stopped
    }
    setIsListening(false)
    setInterimText("")
    spokenInterimRef.current = ""
  }, [clearAutoSendTimer])

  const scheduleAutoSend = useCallback(() => {
    clearAutoSendTimer()
    const pendingText = `${spokenFinalRef.current} ${spokenInterimRef.current}`.trim()
    if (!pendingText || isSendingRef.current) return

    setAutoSendArmed(true)
    autoSendTimerRef.current = window.setTimeout(() => {
      autoSendTimerRef.current = null
      setAutoSendArmed(false)
      const finalAnswer = `${spokenFinalRef.current} ${spokenInterimRef.current}`.trim()
      if (finalAnswer && !isSendingRef.current) {
        submitTurnRef.current(finalAnswer)
      }
    }, AUTO_SEND_SILENCE_MS)
  }, [clearAutoSendTimer])

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor || !isMicOnRef.current || isSendingRef.current) return

    if (!recognitionRef.current) {
      const recognition = new Ctor()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = "en-US"
      recognitionRef.current = recognition
    }

    const recognition = recognitionRef.current
    shouldListenRef.current = true

    recognition.onresult = event => {
      let interim = ""
      let finalChunk = ""
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i]
        if (res.isFinal) {
          finalChunk += res[0].transcript
        } else {
          interim += res[0].transcript
        }
      }

      if (finalChunk.trim()) {
        const nextFinal = spokenFinalRef.current
          ? `${spokenFinalRef.current.trim()} ${finalChunk.trim()}`
          : finalChunk.trim()
        spokenFinalRef.current = nextFinal
        setDraftText(nextFinal)
      }

      spokenInterimRef.current = interim.trim()
      setInterimText(interim)

      // Reset silence countdown after every spoken phrase so answer auto-sends once user stops talking
      if (finalChunk.trim() || interim.trim()) {
        scheduleAutoSend()
      }
    }

    recognition.onerror = () => {
      setIsListening(false)
    }

    recognition.onend = () => {
      setIsListening(false)
      // If browser ended recognition on silence while we still have spoken words, send immediately
      const pending = `${spokenFinalRef.current} ${spokenInterimRef.current}`.trim()
      if (pending && shouldListenRef.current && !isSendingRef.current) {
        clearAutoSendTimer()
        submitTurnRef.current(pending)
        return
      }
      if (shouldListenRef.current && isMicOnRef.current && !isSendingRef.current) {
        try {
          recognition.start()
          setIsListening(true)
        } catch {
          // ignore rapid restart errors
        }
      }
    }

    try {
      recognition.start()
      setIsListening(true)
    } catch {
      // already started
    }
  }, [clearAutoSendTimer, scheduleAutoSend])

  startListeningRef.current = startListening

  const speakText = useCallback((text: string, onComplete?: () => void) => {
    if (
      !speechOutputRef.current ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window)
    ) {
      onComplete?.()
      return
    }

    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = 1.0
    utterance.pitch = 1.0
    utterance.onstart = () => setIsSpeaking(true)
    utterance.onend = () => {
      setIsSpeaking(false)
      onComplete?.()
    }
    utterance.onerror = () => {
      setIsSpeaking(false)
      onComplete?.()
    }
    window.speechSynthesis.speak(utterance)
  }, [])

  const submitAnswer = useCallback(
    async (rawText: string) => {
      const id = interviewIdRef.current
      const text = rawText.trim()
      if (!id || !text || isSendingRef.current) return

      stopListening()
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel()
        setIsSpeaking(false)
      }

      spokenFinalRef.current = ""
      spokenInterimRef.current = ""
      setDraftText("")
      setInterimText("")
      isSendingRef.current = true
      setIsSending(true)

      // Optimistically show candidate's message
      setMessages(prev => {
        const last = prev.at(-1)
        if (last?.isUser) {
          return [
            ...prev.slice(0, -1),
            { isUser: true, content: [...last.content, text] },
          ]
        }
        return [...prev, { isUser: true, content: [text] }]
      })

      try {
        const res = await api.interviews.sendTurn(id, text)
        setMessages(res.messages)
        isSendingRef.current = false
        setIsSending(false)
        speakText(res.reply, () => {
          if (recognitionSupported && isMicOnRef.current) {
            startListeningRef.current()
          }
        })
      } catch (err) {
        isSendingRef.current = false
        setIsSending(false)
        errorToast(
          err instanceof Error ? err.message : "Failed to send response"
        )
        if (recognitionSupported && isMicOnRef.current) {
          startListeningRef.current()
        }
      }
    },
    [recognitionSupported, speakText, stopListening]
  )

  submitTurnRef.current = text => {
    void submitAnswer(text)
  }

  async function handleStart() {
    setCallState("starting")
    try {
      const interview = await api.interviews.create(jobInfo.id)
      const openingMessages = await api.interviews.getMessages(interview.id)
      setInterviewId(interview.id)
      setMessages(openingMessages)
      setCallState("active")

      const openingText = openingMessages
        .filter(m => !m.isUser)
        .flatMap(m => m.content)
        .join(" ")

      if (openingText) {
        speakText(openingText, () => {
          if (recognitionSupported && isMicOnRef.current) {
            startListeningRef.current()
          }
        })
      } else if (recognitionSupported && isMicOnRef.current) {
        startListeningRef.current()
      }
    } catch (err) {
      setCallState("idle")
      if (err instanceof ApiError && err.code === PLAN_LIMIT_MESSAGE) {
        errorToast(PLAN_LIMIT_MESSAGE)
      } else {
        errorToast(
          err instanceof Error ? err.message : "Failed to start interview"
        )
      }
    }
  }

  async function handleSendTurn(e?: React.FormEvent) {
    e?.preventDefault()
    const text = `${draftText} ${interimText}`.trim()
    await submitAnswer(text)
  }

  async function handleEndInterview() {
    const id = interviewIdRef.current
    stopListening()
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel()
    }
    setCallState("ending")

    if (!id) {
      navigate(`/app/job-infos/${jobInfo.id}/interviews`)
      return
    }

    try {
      await api.interviews.end(id, formatDuration(elapsedRef.current))
    } catch {
      // still navigate to interview detail page
    }
    navigate(`/app/job-infos/${jobInfo.id}/interviews/${id}`)
  }

  function toggleMic() {
    if (isMicOn) {
      setIsMicOn(false)
      isMicOnRef.current = false
      stopListening()
    } else {
      setIsMicOn(true)
      isMicOnRef.current = true
      if (recognitionSupported && !isSpeaking && !isSending) {
        startListening()
      }
    }
  }

  function toggleSpeechOutput() {
    const next = !isSpeechOutputOn
    setIsSpeechOutputOn(next)
    speechOutputRef.current = next
    if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel()
      setIsSpeaking(false)
      if (recognitionSupported && isMicOnRef.current && !isSendingRef.current) {
        startListeningRef.current()
      }
    }
  }

  if (callState === "idle") {
    return (
      <div className="flex flex-col justify-center items-center gap-4 h-screen-header container text-center">
        <h1 className="text-2xl font-semibold">AI Voice Mock Interview</h1>
        <p className="text-muted-foreground max-w-lg text-sm">
          Powered by Gemini AI and your browser&apos;s built-in speech recognition
          and voice synthesis — completely free, no external voice API required.
          {!recognitionSupported &&
            " Voice input isn't supported in this browser, so you can type your responses instead."}
        </p>
        <Button size="lg" onClick={handleStart}>
          Start Interview
        </Button>
      </div>
    )
  }

  if (callState === "starting" || callState === "ending") {
    return (
      <div className="h-screen-header flex flex-col items-center justify-center gap-4">
        <Loader2Icon className="animate-spin size-24" />
        <p className="text-sm text-muted-foreground">
          {callState === "starting"
            ? "Starting your AI interviewer..."
            : "Saving interview transcript..."}
        </p>
      </div>
    )
  }

  return (
    <div className="h-screen-header flex flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="container py-6 flex flex-col items-center gap-4">
          <CondensedMessages
            messages={messages}
            user={user}
            maxFft={isSpeaking ? 2 : 0}
            className="max-w-5xl"
          />
          {isSending && (
            <div className="self-start max-w-5xl w-full mx-auto flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" />
              Interviewer is thinking...
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="border-t bg-background py-4">
        <div className="container max-w-5xl flex flex-col gap-3">
          <form onSubmit={handleSendTurn} className="flex gap-2 items-center">
            <Input
              value={
                interimText
                  ? `${draftText}${draftText ? " " : ""}${interimText}`
                  : draftText
              }
              onChange={e => {
                clearAutoSendTimer()
                spokenInterimRef.current = ""
                spokenFinalRef.current = e.target.value
                setInterimText("")
                setDraftText(e.target.value)
              }}
              placeholder={
                isListening
                  ? "Listening... speak your answer (sends automatically when you pause)"
                  : "Type or speak your answer..."
              }
              disabled={isSending}
            />
            <Button
              type="submit"
              disabled={isSending || !`${draftText} ${interimText}`.trim()}
            >
              <SendIcon className="size-4" />
              <span className="sr-only">Send Answer</span>
            </Button>
          </form>

          {autoSendArmed && (
            <p className="text-xs text-center text-muted-foreground">
              Sending your answer automatically after a short pause...
            </p>
          )}

          <div className="flex items-center justify-center gap-4">
            <div className="flex gap-4 rounded border px-4 py-1.5 w-fit bg-card items-center">
              {recognitionSupported && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={toggleMic}
                  title={isMicOn ? "Mute microphone" : "Unmute microphone"}
                >
                  {isMicOn ? (
                    <MicIcon className={isListening ? "text-primary animate-pulse" : ""} />
                  ) : (
                    <MicOffIcon className="text-destructive" />
                  )}
                  <span className="sr-only">
                    {isMicOn ? "Mute" : "Unmute"}
                  </span>
                </Button>
              )}

              <Button
                variant="ghost"
                size="icon"
                onClick={toggleSpeechOutput}
                title={
                  isSpeechOutputOn
                    ? "Mute interviewer voice"
                    : "Unmute interviewer voice"
                }
              >
                {isSpeechOutputOn ? (
                  <Volume2Icon className={isSpeaking ? "text-primary" : ""} />
                ) : (
                  <VolumeXIcon className="text-muted-foreground" />
                )}
                <span className="sr-only">Toggle voice output</span>
              </Button>

              <div className="text-sm text-muted-foreground tabular-nums px-2">
                {formatDuration(elapsedSeconds)}
              </div>

              <Button
                variant="ghost"
                size="icon"
                onClick={handleEndInterview}
                title="End interview"
              >
                <PhoneOffIcon className="text-destructive" />
                <span className="sr-only">End Interview</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
