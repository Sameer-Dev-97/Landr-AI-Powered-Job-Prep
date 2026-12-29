import { BackLink } from "@/components/BackLink"
import { JobInfoForm } from "@/components/JobInfoForm"
import { Card, CardContent } from "@/components/ui/card"

export function JobInfoNewPage() {
  return (
    <div className="container my-4 max-w-5xl space-y-4">
      <BackLink href="/app">Dashboard</BackLink>

      <h1 className="text-3xl md:text-4xl">Create New Job Description</h1>

      <Card>
        <CardContent className="pt-6">
          <JobInfoForm />
        </CardContent>
      </Card>
    </div>
  )
}
