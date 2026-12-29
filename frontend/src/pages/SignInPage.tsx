import { BrainCircuitIcon } from "lucide-react"
import { useState } from "react"
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingSwap } from "@/components/ui/loading-swap"
import { useAuth } from "@/contexts/AuthContext"

export function SignInPage() {
  const { user, login, register } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo =
    (location.state as { from?: string } | null)?.from ?? "/app"

  const isRegister = searchParams.get("tab") === "register"
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [submitting, setSubmitting] = useState(false)

  if (user) {
    return <Navigate to={redirectTo} replace />
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    try {
      if (isRegister) {
        await register(name, email, password)
        toast.success("Account created!")
      } else {
        await login(email, password)
      }
      navigate(redirectTo, { replace: true })
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Authentication failed"
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-b from-background to-muted/20">
      <Link to="/" className="flex items-center gap-2 mb-6">
        <BrainCircuitIcon className="size-8 text-primary" />
        <span className="text-2xl font-bold">Landr</span>
      </Link>

      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">
            {isRegister ? "Create an account" : "Welcome back"}
          </CardTitle>
          <CardDescription>
            {isRegister
              ? "Start preparing for your dream job with AI"
              : "Sign in to your Landr account"}
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {isRegister && (
              <div className="space-y-2">
                <Label htmlFor="auth-name">Full Name</Label>
                <Input
                  id="auth-name"
                  required
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Alex Johnson"
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="auth-email">Email</Label>
              <Input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="auth-password">Password</Label>
              <Input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
          </CardContent>

          <CardFooter className="flex flex-col gap-4 pt-2">
            <Button type="submit" className="w-full" disabled={submitting}>
              <LoadingSwap isLoading={submitting}>
                {isRegister ? "Create Account" : "Sign In"}
              </LoadingSwap>
            </Button>

            <p className="text-sm text-muted-foreground">
              {isRegister ? "Already have an account?" : "Don't have an account?"}{" "}
              <button
                type="button"
                className="text-primary font-medium hover:underline cursor-pointer"
                onClick={() =>
                  setSearchParams(isRegister ? {} : { tab: "register" })
                }
              >
                {isRegister ? "Sign in" : "Create one"}
              </button>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}
