import { ArrowRightIcon, Loader2Icon, PlusIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { JobInfoForm } from "@/components/JobInfoForm"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { api } from "@/lib/api"
import { formatExperienceLevel } from "@/lib/schemas"
import type { JobInfo } from "@/types"

export function DashboardPage() {
  const [jobInfos, setJobInfos] = useState<JobInfo[] | null>(null)

  useEffect(() => {
    let active = true
    api.jobInfos
      .list()
      .then(data => {
        if (active) setJobInfos(data)
      })
      .catch(err => {
        if (active) {
          toast.error(
            err instanceof Error ? err.message : "Failed to load job descriptions"
          )
          setJobInfos([])
        }
      })
    return () => {
      active = false
    }
  }, [])

  if (jobInfos == null) {
    return (
      <div className="h-screen-header flex items-center justify-center">
        <Loader2Icon className="size-24 animate-spin" />
      </div>
    )
  }

  if (jobInfos.length === 0) {
    return (
      <div className="container my-4 max-w-5xl">
        <h1 className="text-3xl md:text-4xl lg:text-5xl mb-4">
          Welcome to Landr
        </h1>
        <p className="text-muted-foreground mb-8">
          To get started, enter information about the type of job you are
          wanting to apply for. This can be specific information copied directly
          from a job listing or general information such as the tech stack you
          want to work in. The more specific you are in the description the
          closer the test interviews will be to the real thing.
        </p>
        <Card>
          <CardContent className="pt-6">
            <JobInfoForm />
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="container my-4">
      <div className="flex gap-2 justify-between mb-6">
        <h1 className="text-3xl md:text-4xl lg:text-5xl">
          Select a job description
        </h1>
        <Button asChild>
          <Link to="/app/job-infos/new">
            <PlusIcon />
            Create Job Description
          </Link>
        </Button>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 has-hover:*:not-hover:opacity-70">
        {jobInfos.map(jobInfo => (
          <Link
            className="hover:scale-[1.02] transition-[transform_opacity]"
            to={`/app/job-infos/${jobInfo.id}`}
            key={jobInfo.id}
          >
            <Card className="h-full">
              <div className="flex items-center justify-between h-full">
                <div className="space-y-4 h-full">
                  <CardHeader>
                    <CardTitle className="text-lg">{jobInfo.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-muted-foreground line-clamp-3">
                    {jobInfo.description}
                  </CardContent>
                  <CardFooter className="flex gap-2">
                    <Badge variant="outline">
                      {formatExperienceLevel(jobInfo.experienceLevel)}
                    </Badge>
                    {jobInfo.title && (
                      <Badge variant="outline">{jobInfo.title}</Badge>
                    )}
                  </CardFooter>
                </div>
                <CardContent>
                  <ArrowRightIcon className="size-6" />
                </CardContent>
              </div>
            </Card>
          </Link>
        ))}
        <Link className="transition-opacity" to="/app/job-infos/new">
          <Card className="h-full flex items-center justify-center border-dashed border-3 bg-transparent hover:border-primary/50 transition-colors shadow-none">
            <div className="text-lg flex items-center gap-2">
              <PlusIcon className="size-6" />
              New Job Description
            </div>
          </Card>
        </Link>
      </div>
    </div>
  )
}
