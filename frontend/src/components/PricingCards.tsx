import { CheckIcon } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { LoadingSwap } from "@/components/ui/loading-swap"
import { useAuth } from "@/contexts/AuthContext"
import { cn } from "@/lib/utils"
import type { Plan } from "@/types"

interface PlanDef {
  id: Plan
  title: string
  description: string
  price: string
  period: string
  popular?: boolean
  features: string[]
}

const PLANS: PlanDef[] = [
  {
    id: "FREE",
    title: "Free",
    description: "Get started with core interview prep tools.",
    price: "$0",
    period: "/month",
    features: [
      "1 AI voice mock interview",
      "5 technical practice questions",
      "Job description management",
      "Detailed interview transcript",
    ],
  },
  {
    id: "PRO",
    title: "Pro",
    description: "Full access to accelerate your job search.",
    price: "$15",
    period: "/month",
    popular: true,
    features: [
      "Unlimited AI voice mock interviews",
      "Unlimited technical practice questions",
      "Unlimited AI resume analysis",
      "Personalized Gemini AI feedback",
      "Priority rate limits",
    ],
  },
]

export function PricingCards({ interactive = true }: { interactive?: boolean }) {
  const { user, updatePlan } = useAuth()
  const navigate = useNavigate()
  const [loadingPlan, setLoadingPlan] = useState<Plan | null>(null)

  async function handleSelect(plan: Plan) {
    if (!user) {
      navigate("/sign-in?tab=register")
      return
    }
    if (user.plan === plan) return

    setLoadingPlan(plan)
    try {
      await updatePlan(plan)
      toast.success(
        plan === "PRO"
          ? "Upgraded to Pro plan!"
          : "Switched to Free plan."
      )
      if (interactive) {
        navigate("/app")
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update plan")
    } finally {
      setLoadingPlan(null)
    }
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
      {PLANS.map(plan => {
        const isCurrent = user?.plan === plan.id
        return (
          <Card
            key={plan.id}
            className={cn(
              "relative flex flex-col justify-between p-6",
              plan.popular && "border-primary/50 shadow-lg"
            )}
          >
            {plan.popular && (
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-4 py-1 text-xs font-medium text-primary-foreground bg-primary">
                Most Popular
              </span>
            )}

            <div>
              <CardHeader className="p-0 pb-6">
                <CardTitle className="text-xl">{plan.title}</CardTitle>
                <CardDescription>{plan.description}</CardDescription>
                <div className="flex items-baseline gap-1 pt-4">
                  <span className="text-4xl font-bold">{plan.price}</span>
                  <span className="text-base text-muted-foreground">
                    {plan.period}
                  </span>
                </div>
              </CardHeader>

              <CardContent className="p-0">
                <ul className="space-y-3">
                  {plan.features.map(feature => (
                    <li key={feature} className="flex items-center gap-2 text-sm">
                      <CheckIcon className="size-4 text-primary shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </div>

            <CardFooter className="p-0 pt-8">
              <Button
                className="w-full"
                variant={plan.popular ? "default" : "outline"}
                disabled={isCurrent || loadingPlan !== null}
                onClick={() => handleSelect(plan.id)}
              >
                <LoadingSwap isLoading={loadingPlan === plan.id}>
                  {isCurrent
                    ? "Current Plan"
                    : user
                    ? `Switch to ${plan.title}`
                    : `Get Started with ${plan.title}`}
                </LoadingSwap>
              </Button>
            </CardFooter>
          </Card>
        )
      })}
    </div>
  )
}
