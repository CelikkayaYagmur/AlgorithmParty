"use client";

import type { AnswerProps } from "./index";

const SHAPES = ["▲", "◆", "●", "■"];
// One colour per answer, Kahoot-style: navy, steel, mid blue and a darker cream.
const COLORS = [
  "border-foreground bg-foreground/10 hover:bg-foreground/20",
  "border-steel bg-steel/10 hover:bg-steel/25",
  "border-choice-3 bg-choice-3/10 hover:bg-choice-3/20",
  "border-[#b8935a] bg-[#b8935a]/15 hover:bg-[#b8935a]/25",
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
