"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_SETTINGS, NICKNAME_MAX_LENGTH, type RoomSettings } from "@shared/types";
import { SettingsForm } from "@/components/SettingsForm";
import { Button, Card, ErrorText, Logo, TextInput } from "@/components/ui";
import { useRoom } from "@/lib/room-context";
import { saveNickname, useNickname } from "@/lib/nickname";

export default function Home() {
  const router = useRouter();
  const { createRoom } = useRoom();
  const [nickname, setNickname] = useNickname();
  const [settings, setSettings] = useState<RoomSettings>(DEFAULT_SETTINGS);
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await createRoom(nickname, settings);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    saveNickname(nickname.trim());
    router.push(`/room/${res.data.state.code}`);
  }

  function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (code) router.push(`/room/${code}`);
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-4 py-10 sm:py-16">
      <header className="flex flex-col items-center gap-3 text-center">
        <Logo />
        <h1 className="max-w-2xl text-3xl font-bold tracking-tight text-balance sm:text-5xl">
          Algorithm puzzles, party style.
        </h1>
        <p className="max-w-xl text-muted text-balance">
          Short rounds, quick “aha!” moments, and a live leaderboard. No coding required to play.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card>
          <form onSubmit={handleCreate} className="flex flex-col gap-6">
            <h2 className="text-lg font-semibold">Create a room</h2>
            <label className="flex flex-col gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                Your nickname
              </span>
              <TextInput
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={NICKNAME_MAX_LENGTH}
                placeholder="e.g. QuickSortQueen"
                required
              />
            </label>
            <SettingsForm
              value={settings}
              onChange={(patch) => setSettings((s) => ({ ...s, ...patch }))}
            />
            <ErrorText>{error}</ErrorText>
            <Button type="submit" disabled={busy || !nickname.trim()}>
              {busy ? "Creating…" : "Create room"}
            </Button>
          </form>
        </Card>

        <Card className="h-fit">
          <form onSubmit={handleJoin} className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold">Join a room</h2>
            <p className="text-sm text-muted">Got a code or a link from a friend?</p>
            <TextInput
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="ROOM CODE"
              maxLength={5}
              autoCapitalize="characters"
              className="text-center font-mono text-xl uppercase tracking-[0.3em]"
            />
            <Button type="submit" variant="ghost" disabled={!joinCode.trim()}>
              Join
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
}
