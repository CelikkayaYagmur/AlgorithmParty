"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Result, RoomSettings, RoomState } from "@shared/types";
import { getSocket } from "./socket";

const ACK_TIMEOUT_MS = 5000;

interface RoomContextValue {
  room: RoomState | null;
  myId: string | undefined;
  connected: boolean;
  createRoom: (nickname: string, settings: RoomSettings) => Promise<Result<RoomState>>;
  joinRoom: (code: string, nickname: string) => Promise<Result<RoomState>>;
  updateSettings: (patch: Partial<RoomSettings>) => Promise<Result<RoomState>>;
  startGame: () => Promise<Result<RoomState>>;
  leaveRoom: () => void;
}

const RoomContext = createContext<RoomContextValue | null>(null);

// Lives in the root layout, so room state survives client-side navigation.
export function RoomProvider({ children }: { children: React.ReactNode }) {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [myId, setMyId] = useState<string | undefined>(undefined);

  useEffect(() => {
    const socket = getSocket();
    const onConnect = () => {
      setConnected(true);
      setMyId(socket.id);
    };
    const onDisconnect = () => {
      setConnected(false);
      // The server drops us from the room on disconnect.
      setRoom(null);
    };
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("room:state", setRoom);
    socket.connect();
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("room:state", setRoom);
    };
  }, []);

  // Wraps an emit-with-ack: applies the returned state, turns timeouts into errors.
  const call = useCallback(
    async (send: () => Promise<Result<RoomState>>): Promise<Result<RoomState>> => {
      try {
        const res = await send();
        if (res.ok) setRoom(res.data);
        return res;
      } catch {
        return { ok: false, error: "Can't reach the game server. Is it running?" };
      }
    },
    [],
  );

  const value = useMemo<RoomContextValue>(() => {
    const s = () => getSocket().timeout(ACK_TIMEOUT_MS);
    return {
      room,
      myId,
      connected,
      createRoom: (nickname, settings) =>
        call(() => s().emitWithAck("room:create", { nickname, settings })),
      joinRoom: (code, nickname) =>
        call(() => {
          // Switching rooms: leave the old one first.
          if (room && room.code !== code) getSocket().emit("room:leave");
          return s().emitWithAck("room:join", { code, nickname });
        }),
      updateSettings: (patch) => call(() => s().emitWithAck("room:updateSettings", patch)),
      startGame: () => call(() => s().emitWithAck("room:start")),
      leaveRoom: () => {
        getSocket().emit("room:leave");
        setRoom(null);
      },
    };
  }, [room, myId, connected, call]);

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

export function useRoom(): RoomContextValue {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error("useRoom must be used inside <RoomProvider>");
  return ctx;
}
