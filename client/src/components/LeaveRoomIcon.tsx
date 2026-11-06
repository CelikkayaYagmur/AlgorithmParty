"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useRoom } from "@/lib/room-context";

/**
 * Exit icon for the top-right corner of the room page. The first click asks
 * "Click again to leave"; a second click within a few seconds leaves.
 */
export function LeaveRoomIcon() {
  const router = useRouter();
  const { room, leaveRoom } = useRoom();
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const id = setTimeout(() => setConfirming(false), 4000);
    return () => clearTimeout(id);
  }, [confirming]);

  if (!room) return null;
  const label = room.status === "lobby" ? "Leave room" : "Leave game";

  return (
    <div className="flex items-center gap-2">
      {confirming && (
        <span role="status" className="text-sm font-medium text-muted">
          Click again to leave
        </span>
      )}
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={() => {
          if (!confirming) return setConfirming(true);
          leaveRoom();
          router.push("/");
        }}
        className={`grid size-10 place-items-center rounded-full border transition ${
          confirming
            ? "border-accent bg-accent text-accent-fg"
            : "border-line bg-card text-muted hover:border-accent hover:text-foreground"
        }`}
      >
        {/* Door with an arrow pointing out */}
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <path d="M16 17l5-5-5-5" />
          <path d="M21 12H9" />
        </svg>
      </button>
    </div>
  );
}
