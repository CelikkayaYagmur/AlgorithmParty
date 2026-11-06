"use client";

import { useEffect, useState } from "react";
import { useRoom } from "./room-context";

/** Milliseconds left until a server-clock deadline, re-rendering a few times a second. */
export function useRemainingMs(deadline: number | null): number {
  const { clockOffset } = useRoom();
  const [localNow, setLocalNow] = useState(() => Date.now());

  useEffect(() => {
    if (deadline === null) return;
    const id = setInterval(() => setLocalNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [deadline]);

  if (deadline === null) return 0;
  return Math.max(deadline - (localNow + clockOffset), 0);
}
