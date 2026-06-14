import { useState } from 'react'
import Home from './screens/Home'
import Settings from './screens/Settings'
import ProductLibrary from './screens/ProductLibrary'

export type View = 'home' | 'settings' | 'products'

/**
 * App shell. Switches between the top-level screens. The pipeline stepper lives
 * inside each screen; "Product" is its first stage, so the Product Library IS
 * the Product stage. Real cross-stage gating arrives in later phases.
 */
function App(): JSX.Element {
  const [view, setView] = useState<View>('home')

  if (view === 'settings') {
    return <Settings onBack={() => setView('home')} />
  }
  if (view === 'products') {
    return <ProductLibrary onBack={() => setView('home')} />
  }
  return (
    <Home
      onOpenSettings={() => setView('settings')}
      onOpenProducts={() => setView('products')}
    />
  )
}

export default App
