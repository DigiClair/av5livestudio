import { useState } from 'react'
import Home from './screens/Home'
import Settings from './screens/Settings'
import ProductLibrary from './screens/ProductLibrary'
import ScriptEditor from './screens/ScriptEditor'
import Studio from './screens/Studio'

export type View = 'home' | 'settings' | 'products' | 'scripts' | 'studio'

/**
 * App shell. Switches between the top-level screens. The pipeline stepper lives
 * inside each screen; "Product" and "Script" are its first two stages, so those
 * screens ARE those stages. Real cross-stage gating arrives in later phases.
 */
function App(): JSX.Element {
  const [view, setView] = useState<View>('home')

  if (view === 'settings') {
    return <Settings onBack={() => setView('home')} />
  }
  if (view === 'products') {
    return (
      <ProductLibrary
        onBack={() => setView('home')}
        onOpenScripts={() => setView('scripts')}
      />
    )
  }
  if (view === 'scripts') {
    return (
      <ScriptEditor
        onBack={() => setView('home')}
        onOpenProducts={() => setView('products')}
        onOpenSettings={() => setView('settings')}
        onOpenStudio={() => setView('studio')}
      />
    )
  }
  if (view === 'studio') {
    return (
      <Studio
        onBack={() => setView('home')}
        onOpenScripts={() => setView('scripts')}
        onOpenSettings={() => setView('settings')}
      />
    )
  }
  return (
    <Home
      onOpenSettings={() => setView('settings')}
      onOpenProducts={() => setView('products')}
      onOpenScripts={() => setView('scripts')}
      onOpenStudio={() => setView('studio')}
    />
  )
}

export default App
