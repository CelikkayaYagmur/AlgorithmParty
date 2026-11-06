import { useState, useSyncExternalStore } from "react";

// Remembers the last nickname so players don't retype it. Purely a convenience:
// storage may be unavailable (private mode), so failures are ignored.
const KEY = "algoparty:nickname";

function loadNickname(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveNickname(nickname: string) {
  try {
    localStorage.setItem(KEY, nickname);
  } catch {}
}

const noSubscribe = () => () => {};

/** Nickname input state, prefilled from storage once the page is in the browser. */
export function useNickname(): [string, (value: string) => void] {
  // Server render sees "", the browser sees the saved value: no hydration mismatch.
  const saved = useSyncExternalStore(noSubscribe, loadNickname, () => "");
  const [edited, setEdited] = useState<string | null>(null);
  return [edited ?? saved, setEdited];
}
