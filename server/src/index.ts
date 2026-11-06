import { createGameServer } from "./server.js";

const PORT = Number(process.env.PORT ?? 4000);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN ?? "http://localhost:3000";

const { httpServer } = createGameServer(CLIENT_ORIGIN);
httpServer.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
