import {
  BookOpenIcon,
  BrainCircuitIcon,
  FileSlidersIcon,
  Loader2Icon,
  LogOut,
  SpeechIcon,
  SparklesIcon,
  User as UserIcon,
} from "lucide-react"
import { useState } from "react"
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom"
import { toast } from "sonner"
import { ThemeToggle } from "@/components/ThemeToggle"
import { UserAvatar } from "@/components/UserAvatar"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingSwap } from "@/components/ui/loading-swap"
import { useAuth } from "@/contexts/AuthContext"

const navLinks = [
  { name: "Interviews", href: "interviews", Icon: SpeechIcon },
  { name: "Questions", href: "questions", Icon: BookOpenIcon },
  { name: "Resume", href: "resume", Icon: FileSlidersIcon },
]

export function AppLayout() {
  const { user, isLoading, logout, updateProfile } = useAuth()
  const { jobInfoId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()

  const [profileOpen, setProfileOpen] = useState(false)
  const [name, setName] = useState("")
  const [imageUrl, setImageUrl] = useState("")
  const [saving, setSaving] = useState(false)

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center">
        <Loader2Icon className="size-16 animate-spin text-primary" />
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />
  }

  function openProfile() {
    if (!user) return
    setName(user.name)
    setImageUrl(user.imageUrl || "")
    setProfileOpen(true)
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      toast.error("Name is required")
      return
    }
    setSaving(true)
    try {
      await updateProfile({ name: name.trim(), imageUrl: imageUrl.trim() })
      toast.success("Profile updated")
      setProfileOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update profile")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <nav className="h-header border-b">
        <div className="container flex h-full items-center justify-between">
          <Link to="/app" className="flex items-center gap-2">
            <BrainCircuitIcon className="size-8 text-primary" />
            <span className="text-xl font-bold">Landr</span>
          </Link>

          <div className="flex items-center gap-4">
            {jobInfoId &&
              navLinks.map(({ name: label, href, Icon }) => {
                const hrefPath = `/app/job-infos/${jobInfoId}/${href}`
                const isActive = location.pathname.startsWith(hrefPath)

                return (
                  <Button
                    variant={isActive ? "secondary" : "ghost"}
                    key={label}
                    asChild
                    className="cursor-pointer max-sm:hidden"
                  >
                    <Link to={hrefPath}>
                      <Icon />
                      {label}
                    </Link>
                  </Button>
                )
              })}

            <ThemeToggle />

            <DropdownMenu>
              <DropdownMenuTrigger className="cursor-pointer">
                <UserAvatar user={user} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium">{user.name}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {user.email}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={openProfile}>
                  <UserIcon className="mr-2 size-4" />
                  Profile
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/app/upgrade")}>
                  <SparklesIcon className="mr-2 size-4" />
                  Plan: {user.plan}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => {
                    logout()
                    navigate("/")
                  }}
                >
                  <LogOut className="mr-2 size-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </nav>

      <Outlet />

      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Profile</DialogTitle>
            <DialogDescription>
              Update your account details.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="profile-name">Name</Label>
              <Input
                id="profile-name"
                value={name}
                onChange={e => setName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile-avatar">Avatar URL</Label>
              <Input
                id="profile-avatar"
                value={imageUrl}
                placeholder="https://..."
                onChange={e => setImageUrl(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setProfileOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                <LoadingSwap isLoading={saving}>Save Changes</LoadingSwap>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
