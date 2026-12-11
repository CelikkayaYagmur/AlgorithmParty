# AlgorithmParty

A browser party game where friends solve short algorithmic puzzles together, Kahoot-style.

```
client/   Next.js + TypeScript + Tailwind + Monaco (port 3000)
server/   Node + Socket.IO game server (port 4000), Prisma + PostgreSQL,
          judge worker (BullMQ on Redis)
sandbox/  Docker image that runs player code
shared/   Types shared by both
```

Code rounds: the game server puts each submission on a Redis queue; the judge worker (`npm run worker`) runs it in a throwaway container from the sandbox image (no network, 256 MB memory, 1 CPU, 64 processes, read-only filesystem, deleted afterwards; the program runs as an unprivileged user with no capabilities) and compares the output with the test cases outside the sandbox.

## Running locally

Needs Node and Docker Desktop (PostgreSQL, Redis and the code sandbox).

```bash
# once
docker compose up -d                     # PostgreSQL + Redis
cd server && cp .env.example .env && npm install
npm run db:migrate                       # create tables
npm run db:seed                          # load the question bank
npm run sandbox:build                    # build the code-runner image
cd ../client && npm install

# every time
cd server && npm run dev                 # terminal 1: game server
cd server && npm run worker              # terminal 2: judge worker (code rounds)
cd client && npm run dev                 # terminal 3
```

Open http://localhost:3000, create a room, and open the invite link in another browser tab to join.

Without a database the server still runs: leave `DATABASE_URL` unset and it uses the built-in question bank (`server/src/questions/bank.ts`). Without `REDIS_URL`, code rounds are switched off and everything else works.

## Playtesting with friends on the same Wi-Fi

```bash
cd server && npm run dev
cd server && npm run worker              # only needed for code rounds
cd client && npm run build && npx next start -H 0.0.0.0
```

Find your IP (`ipconfig getifaddr en0` on macOS) and have everyone open `http://<your-ip>:3000`. The client reaches the game server on port 4000 of the same host. If macOS asks whether Node may accept incoming connections, allow it.

## Deployment (no-code modes)

The website runs on Vercel and the game server on Render's free plan. There's no database and no Redis: the server uses the built-in question bank, and code rounds are switched off (the lobby hides them).

1. **Render** (game server): New → Blueprint → pick this repo. It reads `render.yaml`. Leave `CLIENT_ORIGIN` empty for now. When it's live, note its address (`https://….onrender.com`); `/healthz` answers `ok`.
2. **Vercel** (website): Add New → Project → pick this repo, set Root Directory to `client`, and add the environment variable `NEXT_PUBLIC_SERVER_URL` = the Render address. Deploy.
3. Back on Render, set `CLIENT_ORIGIN` to the Vercel address (`https://….vercel.app`, no trailing slash). Render restarts the server.

Pushing to `main` redeploys both. On the free plan the server sleeps after 15 minutes with nobody connected; the next visitor waits about 50 seconds while it wakes (the site says so, and Create/Join wait for it), and rooms don't survive a restart.

## Configuration

| Variable | Where | Default |
| --- | --- | --- |
| `PORT` | server | `4000` |
| `DATABASE_URL` | server (`.env`) | unset → built-in question bank |
| `REDIS_URL` | server + worker (`.env`) | unset → code rounds off |
| `JUDGE_CONCURRENCY` | worker: submissions judged at once | `2` |
| `CLIENT_ORIGIN` | server: allowed client origin(s), comma-separated | port 3000 on localhost or a private network address |
| `RECONNECT_GRACE_MS` | server: how long a dropped player's seat is held | `30000` |
| `NEXT_PUBLIC_SERVER_URL` | client (build time) | port 4000 on the host that served the page |

## Questions

Each question type is a module: `server/src/questions/modules/` validates and scores answers, and `client/src/modes/` renders the answer input (code rounds use `client/src/components/game/CodeRound.tsx`). The starting set lives in `server/src/questions/bank.ts`, `gameBank.ts`, `codeBank.ts` and `reverseBank.ts`: 77 questions across Number Puzzle, Output Prediction (Python and C++), Algorithm Trace, Robot Maze, Swap Sort, Logic Puzzle, Classic Race and Reverse Engineering. Every answer was verified by running code; `npm run verify:questions` re-checks every code-round reference solution in the real sandbox. Edit the files and run `npm run db:seed` to update the database; re-seeding updates questions in place.

## Checks

```bash
cd server && npm run typecheck && npm test   # game-loop unit tests + socket smoke test
cd server && npm run test:db                 # database round trip (needs Postgres)
cd server && npm run verify:questions        # code questions in the real sandbox (needs Docker)
cd client && npx tsc --noEmit && npm run lint && npm run build
```
