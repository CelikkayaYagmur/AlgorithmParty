// Loads the built-in question bank into PostgreSQL. Safe to re-run: questions
// are matched by id and updated in place. Questions that exist only in the
// database (added another way) are left alone.
import "dotenv/config";
import { createDb } from "../src/db.js";
import { QUESTION_BANK } from "../src/questions/bank.js";
import { saveQuestion } from "../src/questions/store.js";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Copy server/.env.example to server/.env.");
  process.exit(1);
}

const db = createDb(url);
try {
  for (const def of QUESTION_BANK) await saveQuestion(db, def);
  const [questions, variants] = await Promise.all([db.question.count(), db.questionVariant.count()]);
  console.log(`Seeded ${QUESTION_BANK.length} questions (${questions} questions, ${variants} variants in the database).`);
} finally {
  await db.$disconnect();
}
