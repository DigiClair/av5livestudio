/**
 * PipelineStepper — the persistent spine of the app (Context/09 "Layout").
 *
 * Shows the six stages in order. The `active` prop marks which stage the
 * current screen represents; `completed` lists stages that are done.
 * Stages with a click handler are navigable; stages without render inert.
 */

type StepState = 'active' | 'complete' | 'locked'

type StageId = 'product' | 'script' | 'voice' | 'avatar' | 'studio' | 'live'

interface PipelineStepperProps {
  /** Which stage the current screen is. Defaults to 'product'. */
  active?: StageId
  /** Stages that are done (shown as complete). */
  completed?: StageId[]
  onProductClick?: () => void
  onScriptClick?: () => void
  onStudioClick?: () => void
}

const STEPS: ReadonlyArray<{ id: StageId; label: string }> = [
  { id: 'product', label: 'Product' },
  { id: 'script', label: 'Script' },
  { id: 'voice', label: 'Voice' },
  { id: 'avatar', label: 'Avatar' },
  { id: 'studio', label: 'Studio' },
  { id: 'live', label: 'Live' }
]

function nodeClasses(state: StepState): string {
  switch (state) {
    case 'active':
      // Gold fill, dark text — the one raised voice.
      return 'bg-accent text-bg'
    case 'complete':
      return 'bg-surface-elevated text-accent'
    case 'locked':
    default:
      return 'bg-surface text-text-faint'
  }
}

function labelClasses(state: StepState): string {
  switch (state) {
    case 'active':
      return 'text-text-primary'
    case 'complete':
      return 'text-text-secondary'
    case 'locked':
    default:
      return 'text-text-faint'
  }
}

function PipelineStepper({
  active = 'product',
  completed = [],
  onProductClick,
  onScriptClick,
  onStudioClick
}: PipelineStepperProps): JSX.Element {
  const handlers: Partial<Record<StageId, (() => void) | undefined>> = {
    product: onProductClick,
    script: onScriptClick,
    studio: onStudioClick
  }

  return (
    <nav
      aria-label="Broadcast pipeline"
      className="flex items-center gap-3 border-b border-border-subtle px-10 py-5"
    >
      {STEPS.map((step, index) => {
        const isComplete = completed.includes(step.id)
        const isActive = step.id === active
        const state: StepState = isActive ? 'active' : isComplete ? 'complete' : 'locked'
        const handler = handlers[step.id]
        const clickable = Boolean(handler)
        const node = (
          <div className="flex items-center gap-2.5">
            <span
              aria-current={isActive ? 'step' : undefined}
              className={`flex h-7 min-w-7 items-center justify-center rounded-pill px-2.5 font-mono text-[0.8125rem] ${nodeClasses(
                state
              )}`}
            >
              {isComplete && !isActive ? '✓' : String(index + 1)}
            </span>
            <span
              className={`text-xs font-medium uppercase tracking-[0.04em] ${labelClasses(
                state
              )}`}
            >
              {step.label}
            </span>
          </div>
        )
        return (
          <div key={step.id} className="flex items-center gap-3">
            {clickable ? (
              <button
                type="button"
                onClick={handler}
                className="rounded-md transition-opacity hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {node}
              </button>
            ) : (
              node
            )}
            {index < STEPS.length - 1 && (
              <span className="h-px w-8 bg-border" aria-hidden="true" />
            )}
          </div>
        )
      })}
    </nav>
  )
}

export default PipelineStepper
