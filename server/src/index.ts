import { createGameServer } from "./server.js";

const PORT = Number(process.env.PORT ?? 4000);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? "http://localhost:3000";
const RECONNECT_GRACE_MS = Number(process.env.RECONNECT_GRACE_MS ?? 30_000);

const { httpServer } = createGameServer({
  clientOrigin: CLIENT_ORIGIN,
  reconnectGraceMs: RECONNECT_GRACE_MS,
});
httpServer.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
