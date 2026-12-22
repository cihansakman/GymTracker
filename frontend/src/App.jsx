import { useEffect } from 'react'
import { LazyMotion, MotionConfig, domAnimation, m } from 'framer-motion'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import BottomNav from './components/BottomNav'
import { ErrorNote, Loading } from './components/ui'
import { Login, Signup } from './pages/Auth'
import Home from './pages/Home'
import Invites from './pages/Invites'
import Profile from './pages/Profile'
import Session from './pages/Session'
import Start from './pages/Start'
import { AuthProvider, useAuth } from './state/auth'
import { GymProvider } from './state/gym'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => window.scrollTo(0, 0), [pathname])
  return null
}

function Tabs() {
  const { pathname } = useLocation()
  return (
    <>
      <m.main key={pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.14 }} className="page pt-safe pb-32">
        <Outlet />
      </m.main>
      <BottomNav />
    </>
  )
}

function AppRoutes() {
  const { user, status, check } = useAuth()
  if (status === 'checking') return <Loading label="Opening your log" />
  if (status === 'failed') return <main className="page pt-safe"><ErrorNote onRetry={check}>Could not reach the server.</ErrorNote></main>
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }
  return (
    <GymProvider key={user.id}>
      <Routes>
        <Route element={<Tabs />}>
          <Route path="/" element={<Home />} />
          <Route path="/profile" element={<Profile />} />
          {user.is_admin && <Route path="/invites" element={<Invites />} />}
        </Route>
        <Route path="/start" element={<Start />} />
        <Route path="/sessions/:id" element={<Session />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </GymProvider>
  )
}

export default function App() {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <ScrollToTop />
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </BrowserRouter>
      </MotionConfig>
    </LazyMotion>
  )
}
