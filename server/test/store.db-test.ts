// Needs the docker-compose Postgres, migrated and seeded. Run: npm run test:db
import "dotenv/config";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createDb } from "../src/db.js";
import { QUESTION_BANK } from "../src/questions/bank.js";
import { loadQuestions, saveQuestion } from "../src/questions/store.js";

const db = createDb(process.env.DATABASE_URL!);
after(() => db.$disconnect());

test("questions read back from PostgreSQL exactly as they were seeded", async () => {
  const loaded = new Map((await loadQuestions(db)).map((q) => [q.id, q]));
  for (const def of QUESTION_BANK) assert.deepEqual(loaded.get(def.id), def, def.id);
});

test("saving again updates in place: no duplicate questions or variants", async () => {
  const before = await db.questionVariant.count();
  const def = QUESTION_BANK.find((q) => q.mode === "output_prediction")!;
  await saveQuestion(db, def);
  await saveQuestion(db, def);
  assert.equal(await db.questionVariant.count(), before);
  assert.equal(await db.question.count({ where: { id: def.id } }), 1);
});
