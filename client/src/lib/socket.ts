import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@shared/types";

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:4000";

// One connection per browser tab, created on first use.
let socket: GameSocket | null = null;

export function getSocket(): GameSocket {
  socket ??= io(SERVER_URL, { autoConnect: false, transports: ["websocket"] });
  return socket;
}
