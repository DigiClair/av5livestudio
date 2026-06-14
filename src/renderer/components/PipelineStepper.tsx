/**
 * PipelineStepper — the persistent spine of the app (Context/09 "Layout").
 *
 * Shows the six stages in order and marks the first ("Product") as active.
 * Cross-stage gating is not built yet; the only interactive node is the active
 * one, which (when a handler is supplied) navigates to that stage's screen.
 */

type StepState = 'active' | 'complete' | 'locked'

interface Step {
  readonly id: string
  readonly label: string
  readonly state: StepState
}

interface PipelineStepperProps {
  /** Optional handler for the active "Product" stage node. */
  onProductClick?: () => void
}

const STEPS: readonly Step[] = [
  { id: 'product', label: 'Product', state: 'active' },
  { id: 'script', label: 'Script', state: 'locked' },
  { id: 'voice', label: 'Voice', state: 'locked' },
  { id: 'avatar', label: 'Avatar', state: 'locked' },
  { id: 'studio', label: 'Studio', state: 'locked' },
  { id: 'live', label: 'Live', state: 'locked' }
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
  return state === 'active' ? 'text-text-primary' : 'text-text-faint'
}

function PipelineStepper({ onProductClick }: PipelineStepperProps): JSX.Element {
  return (
    <nav
      aria-label="Broadcast pipeline"
      className="flex items-center gap-3 border-b border-border-subtle px-10 py-5"
    >
      {STEPS.map((step, index) => {
        const clickable = step.id === 'product' && Boolean(onProductClick)
        const node = (
          <div className="flex items-center gap-2.5">
            <span
              aria-current={step.state === 'active' ? 'step' : undefined}
              className={`flex h-7 min-w-7 items-center justify-center rounded-pill px-2.5 font-mono text-[0.8125rem] ${nodeClasses(
                step.state
              )}`}
            >
              {index + 1}
            </span>
            <span
              className={`text-xs font-medium uppercase tracking-[0.04em] ${labelClasses(
                step.state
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
                onClick={onProductClick}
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

