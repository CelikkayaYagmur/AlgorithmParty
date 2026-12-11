"use client";

import {
  DIFFICULTIES,
  LANGUAGES,
  VISIBILITIES,
  MODES,
  SETTINGS_LIMITS,
  isCodeMode,
  type Difficulty,
  type Language,
  type Mode,
  type RoomSettings,
  type Visibility,
} from "@shared/types";
import { useRoom } from "@/lib/room-context";

export const LANGUAGE_LABELS: Record<Language, string> = { python: "Python", cpp: "C++" };
export const VISIBILITY_LABELS: Record<Visibility, string> = { private: "Private", public: "Public" };
export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};
export const MODE_LABELS: Record<Mode, { name: string; hint: string }> = {
  output_prediction: { name: "Output Prediction", hint: "What does this code print?" },
  numeric_puzzle: { name: "Number Puzzle", hint: "Solve it in your head" },
  algorithm_trace: { name: "Algorithm Trace", hint: "Order the steps" },
  robot_maze: { name: "Escape Maze", hint: "Guide the dot to the escape hole" },
  swap_sort: { name: "Swap Sort", hint: "Sort cards in the fewest swaps" },
  logic_puzzle: { name: "Logic Puzzle", hint: "Classic riddles" },
  classic_race: { name: "Classic Race", hint: "Write code: first correct program wins" },
  reverse_engineering: { name: "Reverse Engineering", hint: "Write code: crack the secret rule from examples" },
};

const ROUND_TIMES = [30, 60, 90, 120, 180, 300].filter(
  (t) => t >= SETTINGS_LIMITS.roundTimeSec.min && t <= SETTINGS_LIMITS.roundTimeSec.max,
);
const ROUND_COUNTS = Array.from(
  { length: SETTINGS_LIMITS.roundCount.max - SETTINGS_LIMITS.roundCount.min + 1 },
  (_, i) => SETTINGS_LIMITS.roundCount.min + i,
);

interface Props {
  value: RoomSettings;
  onChange?: (patch: Partial<RoomSettings>) => void;
}

/** Editable when onChange is given, read-only otherwise. */
export function SettingsForm({ value, onChange }: Props) {
  const readOnly = !onChange;
  // Code modes only show up when this server has a judge running.
  const { codeRounds } = useRoom();
  const modes = MODES.filter((m) => codeRounds || !isCodeMode(m));
  const checkedCount = value.modes.filter((m) => modes.includes(m)).length;

  return (
    <div className="flex flex-col gap-5">
      <Field label="Who can join">
        <Segmented<Visibility>
          options={VISIBILITIES}
          labels={VISIBILITY_LABELS}
          value={value.visibility}
          onChange={onChange && ((visibility) => onChange({ visibility }))}
        />
        <span className="text-xs text-muted">
          {value.visibility === "public"
            ? "Listed on the main page: anyone can join."
            : "Only people with the link or room code can join."}
        </span>
      </Field>

      <Field label="Language">
        <Segmented<Language>
          options={LANGUAGES}
          labels={LANGUAGE_LABELS}
          value={value.language}
          onChange={onChange && ((language) => onChange({ language }))}
        />
      </Field>

      <Field label="Difficulty">
        <Segmented<Difficulty>
          options={DIFFICULTIES}
          labels={DIFFICULTY_LABELS}
          value={value.difficulty}
          onChange={onChange && ((difficulty) => onChange({ difficulty }))}
        />
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Rounds">
          <Select
            value={value.roundCount}
            options={ROUND_COUNTS}
            format={(n) => `${n} rounds`}
            onChange={onChange && ((roundCount) => onChange({ roundCount }))}
          />
        </Field>
        <Field label="Time per round">
          <Select
            value={value.roundTimeSec}
            options={ROUND_TIMES}
            format={(s) => (s < 60 ? `${s} sec` : `${s / 60} min`)}
            onChange={onChange && ((roundTimeSec) => onChange({ roundTimeSec }))}
          />
        </Field>
      </div>

      <Field label="Modes">
        <div className="flex flex-col gap-2">
          {modes.map((mode) => {
            const checked = value.modes.includes(mode);
            const isLastChecked = checked && checkedCount === 1;
            return (
              <label
                key={mode}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 transition ${
                  checked ? "border-accent bg-surface" : "border-line bg-surface/50"
                } ${readOnly || isLastChecked ? "cursor-default" : "cursor-pointer hover:border-accent/40"}`}
              >
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--accent)]"
                  checked={checked}
                  disabled={readOnly || isLastChecked}
                  title={isLastChecked ? "At least one mode is required" : undefined}
                  onChange={() =>
                    onChange?.({
                      modes: checked
                        ? value.modes.filter((m) => m !== mode)
                        : MODES.filter((m) => m === mode || value.modes.includes(m)),
                    })
                  }
                />
                <span className="flex flex-col">
                  <span className="text-sm font-medium">{MODE_LABELS[mode].name}</span>
                  <span className="text-xs text-muted">{MODE_LABELS[mode].hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </Field>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</span>
      {children}
    </div>
  );
}

function Segmented<T extends string>({
  options,
  labels,
  value,
  onChange,
}: {
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange?: ((v: T) => void) | undefined;
}) {
  return (
    <div className="flex rounded-xl border border-line bg-surface p-1">
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(opt)}
          aria-pressed={opt === value}
          className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${
            opt === value
              ? "bg-accent text-accent-fg shadow"
              : "text-muted enabled:hover:text-foreground"
          }`}
        >
          {labels[opt]}
        </button>
      ))}
    </div>
  );
}

function Select({
  value,
  options,
  format,
  onChange,
}: {
  value: number;
  options: number[];
  format: (n: number) => string;
  onChange?: ((v: number) => void) | undefined;
}) {
  return (
    <select
      value={value}
      disabled={!onChange}
      onChange={(e) => onChange?.(Number(e.target.value))}
      className="rounded-xl border border-line bg-surface px-3 py-2.5 text-sm disabled:opacity-100"
    >
      {options.map((o) => (
        <option key={o} value={o}>
          {format(o)}
        </option>
      ))}
    </select>
  );
}
