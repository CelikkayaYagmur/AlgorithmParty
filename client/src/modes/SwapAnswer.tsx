"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import type { AnswerProps } from "./index";

/** Tap ⇄ between two cards to swap them. Fewer swaps is better. */
export function SwapAnswer({ question, disabled, onSubmit }: AnswerProps) {
  const start = question.input.kind === "swaps" ? question.input.cards : [];
  const [swaps, setSwaps] = useState<number[]>([]);
  const cards = swaps.reduce((a, i) => {
    const next = [...a];
    [next[i], next[i + 1]] = [next[i + 1]!, next[i]!];
    return next;
  }, start);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-1">
        {cards.map((value, i) => (
          <div key={i} className="flex items-center gap-1">
            <span className="grid h-16 w-12 place-items-center rounded-xl border-2 border-foreground bg-foreground font-mono text-2xl font-black text-background shadow sm:h-20 sm:w-14">
              {value}
            </span>
            {i < cards.length - 1 && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => setSwaps((s) => [...s, i])}
                aria-label={`Swap card ${i + 1} and ${i + 2}`}
                className="rounded-full border border-line bg-surface px-1.5 py-1 text-sm text-muted transition hover:border-accent hover:text-foreground disabled:opacity-50"
              >
                ⇄
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="text-sm text-muted">
        {swaps.length} {swaps.length === 1 ? "swap" : "swaps"}
      </p>
      <div className="flex gap-2">
        <Button type="button" disabled={disabled} onClick={() => onSubmit(swaps)} className="flex-1">
          Submit
        </Button>
        <Button type="button" variant="ghost" disabled={disabled || swaps.length === 0} onClick={() => setSwaps((s) => s.slice(0, -1))}>
          Undo
        </Button>
        <Button type="button" variant="ghost" disabled={disabled || swaps.length === 0} onClick={() => setSwaps([])}>
          Reset
        </Button>
      </div>
    </div>
  );
}
