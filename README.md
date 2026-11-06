# AlgorithmParty

A browser party game where friends solve short algorithmic puzzles together, Kahoot-style.

```
client/   Next.js + TypeScript + Tailwind (port 3000)
server/   Node + Socket.IO game server (port 4000)
shared/   Types shared by both
```

## Running locally

```bash
# terminal 1
cd server && npm install && npm run dev

# terminal 2
cd client && npm install && npm run dev
```

Open http://localhost:3000, create a room, and open the invite link in another browser tab to join.

| Variable | Where | Default |
| --- | --- | --- |
| `PORT` | server | `4000` |
| `CLIENT_ORIGIN` | server (CORS) | `http://localhost:3000` |
| `RECONNECT_GRACE_MS` | server: how long a dropped player's seat is held | `30000` |
| `NEXT_PUBLIC_SERVER_URL` | client | `http://localhost:4000` |

## Checks

```bash
cd server && npm run typecheck && npm test   # game-loop unit tests + socket smoke test
cd client && npx tsc --noEmit && npm run lint && npm run build
```
