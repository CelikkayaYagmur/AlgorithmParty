"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DIFFICULTIES, LANGUAGES, type Difficulty, type Language } from "@shared/types";
import { DIFFICULTY_LABELS, LANGUAGE_LABELS, MODE_LABELS } from "@/components/SettingsForm";
import { Button, Card } from "@/components/ui";
import { usePublicRooms } from "@/lib/public-rooms";

/**
 * Public rooms anyone can join, updated live, with language and difficulty
 * filters. Shown first on the main page.
 */
export function PublicRooms({ onCreatePublic }: { onCreatePublic: () => void }) {
  const router = useRouter();
  const rooms = usePublicRooms();
  const [language, setLanguage] = useState<Language | "all">("all");
  const [difficulty, setDifficulty] = useState<Difficulty | "all">("all");

  const shown = (rooms ?? []).filter(
    (r) => (language === "all" || r.language === language) && (difficulty === "all" || r.difficulty === difficulty),
  );
  const openCount = (rooms ?? []).filter((r) => r.status === "lobby").length;

  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold">
            Public rooms{" "}
            {openCount > 0 && (
              <span className="ml-1 rounded-full bg-accent px-2 py-0.5 align-middle text-xs font-semibold text-accent-fg">
                {openCount} open
              </span>
            )}
          </h2>
          <p className="mt-1 text-sm text-muted">Jump into a game that&rsquo;s about to start.</p>
        </div>
        <div className="flex flex-col gap-1.5 sm:items-end">
          <Filter
            options={["all", ...LANGUAGES] as const}
            labels={{ all: "Any language", ...LANGUAGE_LABELS }}
            value={language}
            onChange={setLanguage}
          />
          <Filter
            options={["all", ...DIFFICULTIES] as const}
            labels={{ all: "Any level", ...DIFFICULTY_LABELS }}
            value={difficulty}
            onChange={setDifficulty}
          />
        </div>
      </div>

      {rooms === null ? (
        <p className="text-sm text-muted">Looking for rooms…</p>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl bg-surface px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">
            {rooms.length === 0 ? "No public rooms right now. Start one and others can join!" : "No rooms match these filters."}
          </p>
          {rooms.length === 0 && (
            <Button type="button" onClick={onCreatePublic} className="py-2 text-sm">
              Create a public room
            </Button>
          )}
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((room) => {
            const open = room.status === "lobby";
            return (
            <li key={room.code} className={`flex flex-col gap-3 rounded-xl bg-surface p-4 ${open ? "" : "opacity-60"}`}>
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 truncate font-semibold" title={`${room.hostNickname}’s room`}>
                  {room.hostNickname}&rsquo;s room
                </p>
                <span className="shrink-0 text-xs text-muted tabular-nums">
                  {open
                    ? `${room.playerCount}/${room.maxPlayers} players`
                    : `${room.playerCount} ${room.playerCount === 1 ? "player" : "players"}`}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-muted">
                {LANGUAGE_LABELS[room.language]} · {DIFFICULTY_LABELS[room.difficulty]} · {room.roundCount} rounds
                <br />
                {room.modes.map((m) => MODE_LABELS[m].name).join(", ")}
              </p>
              {open ? (
                <button
                  type="button"
                  onClick={() => router.push(`/room/${room.code}`)}
                  className="mt-auto rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-fg transition hover:brightness-110"
                >
                  Join
                </button>
              ) : (
                // Games in progress can't be joined, but stay visible so the room doesn't seem to vanish.
                <p className="mt-auto rounded-lg border border-line px-3 py-2 text-center text-sm font-medium text-muted">
                  {room.status === "finished"
                    ? "Game over"
                    : room.round === 0
                      ? "Starting…"
                      : `In game · Round ${room.round} of ${room.roundCount}`}
                </p>
              )}
            </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Filter<T extends string>({
  options,
  labels,
  value,
  onChange,
}: {
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          onClick={() => onChange(opt)}
          aria-pressed={opt === value}
          className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
            opt === value ? "bg-accent text-accent-fg" : "bg-surface text-muted hover:text-foreground"
          }`}
        >
          {labels[opt]}
        </button>
      ))}
    </div>
  );
}
