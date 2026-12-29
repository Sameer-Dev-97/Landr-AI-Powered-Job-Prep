import { BackLink } from "@/components/BackLink"
import { api } from "@/lib/api"
import { cn } from "@/lib/utils"
import { useEffect, useState } from "react"

export function JobInfoBackLink({
  jobInfoId,
  className,
}: {
  jobInfoId: string
  className?: string
}) {
  const [name, setName] = useState("Job Description")

  useEffect(() => {
    let active = true
    api.jobInfos
      .getById(jobInfoId)
      .then(job => {
        if (active && job?.name) setName(job.name)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [jobInfoId])

  return (
    <BackLink
      href={`/app/job-infos/${jobInfoId}`}
      className={cn("mb-4", className)}
    >
      {name}
    </BackLink>
  )
}
