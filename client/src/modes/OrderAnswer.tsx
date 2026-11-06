"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import type { AnswerProps } from "./index";

/**
 * Tap items in order to build the answer; tap a placed item to send it back.
 * Works the same with a mouse or on a phone.
 */
export function OrderAnswer({ question, disabled, onSubmit }: AnswerProps) {
  const items = question.input.kind === "order" ? question.input.items : [];
  // Indexes into `items`, so repeated labels would still work.
  const [placed, setPlaced] = useState<number[]>([]);
  const remaining = items.map((_, i) => i).filter((i) => !placed.includes(i));
  const complete = placed.length === items.length;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">Your order</span>
        <ol className="mt-2 flex min-h-14 flex-wrap items-center gap-2 rounded-xl border border-dashed border-line p-2">
          {placed.length === 0 && (
            <li className="px-2 text-sm text-muted">Tap the items below in order</li>
          )}
          {placed.map((itemIndex, position) => (
            <li key={itemIndex} className="flex items-center gap-2">
              {position > 0 && <span className="text-muted" aria-hidden>→</span>}
              <button
                type="button"
                disabled={disabled}
                onClick={() => setPlaced((p) => p.filter((i) => i !== itemIndex))}
                title="Tap to remove"
                className="rounded-lg bg-accent px-3 py-2 font-mono text-lg font-semibold text-accent-fg transition hover:brightness-110"
              >
                {items[itemIndex]}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex flex-wrap gap-2">
        {remaining.map((itemIndex) => (
          <button
            key={itemIndex}
            type="button"
            disabled={disabled}
            onClick={() => setPlaced((p) => [...p, itemIndex])}
            className="rounded-lg border border-line bg-surface px-4 py-2 font-mono text-lg font-semibold transition hover:border-accent"
          >
            {items[itemIndex]}
          </button>
        ))}
      </div>

      <div className="flex gap-3">
        <Button
          type="button"
          disabled={disabled || !complete}
          onClick={() => onSubmit(placed.map((i) => items[i]))}
          className="flex-1"
        >
          Submit
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={disabled || placed.length === 0}
          onClick={() => setPlaced([])}
        >
          Clear
        </Button>
      </div>
    </div>
  );
}
