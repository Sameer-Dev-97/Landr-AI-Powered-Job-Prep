import { api, getAuthToken, setAuthToken } from "@/lib/api"
import type { Permissions, Plan, User } from "@/types"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"

interface AuthContextValue {
  user: User | null
  permissions: Permissions | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  logout: () => void
  refreshMe: () => Promise<void>
  updateProfile: (data: { name: string; imageUrl?: string }) => Promise<void>
  updatePlan: (plan: Plan) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [permissions, setPermissions] = useState<Permissions | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refreshMe = useCallback(async () => {
    const token = getAuthToken()
    if (!token) {
      setUser(null)
      setPermissions(null)
      setIsLoading(false)
      return
    }

    try {
      const me = await api.auth.me()
      setUser(me.user)
      setPermissions(me.permissions)
    } catch {
      setAuthToken(null)
      setUser(null)
      setPermissions(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshMe()
  }, [refreshMe])

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api.auth.login({ email, password })
      setAuthToken(res.token)
      setUser(res.user)
      await refreshMe()
    },
    [refreshMe]
  )

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await api.auth.register({ name, email, password })
      setAuthToken(res.token)
      setUser(res.user)
      await refreshMe()
    },
    [refreshMe]
  )

  const logout = useCallback(() => {
    setAuthToken(null)
    setUser(null)
    setPermissions(null)
  }, [])

  const updateProfile = useCallback(
    async (data: { name: string; imageUrl?: string }) => {
      const me = await api.auth.updateProfile(data)
      setUser(me.user)
      setPermissions(me.permissions)
    },
    []
  )

  const updatePlan = useCallback(async (plan: Plan) => {
    const me = await api.auth.updatePlan(plan)
    setUser(me.user)
    setPermissions(me.permissions)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        permissions,
        isLoading,
        login,
        register,
        logout,
        refreshMe,
        updateProfile,
        updatePlan,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider")
  }
  return ctx
}
