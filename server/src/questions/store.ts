import type { Db } from "../db.js";
import type { Language } from "../../../shared/types.js";
import type { QuestionDef, QuestionVariant } from "./types.js";

// Converts between the game's QuestionDef and the questions / question_variants tables.

export async function loadQuestions(db: Db): Promise<QuestionDef[]> {
  const rows = await db.question.findMany({ include: { variants: true }, orderBy: { id: "asc" } });
  return rows.map((row) => ({
    id: row.id,
    mode: row.mode,
    difficulty: row.difficulty,
    title: row.title,
    prompt: row.prompt,
    explanation: row.explanation,
    variants: Object.fromEntries(
      row.variants.map((v): [Language | "any", QuestionVariant] => [
        v.language ?? "any",
        {
          answer: v.answer,
          ...(v.code !== null && { code: v.code }),
          ...(v.options.length > 0 && { options: v.options }),
        },
      ]),
    ),
  }));
}

/** Inserts or updates one question and replaces its variants. */
export async function saveQuestion(db: Db, def: QuestionDef): Promise<void> {
  const fields = {
    mode: def.mode,
    difficulty: def.difficulty,
    title: def.title,
    prompt: def.prompt,
    explanation: def.explanation,
  };
  const variants = Object.entries(def.variants).map(([key, v]) => ({
    questionId: def.id,
    language: key === "any" ? null : (key as Language),
    code: v.code ?? null,
    answer: v.answer,
    options: v.options ?? [],
  }));
  await db.$transaction([
    db.question.upsert({ where: { id: def.id }, create: { id: def.id, ...fields }, update: fields }),
    db.questionVariant.deleteMany({ where: { questionId: def.id } }),
    db.questionVariant.createMany({ data: variants }),
  ]);
}
