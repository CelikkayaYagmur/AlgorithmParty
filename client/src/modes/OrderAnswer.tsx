"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import type { AnswerProps } from "./index";

/**
 * Drag the items left or right to put them in order (mouse or touch). The
 * others make room as you drag. Keyboard: focus an item and use ← / →.
 */
export function OrderAnswer({ question, disabled, onSubmit }: AnswerProps) {
  const items = question.input.kind === "order" ? question.input.items : [];
  // Positions in the row → index into `items` (so repeated labels would still work).
  const [order, setOrder] = useState(() => items.map((_, i) => i));
  const [dragging, setDragging] = useState<number | null>(null);
  const chips = useRef(new Map<number, HTMLButtonElement>());

  function moveTo(item: number, position: number) {
    setOrder((o) => {
      const from = o.indexOf(item);
      if (from === position || position < 0 || position >= o.length) return o;
      const next = o.filter((i) => i !== item);
      next.splice(position, 0, item);
      return next;
    });
  }

  // While dragging, follow the pointer on the whole window: reordering moves the
  // dragged chip in the page, which would make the chip itself lose the pointer.
  useEffect(() => {
    if (dragging === null) return;
    const nearestItem = (x: number, y: number) => {
      let best = dragging;
      let bestDist = Infinity;
      for (const [item, el] of chips.current) {
        const r = el.getBoundingClientRect();
        const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
        if (d < bestDist) {
          bestDist = d;
          best = item;
        }
      }
      return best;
    };
    const move = (e: PointerEvent) => {
      const target = nearestItem(e.clientX, e.clientY);
      setOrder((o) => {
        const to = o.indexOf(target);
        if (target === dragging || to < 0) return o;
        const next = o.filter((i) => i !== dragging);
        next.splice(to, 0, dragging);
        return next;
      });
    };
    const end = () => setDragging(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, [dragging]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">
          Your order · drag to rearrange
        </span>
        <ol className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-line p-2">
          {order.map((item, position) => (
            <li key={item} className="flex items-center gap-2">
              {position > 0 && (
                <span className="text-muted" aria-hidden>
                  →
                </span>
              )}
              <button
                type="button"
                ref={(el) => {
                  if (el) chips.current.set(item, el);
                  else chips.current.delete(item);
                }}
                disabled={disabled}
                aria-label={`${items[item]}, position ${position + 1} of ${order.length}. Use left and right arrow keys to move.`}
                onPointerDown={(e) => {
                  if (disabled) return;
                  e.preventDefault();
                  setDragging(item);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowLeft") moveTo(item, position - 1);
                  else if (e.key === "ArrowRight") moveTo(item, position + 1);
                  else return;
                  e.preventDefault();
                }}
                className={`touch-none select-none rounded-lg px-4 py-2 font-mono text-lg font-semibold transition-[transform,box-shadow] ${
                  dragging === item
                    ? "scale-110 cursor-grabbing bg-accent text-accent-fg shadow-lg ring-2 ring-steel"
                    : "cursor-grab bg-accent text-accent-fg hover:brightness-110"
                }`}
              >
                {items[item]}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex gap-3">
        <Button type="button" disabled={disabled} onClick={() => onSubmit(order.map((i) => items[i]))} className="flex-1">
          Submit
        </Button>
        <Button type="button" variant="ghost" disabled={disabled} onClick={() => setOrder(items.map((_, i) => i))}>
          Reset
        </Button>
      </div>
    </div>
  );
}
