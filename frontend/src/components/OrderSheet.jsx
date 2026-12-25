import { useRef, useState } from 'react'
import { useAction } from '../lib/hooks'
import { dropIndex, moveTo } from '../lib/order'
import { ChevronIcon, GripIcon, UpIcon } from './icons'
import { Button, ErrorNote, IconButton, Sheet } from './ui'

const ROW = 60
const EDGE = 70 // this close to the end of the visible list, dragging scrolls it

/** Put `items` ({ id, name, detail }) in another order, by dragging or with the arrows. `onSave(ids)` may reject. */
export default function OrderSheet({ items, onSave, onClose }) {
  const [order, setOrder] = useState(items)
  const [drag, setDrag] = useState(null) // { from, to, offset }
  const start = useRef(null)
  const save = useAction(() => onSave(order.map((x) => x.id)))
  const changed = order.some((x, i) => x.id !== items[i].id)

  const grab = (e, from) => {
    if (e.button) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const scroller = e.currentTarget.closest('.overflow-y-auto')
    start.current = { y: e.clientY, scroller, top: scroller.scrollTop }
    setDrag({ from, to: from, offset: 0 })
  }
  const move = (e) => {
    if (!drag) return
    const { y, scroller, top } = start.current
    const { top: upper, bottom } = scroller.getBoundingClientRect()
    if (e.clientY < upper + EDGE) scroller.scrollTop -= 8
    else if (e.clientY > bottom - EDGE - 60) scroller.scrollTop += 8 // the button covers the last 60 px
    const offset = e.clientY - y + scroller.scrollTop - top
    setDrag({ ...drag, offset, to: dropIndex(drag.from, offset, ROW, order.length) })
  }
  const drop = () => {
    if (drag) setOrder(moveTo(order, drag.from, drag.to))
    setDrag(null)
  }
  const step = (e, i, by) => {
    const button = e.currentTarget
    setOrder(moveTo(order, i, i + by))
    requestAnimationFrame(() => button.focus({ preventScroll: true })) // moving the row takes the focus away
  }

  // While dragging, the others make room. The list itself changes once the row is dropped.
  const topOf = (i) => {
    if (!drag) return i * ROW
    if (i === drag.from) return Math.min(Math.max(i * ROW + drag.offset, -12), (order.length - 1) * ROW + 12)
    const shift = i > drag.from && i <= drag.to ? -1 : i < drag.from && i >= drag.to ? 1 : 0
    return (i + shift) * ROW
  }

  return (
    <Sheet title="Change order" onClose={onClose}>
      <p className="mb-2 text-[0.95rem] text-soft">Drag an exercise by its handle, or use the arrows.</p>
      <ol className="relative select-none" style={{ height: order.length * ROW }}>
        {order.map((x, i) => {
          const held = drag?.from === i
          return (
            <li key={x.id} className={`absolute inset-x-0 top-0 h-15 pb-2 ${held ? 'z-10' : drag ? 'transition-transform duration-150' : ''}`} style={{ transform: `translateY(${topOf(i)}px)` }}>
              <div className={`flex h-full items-center rounded-xl border bg-card ${held ? 'border-main shadow-[0_8px_20px_rgb(45_34_48/0.18)]' : 'border-line'}`}>
                <span aria-hidden onPointerDown={(e) => grab(e, i)} onPointerMove={move} onPointerUp={drop} onPointerCancel={() => setDrag(null)} className="grid h-full w-12 shrink-0 cursor-grab touch-none place-items-center text-soft active:cursor-grabbing"><GripIcon className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate leading-tight font-semibold">{x.name}</span>
                  {x.detail && <span className="block truncate text-sm leading-tight text-soft">{x.detail}</span>}
                </span>
                <IconButton label={`Move ${x.name} up`} disabled={i === 0} onClick={(e) => step(e, i, -1)}><UpIcon className="size-5" /></IconButton>
                <IconButton label={`Move ${x.name} down`} disabled={i === order.length - 1} onClick={(e) => step(e, i, 1)}><ChevronIcon className="size-5" /></IconButton>
              </div>
            </li>
          )
        })}
      </ol>
      <div className="sheet-footer space-y-2">
        <ErrorNote>{save.error && `Not saved. ${save.error}`}</ErrorNote>
        <Button className="w-full" busy={save.busy} onClick={() => (changed ? save.run() : onClose())}>{save.error ? 'Try again' : changed ? 'Save order' : 'Done'}</Button>
      </div>
    </Sheet>
  )
}
