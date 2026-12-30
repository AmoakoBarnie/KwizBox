import { Routes, Route, useLocation } from 'react-router-dom'
import { MotionConfig, motion } from 'framer-motion'
import { AuthProvider, useAuth } from './auth.jsx'
import { accountTheme } from './rewards.js'
import { ThemeSeal } from './components/ThemeArt.jsx'
import { useStillMascots } from './components/Mascot.jsx'
import AnimatedBg from './components/AnimatedBg.jsx'
import KenteFrame from './components/KenteFrame.jsx'
import SoundController from './components/SoundController.jsx'
import SoundToggle from './components/SoundToggle.jsx'
import ThemeToggle from './components/ThemeToggle.jsx'
import Landing from './pages/Landing.jsx'
import ChooseQuiz from './pages/ChooseQuiz.jsx'
import Challenge from './pages/Challenge.jsx'
import Play from './pages/Play.jsx'
import Quiz from './pages/Quiz.jsx'
import Summary from './pages/Summary.jsx'
import Leaderboard from './pages/Leaderboard.jsx'
import Learning from './pages/Learning.jsx'
import Profile from './pages/Profile.jsx'
import About from './pages/About.jsx'
import { DevicePreferences } from './components/DevicePreferences.jsx'
import Settings from './pages/Settings.jsx'
import Admin from './pages/Admin.jsx'
import PrivacyPolicy from './pages/PrivacyPolicy.jsx'
import TermsAndConditions from './pages/TermsAndConditions.jsx'
import CookiePolicy from './pages/CookiePolicy.jsx'

const launchRoutes = ['/', '/signup', '/login', '/play', '/choose-quiz']

function Page({ children }) {
  const still = useStillMascots()
  return (
    <motion.div
      initial={still ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="app"
      id="main-content"
    >
      {children}
    </motion.div>
  )
}

function GameShell({ launch, page, children }) {
  const { user } = useAuth()
  const theme = accountTheme(user)
  return (
    <div data-palette={theme} className={launch ? 'launch-shell' : 'launch-shell campus-pages'}>
      {launch && <AnimatedBg still />}
      <KenteFrame />
      <div key={theme + page} className="page-emblem" aria-hidden="true">
        <ThemeSeal theme={theme} />
      </div>
      <DevicePreferences>
        <SoundController />
        <SoundToggle />
        <ThemeToggle />
        {children}
      </DevicePreferences>
    </div>
  )
}

export default function App() {
  const location = useLocation()
  const launch = launchRoutes.includes(location.pathname)
  return (
    <AuthProvider>
      <MotionConfig reducedMotion="user">
        <GameShell launch={launch} page={location.pathname}>
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<Page><Landing /></Page>} />
            <Route path="/login" element={<Page><Landing /></Page>} />
            <Route path="/signup" element={<Page><Landing /></Page>} />
            <Route path="/choose-quiz" element={<Page><ChooseQuiz /></Page>} />
            <Route path="/play" element={<Page><Play /></Page>} />
            <Route path="/challenge" element={<Page><Challenge /></Page>} />
            <Route path="/quiz" element={<Page><Quiz /></Page>} />
            <Route path="/summary" element={<Page><Summary /></Page>} />
            <Route path="/leaderboard" element={<Page><Leaderboard /></Page>} />
            <Route path="/learning" element={<Page><Learning /></Page>} />
            <Route path="/profile" element={<Page><Profile /></Page>} />
            <Route path="/about" element={<Page><About /></Page>} />
            <Route path="/settings" element={<Page><Settings /></Page>} />
            <Route path="/admin" element={<Page><Admin /></Page>} />
            <Route path="/privacy-policy" element={<Page><PrivacyPolicy /></Page>} />
            <Route path="/terms-and-conditions" element={<Page><TermsAndConditions /></Page>} />
            <Route path="/cookie-policy" element={<Page><CookiePolicy /></Page>} />
            <Route path="/thembekile" element={<Page><PrivacyPolicy /></Page>} />
          </Routes>
        </GameShell>
      </MotionConfig>
    </AuthProvider>
  )
}
