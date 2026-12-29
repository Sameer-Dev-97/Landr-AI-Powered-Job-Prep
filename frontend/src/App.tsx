import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"
import { AppLayout } from "@/components/AppLayout"
import { DashboardPage } from "@/pages/DashboardPage"
import { InterviewDetailPage } from "@/pages/InterviewDetailPage"
import { InterviewsPage } from "@/pages/InterviewsPage"
import { JobInfoDetailPage } from "@/pages/JobInfoDetailPage"
import { JobInfoEditPage } from "@/pages/JobInfoEditPage"
import { JobInfoNewPage } from "@/pages/JobInfoNewPage"
import { LandingPage } from "@/pages/LandingPage"
import { NewInterviewPage } from "@/pages/NewInterviewPage"
import { QuestionsPage } from "@/pages/QuestionsPage"
import { ResumePage } from "@/pages/ResumePage"
import { SignInPage } from "@/pages/SignInPage"
import { UpgradePage } from "@/pages/UpgradePage"

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/sign-in/*" element={<SignInPage />} />

        <Route path="/app" element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="upgrade" element={<UpgradePage />} />
          <Route path="job-infos/new" element={<JobInfoNewPage />} />
          <Route path="job-infos/:jobInfoId" element={<JobInfoDetailPage />} />
          <Route
            path="job-infos/:jobInfoId/edit"
            element={<JobInfoEditPage />}
          />
          <Route
            path="job-infos/:jobInfoId/questions"
            element={<QuestionsPage />}
          />
          <Route
            path="job-infos/:jobInfoId/resume"
            element={<ResumePage />}
          />
          <Route
            path="job-infos/:jobInfoId/interviews"
            element={<InterviewsPage />}
          />
          <Route
            path="job-infos/:jobInfoId/interviews/new"
            element={<NewInterviewPage />}
          />
          <Route
            path="job-infos/:jobInfoId/interviews/:interviewId"
            element={<InterviewDetailPage />}
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
