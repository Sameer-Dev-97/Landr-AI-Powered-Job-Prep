import { Loader2 } from "lucide-react"
import { useEffect, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { JobInfoBackLink } from "@/components/JobInfoBackLink"
import { JobInfoForm } from "@/components/JobInfoForm"
import { Card, CardContent } from "@/components/ui/card"
import { api } from "@/lib/api"
import type { JobInfo } from "@/types"

export function JobInfoEditPage() {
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
    <div className="container my-4 max-w-5xl space-y-4">
      {jobInfoId && <JobInfoBackLink jobInfoId={jobInfoId} />}

      <h1 className="text-3xl md:text-4xl">Edit Job Description</h1>

      <Card>
        <CardContent className="pt-6">
          {jobInfo ? (
            <JobInfoForm jobInfo={jobInfo} />
          ) : (
            <Loader2 className="size-24 animate-spin mx-auto" />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
