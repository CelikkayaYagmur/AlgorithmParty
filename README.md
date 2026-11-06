# AlgorithmParty

A browser party game where friends solve short algorithmic puzzles together, Kahoot-style.

```
client/   Next.js + TypeScript + Tailwind (port 3000)
server/   Node + Socket.IO game server (port 4000), Prisma + PostgreSQL
shared/   Types shared by both
```

## Running locally

Needs Node and Docker Desktop (for PostgreSQL).

```bash
# once
docker compose up -d                     # PostgreSQL
cd server && cp .env.example .env && npm install
npm run db:migrate                       # create tables
npm run db:seed                          # load the question bank
cd ../client && npm install

# every time
cd server && npm run dev                 # terminal 1
cd client && npm run dev                 # terminal 2
```

Open http://localhost:3000, create a room, and open the invite link in another browser tab to join.

Without a database the server still runs: leave `DATABASE_URL` unset and it uses the built-in question bank (`server/src/questions/bank.ts`).

## Playtesting with friends on the same Wi-Fi

```bash
cd server && npm run dev
cd client && npm run build && npx next start -H 0.0.0.0
```

Find your IP (`ipconfig getifaddr en0` on macOS) and have everyone open `http://<your-ip>:3000`. The client reaches the game server on port 4000 of the same host. If macOS asks whether Node may accept incoming connections, allow it.

## Configuration

| Variable | Where | Default |
| --- | --- | --- |
| `PORT` | server | `4000` |
| `DATABASE_URL` | server (`.env`) | unset → built-in question bank |
| `CLIENT_ORIGIN` | server: allowed client origin(s), comma-separated | port 3000 on localhost or a private network address |
| `RECONNECT_GRACE_MS` | server: how long a dropped player's seat is held | `30000` |
| `NEXT_PUBLIC_SERVER_URL` | client (build time) | port 4000 on the host that served the page |

## Questions

Each question type is a module: `server/src/questions/modules/` validates and scores answers, and `client/src/modes/` renders the answer input. The starting set (35 questions: Number Puzzle, Output Prediction in Python and C++, Algorithm Trace) lives in `server/src/questions/bank.ts`; every answer there was verified by running code. Edit it and run `npm run db:seed` to update the database. Re-seeding updates questions in place.

## Checks

```bash
cd server && npm run typecheck && npm test   # game-loop unit tests + socket smoke test
cd server && npm run test:db                 # database round trip (needs Postgres)
cd client && npx tsc --noEmit && npm run lint && npm run build
```
