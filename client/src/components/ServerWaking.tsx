"use client";

import { useRoom } from "@/lib/room-context";

/** Shown while the game server is unreachable for more than a few seconds (usually: asleep). */
export function ServerWaking() {
  const { waking } = useRoom();
  if (!waking) return null;
  return (
    <p role="status" className="rounded-xl border border-line bg-surface px-4 py-3 text-center text-sm text-muted">
      Waking up the game server… After a quiet spell this can take up to a minute.
    </p>
  );
}
