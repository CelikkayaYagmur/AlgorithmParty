import "dotenv/config";
import { DIFFICULTIES, LANGUAGES, MODES } from "../../shared/types.js";
import { createDb } from "./db.js";
import { createQueueJudge } from "./judge/queue.js";
import { QUESTION_BANK } from "./questions/bank.js";
import { pickQuestions } from "./questions/index.js";
import { loadQuestions } from "./questions/store.js";
import type { QuestionDef } from "./questions/types.js";
import { createGameServer } from "./server.js";

const PORT = Number(process.env.PORT ?? 4000);
// Which web origins may connect. Default: the client on port 3000 from this
// machine or a private network address (so friends on the same Wi-Fi can play).
const LOCAL_CLIENT = /^http:\/\/(localhost|127\.0\.0\.1|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|[\w-]+\.local):3000$/;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(",").map((o) => o.trim())
  : LOCAL_CLIENT;
const RECONNECT_GRACE_MS = Number(process.env.RECONNECT_GRACE_MS ?? 30_000);

async function questionPool(): Promise<QuestionDef[]> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("DATABASE_URL not set: using the built-in question bank.");
    return QUESTION_BANK;
  }
  const db = createDb(url);
  try {
    const questions = await loadQuestions(db);
    if (questions.length === 0) {
      throw new Error("The database has no questions yet. Run `npm run db:seed`.");
    }
    console.log(`Loaded ${questions.length} questions from the database.`);
    return questions;
  } catch (e) {
    console.error(
      "Couldn't load questions from the database. Is it running (`docker compose up -d`) and migrated (`npm run db:migrate`)?",
    );
    throw e;
  } finally {
    // Questions are read once at startup; no need to hold connections open yet.
    await db.$disconnect();
  }
}

/** How many questions each room setting can draw from (all modes). */
function logPool(questions: QuestionDef[]) {
  const rows = LANGUAGES.map((language) => {
    const counts = DIFFICULTIES.map(
      (difficulty) =>
        `${difficulty} ${pickQuestions({ language, difficulty, modes: [...MODES], count: Infinity }, Math.random, questions).length}`,
    );
    return `  ${language.padEnd(7)} ${counts.join(" · ")}`;
  });
  console.log(`Question pool per room language:\n${rows.join("\n")}`);
}

const questions = await questionPool();
logPool(questions);

// Code rounds go through Redis to the judge worker (`npm run worker`).
const judge = process.env.REDIS_URL ? createQueueJudge(process.env.REDIS_URL) : null;
console.log(
  judge
    ? "Code rounds on: submissions go to the judge queue. Run `npm run worker` to judge them."
    : "REDIS_URL not set: code rounds are off.",
);

const { httpServer } = createGameServer({
  clientOrigin: CLIENT_ORIGIN,
  reconnectGraceMs: RECONNECT_GRACE_MS,
  questions,
  ...(judge && { judge: judge.judge }),
});
httpServer.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
