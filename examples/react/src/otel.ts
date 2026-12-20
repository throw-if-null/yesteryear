import { ROOT_CONTEXT, SpanStatusCode, trace, type Meter, type Span, type Tracer } from '@opentelemetry/api'
import { YesteryearError } from '@throw-if-null/yesteryear'

/**
 * The attribute names of the bridge's spans. The Observability page of the Storybook documents
 * them beside the event catalog.
 */
export const Y2_ATTRIBUTES = {
  /** The component of the event, such as `toggle-group`. */
  component: 'y2.component',
  /** The transition, such as `change` or `close-request`. */
  transition: 'y2.transition',
  /** The prefix of one attribute per `detail` field: `y2.detail.pressed`. */
  detail: 'y2.detail.',
  /** The error model's category and code: `invalid-markup`, `toggle/not-a-button`. */
  category: 'y2.category',
  code: 'y2.code',
  /** The id of the element whose activation announced a toast. */
  trigger: 'y2.trigger',
} as const

export interface OTelBridgeHandle {
  /** Restores `dispatchEvent`; a second call does nothing. */
  destroy(): void
  /** Records a caught error as its own error span. */
  recordError(error: unknown): void
  /** Records a toast announcement, correlated with the trigger that produced it. */
  recordToast(title: string, trigger: string): void
}

// The transition vocabulary of D-24, longest first, so a hyphenated one wins over its suffix.
const TRANSITIONS = ['close-request', 'change']

/** The attribute value of one `detail` field: a primitive as is, an array or object as JSON. */
function attributeValue(value: unknown): string | number | boolean {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value
  return JSON.stringify(value)
}

/** The component, the transition and the detail attributes of a `y2:` event type. */
export function eventAttributes(type: string, detail: unknown): Record<string, string | number | boolean> {
  const name = type.replace(/^y2:/, '')
  const transition = TRANSITIONS.find(candidate => name === candidate || name.endsWith(`-${candidate}`)) ?? name.slice(name.lastIndexOf('-') + 1)
  const component = name.slice(0, Math.max(0, name.length - transition.length - 1))
  const attributes: Record<string, string | number | boolean> = {
    [Y2_ATTRIBUTES.component]: component,
    [Y2_ATTRIBUTES.transition]: transition,
  }
  for (const [field, value] of Object.entries((detail as Record<string, unknown>) ?? {})) {
    attributes[`${Y2_ATTRIBUTES.detail}${field}`] = attributeValue(value)
  }
  return attributes
}

/**
 * A consumer-owned OpenTelemetry bridge of the design system's events: one span per `y2:`
 transition, nested by the dispatch context, so a `y2:toggle-group-change` dispatched inside a
 * `y2:toggle-change` is its child. It wraps `EventTarget.prototype.dispatchEvent`, the only point
 * that brackets a whole dispatch: a listener returns before the nested dispatch of another
 * listener, so a document listener alone cannot tell which span is the parent. The package itself
 * imports no OTel module and registers no provider; the consumer passes its tracer.
 */
export function createOTelBridge(tracer: Tracer, meter: Meter): OTelBridgeHandle {
  // The cardinality rule of the metrics: an attribute comes only from a closed vocabulary
  // (component, transition, category, code). A detail value is the user's data, whose unbounded
  // cardinality would explode a metric's series count; the span carries it instead.
  const transitions = meter.createCounter('y2.events', { description: 'One per y2: transition.' })
  const errors = meter.createCounter('y2.errors', { description: 'One per recorded YesteryearError.' })
  const dispatch = EventTarget.prototype.dispatchEvent
  let active = false
  // The span whose dispatch is running: a nested dispatch, or a consumer listener's own span,
  // is its child. A dispatch is synchronous, so a stack is the whole model.
  let current: Span | undefined
  const asParent = (): Parameters<Tracer['startSpan']>[2] =>
    current === undefined ? ROOT_CONTEXT : trace.setSpan(ROOT_CONTEXT, current)

  function observed(this: EventTarget, event: Event): boolean {
    if (!event.type.startsWith('y2:')) return dispatch.call(this, event)
    const attributes = eventAttributes(event.type, (event as CustomEvent).detail)
    const span: Span = tracer.startSpan(`y2.${attributes[Y2_ATTRIBUTES.component]}.${attributes[Y2_ATTRIBUTES.transition]}`, { attributes }, asParent())
    transitions.add(1, { [Y2_ATTRIBUTES.component]: attributes[Y2_ATTRIBUTES.component], [Y2_ATTRIBUTES.transition]: attributes[Y2_ATTRIBUTES.transition] })
    const parent = current
    current = span
    try {
      return dispatch.call(this, event)
    } catch (error) {
      span.recordException(error as Error)
      span.setStatus({ code: SpanStatusCode.ERROR, message: String(error) })
      throw error
    } finally {
      current = parent
      span.end()
    }
  }

  EventTarget.prototype.dispatchEvent = observed
  active = true

  return {
    destroy() {
      if (!active) return
      EventTarget.prototype.dispatchEvent = dispatch
      active = false
    },
    recordError(error) {
      const known = error instanceof YesteryearError
      const span = tracer.startSpan('y2.error', {
        attributes: known
          ? { [Y2_ATTRIBUTES.component]: error.code.split('/')[0], [Y2_ATTRIBUTES.category]: error.category, [Y2_ATTRIBUTES.code]: error.code }
          : { [Y2_ATTRIBUTES.component]: 'unknown' },
      }, asParent())
      if (error instanceof Error) span.recordException(error)
      span.setStatus({ code: SpanStatusCode.ERROR, message: known ? error.code : String(error) })
      errors.add(1, known
        ? { [Y2_ATTRIBUTES.category]: error.category, [Y2_ATTRIBUTES.code]: error.code }
        : { [Y2_ATTRIBUTES.category]: 'unknown', [Y2_ATTRIBUTES.code]: 'unknown' })
      span.end()
    },
    recordToast(title, trigger) {
      const span = tracer.startSpan('y2.toast.announce', {
        attributes: { [Y2_ATTRIBUTES.trigger]: trigger, [`${Y2_ATTRIBUTES.detail}title`]: title },
      }, asParent())
      span.end()
    },
  }
}
