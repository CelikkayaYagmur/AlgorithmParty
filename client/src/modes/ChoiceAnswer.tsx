"use client";

import type { AnswerProps } from "./index";

const SHAPES = ["▲", "◆", "●", "■"];
const COLORS = [
  "border-rose-400/50 hover:bg-rose-400/15",
  "border-sky-400/50 hover:bg-sky-400/15",
  "border-amber-400/50 hover:bg-amber-400/15",
  "border-emerald-400/50 hover:bg-emerald-400/15",
];

/** One tap answers, Kahoot-style. */
export function ChoiceAnswer({ question, disabled, onSubmit }: AnswerProps) {
  if (question.input.kind !== "choice") return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {question.input.options.map((option, i) => (
        <button
          key={option}
          type="button"
          disabled={disabled}
          onClick={() => onSubmit(option)}
          className={`flex items-center gap-3 rounded-xl border-2 bg-surface px-4 py-4 text-left transition disabled:opacity-50 ${COLORS[i % 4]}`}
        >
          <span className="text-sm text-muted" aria-hidden>
            {SHAPES[i % 4]}
          </span>
          <span className="font-mono text-xl font-semibold">{option}</span>
        </button>
      ))}
    </div>
  );
}
