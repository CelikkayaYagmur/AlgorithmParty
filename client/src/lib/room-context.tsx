"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type {
  AnswerFeedback,
  JoinedRoom,
  JudgeFeedback,
  Result,
  RoomSettings,
  RoomState,
  ServerInfo,
  Session,
} from "@shared/types";
import { getSocket } from "./socket";
import { readSession, subscribeSession, writeSession } from "./session";

const ACK_TIMEOUT_MS = 5000;
const UNREACHABLE = "Can't reach the game server. Is it running?";

interface RoomContextValue {
  room: RoomState | null;
  session: Session | null;
  myId: string | undefined;
  connected: boolean;
  /** Whether this server can judge code (false until it says so). */
  codeRounds: boolean;
  /** This tab has a saved seat it is trying to take back (after a refresh or dropped connection). */
  restoring: boolean;
  /** The same seat was opened in another tab, which took over. */
  replaced: boolean;
  createRoom: (nickname: string, settings: RoomSettings) => Promise<Result<JoinedRoom>>;
  joinRoom: (code: string, nickname: string) => Promise<Result<JoinedRoom>>;
  updateSettings: (patch: Partial<RoomSettings>) => Promise<Result<RoomState>>;
  startGame: () => Promise<Result<RoomState>>;
  submitAnswer: (round: number, answer: unknown) => Promise<Result<AnswerFeedback>>;
  submitCode: (round: number, code: string) => Promise<Result<{ attempt: number }>>;
  /** This player's latest code-round result (check its `round`). */
  codeResult: JudgeFeedback | null;
  backToLobby: () => Promise<Result<RoomState>>;
  /** serverClock - localClock, in ms. Add it to Date.now() to get server time. */
  clockOffset: number;
  leaveRoom: () => void;
  reconnect: () => void;
}

const RoomContext = createContext<RoomContextValue | null>(null);

// Lives in the root layout, so room state survives client-side navigation.
export function RoomProvider({ children }: { children: React.ReactNode }) {
  const [room, setRoomState] = useState<RoomState | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  // Every state carries the server's clock, so timers follow the server, not the device.
  const setRoom = useCallback((state: RoomState | null) => {
    if (state) setClockOffset(state.serverTime - Date.now());
    setRoomState(state);
  }, []);
  const [connected, setConnected] = useState(false);
  const [replaced, setReplaced] = useState(false);
  const [codeResult, setCodeResult] = useState<JudgeFeedback | null>(null);
  const [codeRounds, setCodeRounds] = useState(false);
  const session = useSyncExternalStore(subscribeSession, readSession, () => null);

  const enter = useCallback((res: Result<JoinedRoom>) => {
    if (res.ok) {
      writeSession(res.data.session);
      setRoom(res.data.state);
    }
    return res;
  }, [setRoom]);

  useEffect(() => {
    const socket = getSocket();

    // Runs on the first connection and after every automatic reconnect.
    const onConnect = async () => {
      setConnected(true);
      const saved = readSession();
      if (!saved) return;
      try {
        const res = await socket
          .timeout(ACK_TIMEOUT_MS)
          .emitWithAck("room:resume", { code: saved.code, token: saved.token });
        if (!enter(res).ok) {
          // Seat is gone (grace period passed, or the server restarted).
          writeSession(null);
          setRoom(null);
        }
      } catch {
        // Timed out; the next reconnect will try again.
      }
    };
    const onDisconnect = () => setConnected(false);
    const onReplaced = () => {
      writeSession(null);
      setRoom(null);
      setReplaced(true);
    };

    const onServerInfo = (info: ServerInfo) => setCodeRounds(info.codeRounds);

    socket.on("server:info", onServerInfo);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("room:state", setRoom);
    socket.on("session:replaced", onReplaced);
    socket.on("game:codeResult", setCodeResult);
    socket.connect();
    return () => {
      socket.off("server:info", onServerInfo);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("room:state", setRoom);
      socket.off("session:replaced", onReplaced);
      socket.off("game:codeResult", setCodeResult);
    };
  }, [enter, setRoom]);

  const value = useMemo<RoomContextValue>(() => {
    const s = () => getSocket().timeout(ACK_TIMEOUT_MS);
    const safely = async <T,>(send: () => Promise<Result<T>>): Promise<Result<T>> => {
      try {
        return await send();
      } catch {
        return { ok: false, error: UNREACHABLE };
      }
    };
    const leaveCurrent = () => {
      if (readSession()) getSocket().emit("room:leave");
      writeSession(null);
      setRoom(null);
    };

    return {
      room,
      session,
      myId: session?.playerId,
      connected,
      codeRounds,
      restoring: session !== null && room?.code !== session.code,
      replaced,
      createRoom: async (nickname, settings) => {
        leaveCurrent();
        return enter(await safely(() => s().emitWithAck("room:create", { nickname, settings })));
      },
      joinRoom: async (code, nickname) => {
        leaveCurrent();
        return enter(await safely(() => s().emitWithAck("room:join", { code, nickname })));
      },
      updateSettings: (patch) => safely(() => s().emitWithAck("room:updateSettings", patch)),
      startGame: () => safely(() => s().emitWithAck("room:start")),
      submitAnswer: (round, answer) => safely(() => s().emitWithAck("game:answer", { round, answer })),
      submitCode: (round, code) => safely(() => s().emitWithAck("game:submitCode", { round, code })),
      codeResult,
      backToLobby: () => safely(() => s().emitWithAck("game:backToLobby")),
      clockOffset,
      leaveRoom: leaveCurrent,
      reconnect: () => {
        setReplaced(false);
        getSocket().connect();
      },
    };
  }, [room, session, connected, codeRounds, replaced, clockOffset, codeResult, enter, setRoom]);

  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

export function useRoom(): RoomContextValue {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error("useRoom must be used inside <RoomProvider>");
  return ctx;
}
