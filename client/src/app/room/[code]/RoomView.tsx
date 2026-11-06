"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { NICKNAME_MAX_LENGTH, type RoomState } from "@shared/types";
import { SettingsForm } from "@/components/SettingsForm";
import { Button, Card, ErrorText, TextInput } from "@/components/ui";
import { useRoom } from "@/lib/room-context";
import { saveNickname, useNickname } from "@/lib/nickname";

export function RoomView() {
  const params = useParams<{ code: string }>();
  const code = params.code.toUpperCase();
  const { room, session, connected, restoring, replaced, reconnect } = useRoom();

  if (room?.code === code) {
    return (
      <div className="flex flex-col gap-4">
        {!connected && (
          <p role="status" className="rounded-xl border border-line bg-surface px-4 py-3 text-center text-sm text-muted">
            Connection lost. Reconnecting… your seat is held for a little while.
          </p>
        )}
        <Lobby room={room} />
      </div>
    );
  }
  if (replaced) {
    return (
      <Card className="mx-auto flex w-full max-w-md flex-col gap-4 text-center">
        <p className="text-lg font-semibold">This game is open in another tab</p>
        <p className="text-sm text-muted">You can keep playing there, or join again here as a new player.</p>
        <Button variant="ghost" onClick={reconnect}>
          Join here instead
        </Button>
      </Card>
    );
  }
  if (restoring && session?.code === code) {
    return (
      <p role="status" className="text-center text-muted">
        {connected ? "Rejoining your room…" : "Reconnecting to the game server…"}
      </p>
    );
  }
  return <JoinForm code={code} />;
}

function JoinForm({ code }: { code: string }) {
  const { joinRoom } = useRoom();
  const [nickname, setNickname] = useNickname();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await joinRoom(code, nickname);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    saveNickname(nickname.trim());
  }

  return (
    <Card className="mx-auto w-full max-w-md">
      <form onSubmit={handleJoin} className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">
            Joining room
          </span>
          <span className="font-mono text-4xl font-bold tracking-[0.2em]">{code}</span>
        </div>
        <label className="flex flex-col gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">
            Your nickname
          </span>
          <TextInput
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={NICKNAME_MAX_LENGTH}
            placeholder="e.g. BinarySearchBob"
            autoFocus
            required
          />
        </label>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" disabled={busy || !nickname.trim()}>
          {busy ? "Joining…" : "Join game"}
        </Button>
      </form>
    </Card>
  );
}

function Lobby({ room }: { room: RoomState }) {
  const router = useRouter();
  const { myId, updateSettings, startGame, leaveRoom } = useRoom();
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const isHost = room.players.some((p) => p.id === myId && p.isHost);

  async function run(action: () => ReturnType<typeof startGame>) {
    setError("");
    const res = await action();
    if (!res.ok) setError(res.error);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Couldn't copy. Share the code instead.");
    }
  }

  function leave() {
    leaveRoom();
    router.push("/");
  }

  if (room.status !== "lobby") {
    return (
      <Card className="mx-auto w-full max-w-md text-center">
        <p className="text-2xl font-bold">The game has started!</p>
        <p className="mt-2 text-muted">Rounds are coming in the next milestone.</p>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-6">
        <Card className="flex flex-col items-center gap-4 text-center">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">
            Room code
          </span>
          <span className="font-mono text-5xl font-black tracking-[0.25em] sm:text-6xl">
            {room.code}
          </span>
          <Button variant="ghost" onClick={copyLink} className="py-2 text-sm">
            {copied ? "Link copied!" : "Copy invite link"}
          </Button>
        </Card>

        <Card>
          <h2 className="mb-4 flex items-baseline justify-between text-lg font-semibold">
            Players <span className="text-sm font-normal text-muted">{room.players.length}</span>
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {room.players.map((p) => (
              <li
                key={p.id}
                className={`flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 transition ${
                  p.connected ? "" : "opacity-50"
                }`}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent/20 text-sm font-bold text-accent">
                  {p.nickname[0]?.toUpperCase()}
                </span>
                <span className="truncate font-medium">{p.nickname}</span>
                <span className="ml-auto flex shrink-0 gap-1.5 text-xs">
                  {!p.connected && <span className="text-muted">reconnecting…</span>}
                  {p.id === myId && <span className="text-muted">you</span>}
                  {p.isHost && (
                    <span className="rounded-md bg-accent/20 px-1.5 py-0.5 font-semibold text-accent">
                      host
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="flex h-fit flex-col gap-6">
        <h2 className="text-lg font-semibold">
          Room settings
          {!isHost && <span className="ml-2 text-sm font-normal text-muted">set by the host</span>}
        </h2>
        <SettingsForm
          value={room.settings}
          onChange={isHost ? (patch) => run(() => updateSettings(patch)) : undefined}
        />
        <ErrorText>{error}</ErrorText>
        {isHost ? (
          <Button onClick={() => run(startGame)}>Start game</Button>
        ) : (
          <p className="text-center text-sm text-muted">Waiting for the host to start…</p>
        )}
        <Button variant="ghost" onClick={leave} className="py-2 text-sm">
          Leave room
        </Button>
      </Card>
    </div>
  );
}
