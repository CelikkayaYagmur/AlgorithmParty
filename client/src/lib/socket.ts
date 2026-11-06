import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@shared/types";

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

// Defaults to port 4000 on whatever host served the page, so friends on the same
// Wi-Fi can open http://<your-ip>:3000 and still reach the game server.
function serverUrl(): string {
  if (process.env.NEXT_PUBLIC_SERVER_URL) return process.env.NEXT_PUBLIC_SERVER_URL;
  if (typeof window === "undefined") return "http://localhost:4000";
  return `${window.location.protocol}//${window.location.hostname}:4000`;
}

// One connection per browser tab, created on first use.
let socket: GameSocket | null = null;

export function getSocket(): GameSocket {
  socket ??= io(serverUrl(), { autoConnect: false, transports: ["websocket"] });
  return socket;
}
