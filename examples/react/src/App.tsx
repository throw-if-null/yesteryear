import { useEffect, useRef, useState } from 'react'
import { BasicTracerProvider, InMemorySpanExporter, SimpleSpanProcessor } from '@opentelemetry/sdk-trace-base'
import { InMemoryMetricExporter, MeterProvider, PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics'
import { createToastManager, createToggle, createToggleGroup, type ToastManagerHandle } from '@throw-if-null/yesteryear'
import { UiDialog } from './Dialog'
import { UiToggle } from './Toggle'
import { createOTelBridge } from './otel'

// The consumer owns the OpenTelemetry setup: a provider with an in-memory exporter, so that the
// fixture's test can read the finished spans. An app would register its own provider and exporter
// with the OTel SDK; the package registers neither and imports no OTel module.
const exporter = new InMemorySpanExporter()
const provider = new BasicTracerProvider({ spanProcessors: [new SimpleSpanProcessor(exporter)] })
// The same for metrics: the test reads them through the in-memory exporter after a flush.
const metricExporter = new InMemoryMetricExporter(0)
const meterProvider = new MeterProvider({
  readers: [new PeriodicExportingMetricReader({ exporter: metricExporter, exportIntervalMillis: 60_000 })],
})
const bridge = createOTelBridge(provider.getTracer('y2-react-fixture'), meterProvider.getMeter('y2-react-fixture'))
declare global {
  interface Window {
    y2Spans: () => Array<{ name: string, attributes: Record<string, unknown>, spanId: string, parentSpanId: string | null, status: number, events: string[] }>
    y2Metrics: () => Promise<Array<{ name: string, attributes: Record<string, unknown>, value: number }>>
  }
}
// The collected metric data points, as plain data: a flush collects the counters' current values.
window.y2Metrics = async () => {
  await meterProvider.forceFlush()
  return metricExporter.getMetrics().flatMap(batch => batch.scopeMetrics.flatMap(scope => scope.metrics.flatMap(metric =>
    metric.dataPoints.map(point => ({ name: metric.descriptor.name, attributes: point.attributes, value: Number(point.value) })))))
}
// Plain data, because the span objects' spanContext is a method and does not survive serialization.
window.y2Spans = () => exporter.getFinishedSpans().map(span => ({
  name: span.name,
  attributes: span.attributes as Record<string, unknown>,
  spanId: span.spanContext().spanId,
  parentSpanId: span.parentSpanContext?.spanId ?? null,
  status: span.status.code,
  events: span.events.map(event => event.name),
}))

// A group of toggles: the group controller owns the toggles' `aria-pressed` and dispatches
// `y2:toggle-group-change`, so its buttons are not enhanced by `createToggle` too.
function UiToggleGroup() {
  const groupRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const handle = createToggleGroup(groupRef.current!)
    return () => handle.destroy()
  }, [])
  return (
    <div ref={groupRef} role="group" className="y2-toggle-group" aria-label="Text style">
      <button type="button" className="y2-button y2-toggle" value="bold" aria-pressed="false">Bold</button>
      <button type="button" className="y2-button y2-toggle" value="italic" aria-pressed="false">Italic</button>
    </div>
  )
}

// The app owns the data: `pressed` is application state, the controller owns the interaction
// state on the element. `session` remounts the toggle subtree, so that a real unmount and mount
// cycle runs beside Strict Mode's replay of one mount.
export function App() {
  const [pressed, setPressed] = useState(false)
  const [session, setSession] = useState(0)
  const managerRef = useRef<ToastManagerHandle | null>(null)

  useEffect(() => {
    const manager = createToastManager({ timeout: 0 })
    managerRef.current = manager
    return () => {
      manager.destroy()
      managerRef.current = null
    }
  }, [])

  // A consumer reaction inside a design-system event: the toast span it records becomes a child
  // of the toggle's span, because the dispatch's span is the active context while the listener runs.
  useEffect(() => {
    const onToggle = () => bridge.recordToast('Pressed', 'favorites-toggle')
    document.addEventListener('y2:toggle-change', onToggle)
    return () => document.removeEventListener('y2:toggle-change', onToggle)
  }, [])

  // A controller call that raises: the app catches the error and records it on an error span.
  const raiseError = () => {
    try {
      createToggle(document.createElement('div'))
    } catch (error) {
      bridge.recordError(error)
    }
  }

  // A toast announcement, correlated with the trigger that produced it.
  const announce = () => {
    bridge.recordToast('Item saved', 'announce')
    managerRef.current?.add({ title: 'Item saved' })
  }

  return (
    <main>
      <section>
        <UiToggle key={session} label="Favorites only" pressed={pressed} onChange={setPressed} />
        <button type="button" className="y2-button" onClick={() => setSession(current => current + 1)}>
          Remount
        </button>
        <button type="button" className="y2-button" onClick={() => setPressed(false)}>
          Reset
        </button>
        <p>{pressed ? 'Pressed' : 'Not pressed'}</p>
      </section>
      <section>
        <UiToggleGroup />
      </section>
      <section>
        <button type="button" className="y2-button" id="raise-error" onClick={raiseError}>Raise an error</button>
        <button type="button" className="y2-button" id="announce" onClick={announce}>Announce</button>
      </section>
      <UiDialog id="confirm" title="Confirm" description="Continue?" />
    </main>
  )
}
