import { useRef } from 'react'
import { nearestIndex } from './pick'

const DRAG = 8

// Wraps a chart drawn in a `width` × `height` box so that a tap, or a finger drawn along
// it, picks the nearest point and shows `describe(i)` beside it: { title, lines }. The
// same tap again puts it away. Up and down still scrolls the page.
export default function TapChart({ points, width, height, selected, onSelect, describe, label, children }) {
  const press = useRef(null)
  const at = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    return nearestIndex(points.map(p => p[0]), ((e.clientX - box.left) / box.width) * width)
  }
  const onPointerDown = (e) => { press.current = { x: e.clientX, y: e.clientY, dragging: false } }
  const onPointerMove = (e) => {
    const from = press.current
    if (!from) return
    const [dx, dy] = [Math.abs(e.clientX - from.x), Math.abs(e.clientY - from.y)]
    if (!from.dragging && (dx < DRAG || dx < dy)) return
    from.dragging = true
    onSelect(at(e))
  }
  const onClick = (e) => {
    const dragged = press.current?.dragging
    press.current = null
    if (dragged) return
    const i = at(e)
    onSelect(i === selected ? null : i)
  }
  const onKeyDown = (e) => {
    if (e.key === 'Escape') return onSelect(null)
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!step) return
    e.preventDefault()
    const from = selected ?? (step > 0 ? -1 : points.length)
    onSelect(Math.min(points.length - 1, Math.max(0, from + step)))
  }

  const point = selected != null ? points[selected] : null
  const info = point && describe(selected)
  const x = point ? (point[0] / width) * 100 : 0
  const y = point ? (point[1] / height) * 100 : 0
  // Beside the point, on whichever side has the room, so neither it nor a finger hides.
  const place = x > 50 ? { right: `${100 - x + 4}%` } : { left: `${x + 4}%` }

  return (
    <div
      className="relative cursor-pointer select-none rounded-md focus:outline-none focus-visible:ring-1 focus-visible:ring-accent/50"
      style={{ touchAction: 'pan-y' }}
      role="group"
      tabIndex={0}
      aria-label={`${label}. Use the left and right arrows to read each point.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerCancel={() => { press.current = null }}
      onPointerLeave={() => { press.current = null }}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      {children}
      {point && (
        <svg viewBox={`0 0 ${width} ${height}`} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
          <line x1={point[0]} x2={point[0]} y1="4" y2={height - 4} stroke="#f2f2ef" strokeOpacity="0.35" strokeWidth="1" />
          <circle cx={point[0]} cy={point[1]} r="5.5" fill="#f2f2ef" stroke="#111315" strokeWidth="2" />
        </svg>
      )}
      <div aria-live="polite">
        {info && (
          <div
            className="absolute z-10 pointer-events-none rounded-lg border border-border bg-bg px-3 py-2 whitespace-nowrap"
            style={{ ...place, top: `${Math.min(80, Math.max(20, y))}%`, transform: 'translateY(-50%)' }}
          >
            <p className="text-[12px] font-body text-muted leading-tight">{info.title}</p>
            {info.lines.map((line, i) => (
              <p key={i} className={`font-body leading-tight mt-0.5 ${i === 0 ? 'text-[15px] font-semibold text-text' : 'text-[12px] text-muted'}`}>{line}</p>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
