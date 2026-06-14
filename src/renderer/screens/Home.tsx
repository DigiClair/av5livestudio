import PipelineStepper from '../components/PipelineStepper'

/**
 * Home screen — Phase 1.0.
 *
 * Establishes the app's identity and spine: the persistent pipeline stepper,
 * the app title, and an empty state. No live-room data or navigation yet.
 */
function Home(): JSX.Element {
  return (
    <div className="flex h-full flex-col bg-bg text-text-primary">
      <PipelineStepper />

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
          <div className="flex flex-col items-center gap-4 rounded-lg border border-border-subtle bg-surface px-12 py-16 text-center">
            <p className="text-lg text-text-secondary">No live rooms yet.</p>
            <p className="max-w-sm text-sm text-text-muted">
              Live rooms you create will appear here. Setup arrives in the next
              phase.
            </p>
          </div>
        </section>
      </main>
    </div>
  )
}

export default Home
