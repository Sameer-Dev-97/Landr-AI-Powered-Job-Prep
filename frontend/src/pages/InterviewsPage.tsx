import { ArrowRightIcon, Loader2Icon, PlusIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import { JobInfoBackLink } from "@/components/JobInfoBackLink"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { api } from "@/lib/api"
import { formatDateTime } from "@/lib/formatters"
import type { Interview } from "@/types"

export function InterviewsPage() {
  const { jobInfoId } = useParams<{ jobInfoId: string }>()
  const navigate = useNavigate()
  const [interviews, setInterviews] = useState<Interview[] | null>(null)

  useEffect(() => {
    if (!jobInfoId) return
    let active = true
    api.interviews
      .listByJobInfo(jobInfoId)
      .then(data => {
        if (!active) return
        if (data.length === 0) {
          navigate(`/app/job-infos/${jobInfoId}/interviews/new`, {
            replace: true,
          })
          return
        }
        setInterviews(data)
      })
      .catch(err => {
        if (active) {
          toast.error(
            err instanceof Error ? err.message : "Failed to load interviews"
          )
          setInterviews([])
        }
      })
    return () => {
      active = false
    }
  }, [jobInfoId, navigate])

  return (
    <div className="container py-4 gap-4 h-screen-header flex flex-col items-start">
      {jobInfoId && <JobInfoBackLink jobInfoId={jobInfoId} />}

      {interviews == null ? (
        <Loader2Icon className="size-24 animate-spin m-auto" />
      ) : (
        <div className="space-y-6 w-full">
          <div className="flex gap-2 justify-between">
            <h1 className="text-3xl md:text-4xl lg:text-5xl">Interviews</h1>
            <Button asChild>
              <Link to={`/app/job-infos/${jobInfoId}/interviews/new`}>
                <PlusIcon />
                New Interview
              </Link>
            </Button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 has-hover:*:not-hover:opacity-70">
            <Link
              className="transition-opacity"
              to={`/app/job-infos/${jobInfoId}/interviews/new`}
            >
              <Card className="h-full flex items-center justify-center border-dashed border-3 bg-transparent hover:border-primary/50 transition-colors shadow-none">
                <div className="text-lg flex items-center gap-2">
                  <PlusIcon className="size-6" />
                  New Interview
                </div>
              </Card>
            </Link>
            {interviews.map(interview => (
              <Link
                className="hover:scale-[1.02] transition-[transform_opacity]"
                to={`/app/job-infos/${jobInfoId}/interviews/${interview.id}`}
                key={interview.id}
              >
                <Card className="h-full">
                  <div className="flex items-center justify-between h-full">
                    <CardHeader className="gap-1 flex-grow">
                      <CardTitle className="text-lg">
                        {formatDateTime(new Date(interview.createdAt))}
                      </CardTitle>
                      <CardDescription>{interview.duration}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ArrowRightIcon className="size-6" />
                    </CardContent>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
