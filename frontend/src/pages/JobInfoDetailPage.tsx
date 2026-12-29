import { ArrowRightIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { BackLink } from "@/components/BackLink"
import { Skeleton } from "@/components/Skeleton"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { api } from "@/lib/api"
import { formatExperienceLevel } from "@/lib/schemas"
import type { JobInfo } from "@/types"

const options = [
  {
    label: "Answer Technical Questions",
    description:
      "Challenge yourself with practice questions tailored to your job description.",
    href: "questions",
  },
  {
    label: "Practice Interviewing",
    description: "Simulate a real interview with AI-powered mock interviews.",
    href: "interviews",
  },
  {
    label: "Refine Your Resume",
    description:
      "Get expert feedback on your resume and improve your chances of landing an interview.",
    href: "resume",
  },
  {
    label: "Update Job Description",
    description: "This should only be used for minor updates.",
    href: "edit",
  },
]

export function JobInfoDetailPage() {
  const { jobInfoId } = useParams<{ jobInfoId: string }>()
  const navigate = useNavigate()
  const [jobInfo, setJobInfo] = useState<JobInfo | null>(null)

  useEffect(() => {
    if (!jobInfoId) return
    let active = true
    api.jobInfos
      .getById(jobInfoId)
      .then(data => {
        if (active) setJobInfo(data)
      })
      .catch(() => {
        if (active) navigate("/app", { replace: true })
      })
    return () => {
      active = false
    }
  }, [jobInfoId, navigate])

  return (
    <div className="container my-4 space-y-4">
      <BackLink href="/app">Dashboard</BackLink>

      <div className="space-y-6">
        <header className="space-y-4">
          <div className="space-y-2">
            <h1 className="text-3xl md:text-4xl">
              {jobInfo ? jobInfo.name : <Skeleton className="w-48" />}
            </h1>
            <div className="flex gap-2">
              {jobInfo ? (
                <>
                  <Badge variant="secondary">
                    {formatExperienceLevel(jobInfo.experienceLevel)}
                  </Badge>
                  {jobInfo.title && (
                    <Badge variant="secondary">{jobInfo.title}</Badge>
                  )}
                </>
              ) : (
                <Skeleton className="w-12" />
              )}
            </div>
          </div>
          <p className="text-muted-foreground line-clamp-3">
            {jobInfo ? jobInfo.description : <Skeleton className="w-96" />}
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 has-hover:*:not-hover:opacity-70">
          {options.map(option => (
            <Link
              className="hover:scale-[1.02] transition-[transform_opacity]"
              to={`/app/job-infos/${jobInfoId}/${option.href}`}
              key={option.href}
            >
              <Card className="h-full flex items-start justify-between flex-row">
                <CardHeader className="flex-grow">
                  <CardTitle>{option.label}</CardTitle>
                  <CardDescription>{option.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <ArrowRightIcon className="size-6" />
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
