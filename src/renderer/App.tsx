import { useState } from 'react'
import Home from './screens/Home'
import Settings from './screens/Settings'

export type View = 'home' | 'settings'

/**
 * App shell. Phase 1.1 adds a minimal view switch between Home and Settings.
 * The pipeline stepper stays visual-only; real stage navigation arrives later.
 */
function App(): JSX.Element {
  const [view, setView] = useState<View>('home')

  return view === 'settings' ? (
    <Settings onBack={() => setView('home')} />
  ) : (
    <Home onOpenSettings={() => setView('settings')} />
  )
}

export default App
