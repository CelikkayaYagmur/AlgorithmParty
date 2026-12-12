"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  DEFAULT_SETTINGS,
  NICKNAME_MAX_LENGTH,
  type RoomSettings,
} from "@shared/types";
import { PublicRooms } from "@/components/PublicRooms";
import { ServerWaking } from "@/components/ServerWaking";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SettingsForm } from "@/components/SettingsForm";
import { Button, Card, ErrorText, TextInput } from "@/components/ui";
import { useRoom } from "@/lib/room-context";
import { saveNickname, useNickname } from "@/lib/nickname";

export default function Home() {
  const router = useRouter();
  const { createRoom, connected } = useRoom();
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

  // From the public room list: jump to the create form with "Public" selected.
  function startPublicRoom() {
    setSettings((s) => ({ ...s, visibility: "public" }));
    document.getElementById("create-room")?.scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById("create-nickname")?.focus({ preventScroll: true });
  }

  function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (code) router.push(`/room/${code}`);
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-4 py-10 sm:py-16">
      <div className="-mb-8 flex justify-end sm:-mb-14">
        <ThemeToggle />
      </div>
      <header className="flex flex-col items-center gap-4 text-center">
        <h1 className="pixel-title text-[2.6rem] leading-none font-bold sm:text-7xl">
          Algorithm
          <br />
          Party
        </h1>
        <p className="font-pixel text-xl text-balance sm:text-2xl">Algorithm puzzles, party style.</p>
      </header>

      <ServerWaking />

      {/* The first thing players see: rooms they can jump into right now. */}
      <PublicRooms onCreatePublic={startPublicRoom} />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card className="scroll-mt-6" id="create-room">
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
                id="create-nickname"
                required
              />
            </label>
            <SettingsForm
              value={settings}
              onChange={(patch) => setSettings((s) => ({ ...s, ...patch }))}
            />
            {/* Repeated next to the button: the banner at the top is often scrolled away by now. */}
            {busy && <ServerWaking />}
            <ErrorText>{error}</ErrorText>
            <Button type="submit" disabled={busy || !nickname.trim()}>
              {busy ? (connected ? "Creating…" : "Waiting for the server…") : "Create room"}
            </Button>
          </form>
        </Card>

        <div className="flex h-fit flex-col gap-6">
          <Card className="lg:sticky lg:top-6">
            <form onSubmit={handleJoin} className="flex flex-col gap-4">
              <h2 className="text-lg font-semibold">Join a room</h2>
              <p className="text-sm text-muted">
                Got a code or a link from a friend?
              </p>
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
      </div>
    </main>
  );
}
