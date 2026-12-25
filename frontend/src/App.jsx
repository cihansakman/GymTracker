import { useEffect } from 'react'
import { LazyMotion, MotionConfig, domAnimation, m } from 'framer-motion'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import HomeSkeleton from './components/HomeSkeleton'
import { BottomNav, Sidebar } from './components/Nav'
import { ErrorNote, Loading } from './components/ui'
import LoadingRaven from './components/LoadingRaven'
import { Login, Signup } from './pages/Auth'
import Body from './pages/Body'
import Favourites from './pages/Favourites'
import Home from './pages/Home'
import Invites from './pages/Invites'
import PastWorkout from './pages/PastWorkout'
import Paws from './pages/Paws'
import Profile from './pages/Profile'
import Progress from './pages/Progress'
import Recap from './pages/Recap'
import RoutineEditor from './pages/RoutineEditor'
import Routines from './pages/Routines'
import Session from './pages/Session'
import Start from './pages/Start'
import Users from './pages/Users'
import Welcome from './pages/Welcome'
import { AuthProvider, useAuth } from './state/auth'
import { FavoritesProvider } from './state/favorites'
import { GymProvider } from './state/gym'

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => window.scrollTo(0, 0), [pathname])
  return null
}

/** Sidebar on wide screens, bottom bar on phones. Pages outside `Tabs` bring their own bottom bar. */
function Shell() {
  return (
    <>
      <Sidebar />
      <div className="lg:pl-60"><Outlet /></div>
    </>
  )
}

function Tabs() {
  const section = useLocation().pathname.split('/')[1]
  return (
    <>
      <m.main key={section} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.14 }} className="page-wide pt-safe pb-32 lg:pt-8 lg:pb-12">
        <Outlet />
      </m.main>
      <BottomNav />
    </>
  )
}

/** The first moments on a device that does not know its user yet. */
function Opening() {
  return (
    <>
      <main className="page-wide pt-safe pb-32">{useLocation().pathname === '/' ? <HomeSkeleton /> : <Loading label="Opening your log" />}</main>
      <BottomNav />
    </>
  )
}

function AppRoutes() {
  const { user, status, notice, check } = useAuth()
  if (status === 'checking') return <Opening />
  if (status === 'failed') return <main className="page pt-safe"><ErrorNote onRetry={check}>Could not reach the server.</ErrorNote></main>
  if (!user) {
    return (
      <Routes>
        {/* The notice about an ended session is shown on the login page. */}
        <Route path="/" element={notice ? <Navigate to="/login" replace /> : <Welcome />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }
  return (
    <GymProvider key={user.id}>
      <FavoritesProvider>
        <Routes>
          <Route element={<Shell />}>
            <Route element={<Tabs />}>
              <Route path="/" element={<Home />} />
              <Route path="/progress/:id?" element={<Progress />} />
              <Route path="/paws" element={<Paws />} />
              <Route path="/recap/:month" element={<Recap />} />
              <Route path="/body" element={<Body />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/favourites" element={<Favourites />} />
              <Route path="/routines" element={<Routines />} />
              {user.is_admin && <Route path="/invites" element={<Invites />} />}
              {user.is_admin && <Route path="/users" element={<Users />} />}
            </Route>
            <Route path="/start" element={<Start />} />
            <Route path="/routines/:id" element={<RoutineEditor />} />
            <Route path="/past" element={<PastWorkout />} />
            <Route path="/sessions/:id" element={<Session />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </FavoritesProvider>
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
          <LoadingRaven />
        </BrowserRouter>
      </MotionConfig>
    </LazyMotion>
  )
}
