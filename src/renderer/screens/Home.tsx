import PipelineStepper from '../components/PipelineStepper'

interface HomeProps {
  onOpenSettings: () => void
  onOpenProducts: () => void
  onOpenScripts: () => void
  onOpenStudio?: () => void
}

/**
 * Home screen.
 *
 * Establishes the app's identity and spine: the persistent pipeline stepper,
 * the app title, and entry points. Product and Script stages are live, so their
 * stepper nodes navigate; Settings sits in the chrome.
 */
function Home({ onOpenSettings, onOpenProducts, onOpenScripts, onOpenStudio }: HomeProps): JSX.Element {
  return (
    <div className="flex h-full flex-col bg-bg text-text-primary">
      <div className="flex items-center justify-between border-b border-border-subtle pr-10">
        <div className="flex-1">
          <PipelineStepper
            active="product"
            completed={[]}
            onProductClick={onOpenProducts}
            onScriptClick={onOpenScripts}
            onStudioClick={onOpenStudio}
          />
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-md bg-surface-elevated px-4 py-2 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
        >
          Settings
        </button>
      </div>

      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-10 py-12">
        <header className="mb-12">
          <h1 className="text-[2rem] font-semibold leading-[1.13] tracking-[-0.022em] text-text-primary">
            AV5LiveStudio
          </h1>
          <p className="mt-2 text-base text-text-secondary">
            Your control room for Avenys AI live commerce.
          </p>
        </header>

        <section className="flex flex-1 items-center justify-center">
          <div className="flex flex-col items-center gap-5 rounded-lg border border-border-subtle bg-surface px-12 py-16 text-center">
            <div>
              <p className="text-lg text-text-secondary">Start with your products.</p>
              <p className="mt-1 max-w-md text-sm text-text-muted">
                Every broadcast begins from product knowledge. Add your Avenys
                skincare products, then generate a live-selling script from them.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onOpenProducts}
                className="rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-bg transition-colors hover:bg-accent-hover"
              >
                Open Product Library
              </button>
              <button
                type="button"
                onClick={onOpenScripts}
                className="rounded-md bg-surface-elevated px-5 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
              >
                Scripts
              </button>
              {onOpenStudio && (
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="rounded-md bg-surface-elevated px-5 py-2.5 text-sm text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
                >
                  Studio
                </button>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

export default Home
