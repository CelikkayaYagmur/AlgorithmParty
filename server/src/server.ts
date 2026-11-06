import { createServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { RoomManager } from "./rooms.js";
import type { ClientToServerEvents, Result, RoomState, ServerToClientEvents } from "../../shared/types.js";

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

export function createGameServer(clientOrigin: string) {
  const httpServer = createServer();
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: clientOrigin },
  });
  const rooms = new RoomManager();

  // Send the result to the caller and, on success, the new state to the whole room.
  function reply(res: Result<RoomState>, ack: unknown) {
    if (typeof ack === "function") ack(res);
    if (res.ok) io.to(res.data.code).emit("room:state", res.data);
  }

  function leaveCurrentRoom(socket: GameSocket) {
    const left = rooms.leave(socket.id);
    if (!left) return;
    socket.leave(left.code);
    if (left.state) io.to(left.code).emit("room:state", left.state);
  }

  io.on("connection", (socket: GameSocket) => {
    console.log("Player connected:", socket.id);

    socket.on("room:create", (payload, ack) => {
      const res = rooms.createRoom(socket.id, payload?.nickname, payload?.settings);
      if (res.ok) socket.join(res.data.code);
      reply(res, ack);
    });

    socket.on("room:join", (payload, ack) => {
      const res = rooms.joinRoom(socket.id, payload?.code, payload?.nickname);
      if (res.ok) socket.join(res.data.code);
      reply(res, ack);
    });

    socket.on("room:updateSettings", (patch, ack) => {
      reply(rooms.updateSettings(socket.id, patch), ack);
    });

    socket.on("room:start", (ack) => {
      reply(rooms.startGame(socket.id), ack);
    });

    socket.on("room:leave", () => leaveCurrentRoom(socket));

    socket.on("disconnect", () => {
      leaveCurrentRoom(socket);
      console.log("Player left:", socket.id);
    });
  });

  return { httpServer, io };
}
