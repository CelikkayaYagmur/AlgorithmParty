import { createServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { RoomManager } from "./rooms.js";
import type {
  ClientToServerEvents,
  JoinedRoom,
  Result,
  RoomState,
  ServerToClientEvents,
} from "../../shared/types.js";

interface SocketData {
  // Set once this connection has a seat in a room.
  playerId?: string | undefined;
  roomCode?: string | undefined;
}

type GameServer = Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;

export interface GameServerOptions {
  clientOrigin: string;
  /** How long a disconnected player's seat is held before they are removed. */
  reconnectGraceMs?: number;
}

export function createGameServer({ clientOrigin, reconnectGraceMs = 30_000 }: GameServerOptions) {
  const httpServer = createServer();
  const io: GameServer = new Server(httpServer, { cors: { origin: clientOrigin } });
  const rooms = new RoomManager();

  // The live connection for each seated player, and pending removals for offline ones.
  const socketOf = new Map<string, GameSocket>();
  const graceTimers = new Map<string, NodeJS.Timeout>();

  const broadcast = (code: string, state: RoomState) => io.to(code).emit("room:state", state);

  function ack<T>(cb: unknown, res: Result<T>) {
    if (typeof cb === "function") cb(res);
  }

  function seat(socket: GameSocket, { state, session }: JoinedRoom) {
    socket.data.playerId = session.playerId;
    socket.data.roomCode = session.code;
    socketOf.set(session.playerId, socket);
    socket.join(session.code);
    broadcast(session.code, state);
  }

  function unseat(socket: GameSocket) {
    const { playerId, roomCode } = socket.data;
    if (playerId && socketOf.get(playerId) === socket) socketOf.delete(playerId);
    if (roomCode) socket.leave(roomCode);
    socket.data.playerId = undefined;
    socket.data.roomCode = undefined;
  }

  function removePlayer(playerId: string) {
    clearTimeout(graceTimers.get(playerId));
    graceTimers.delete(playerId);
    const left = rooms.leave(playerId);
    if (left?.state) broadcast(left.code, left.state);
  }

  io.on("connection", (socket: GameSocket) => {
    const alreadySeated = () =>
      socket.data.playerId ? ({ ok: false, error: "You are already in a room" } as const) : null;

    socket.on("room:create", (payload, cb) => {
      const res = alreadySeated() ?? rooms.createRoom(payload?.nickname, payload?.settings);
      if (res.ok) seat(socket, res.data);
      ack(cb, res);
    });

    socket.on("room:join", (payload, cb) => {
      const res = alreadySeated() ?? rooms.joinRoom(payload?.code, payload?.nickname);
      if (res.ok) seat(socket, res.data);
      ack(cb, res);
    });

    socket.on("room:resume", (payload, cb) => {
      const res = alreadySeated() ?? rooms.resume(payload?.code, payload?.token);
      if (res.ok) {
        const { playerId } = res.data.session;
        clearTimeout(graceTimers.get(playerId));
        graceTimers.delete(playerId);

        // Same session open elsewhere (duplicated tab, or the old connection of a
        // refreshed page not yet closed): the newest connection wins.
        const previous = socketOf.get(playerId);
        if (previous && previous !== socket) {
          unseat(previous);
          previous.emit("session:replaced");
          previous.disconnect(true);
        }
        seat(socket, res.data);
      }
      ack(cb, res);
    });

    socket.on("room:updateSettings", (patch, cb) => {
      const { playerId } = socket.data;
      const res = playerId
        ? rooms.updateSettings(playerId, patch)
        : ({ ok: false, error: "You are not in a room" } as const);
      if (res.ok) broadcast(res.data.code, res.data);
      ack(cb, res);
    });

    socket.on("room:start", (cb) => {
      const { playerId } = socket.data;
      const res = playerId
        ? rooms.startGame(playerId)
        : ({ ok: false, error: "You are not in a room" } as const);
      if (res.ok) broadcast(res.data.code, res.data);
      ack(cb, res);
    });

    socket.on("room:leave", () => {
      const { playerId } = socket.data;
      if (!playerId) return;
      unseat(socket);
      removePlayer(playerId);
    });

    socket.on("disconnect", () => {
      const { playerId } = socket.data;
      // Not seated, or this connection was already replaced by a newer one.
      if (!playerId || socketOf.get(playerId) !== socket) return;
      unseat(socket);

      const state = rooms.markDisconnected(playerId);
      if (state) broadcast(state.code, state);
      graceTimers.set(
        playerId,
        setTimeout(() => {
          graceTimers.delete(playerId);
          if (!rooms.isConnected(playerId)) removePlayer(playerId);
        }, reconnectGraceMs),
      );
    });
  });

  httpServer.on("close", () => graceTimers.forEach(clearTimeout));

  return { httpServer, io };
}
