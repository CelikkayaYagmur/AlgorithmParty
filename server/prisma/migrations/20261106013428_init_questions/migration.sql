-- CreateEnum
CREATE TYPE "Mode" AS ENUM ('output_prediction', 'numeric_puzzle', 'algorithm_trace');

-- CreateEnum
CREATE TYPE "Difficulty" AS ENUM ('beginner', 'intermediate', 'advanced');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('python', 'cpp');

-- CreateTable
CREATE TABLE "questions" (
    "id" TEXT NOT NULL,
    "mode" "Mode" NOT NULL,
    "difficulty" "Difficulty" NOT NULL,
    "title" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_variants" (
    "id" SERIAL NOT NULL,
    "question_id" TEXT NOT NULL,
    "language" "Language",
    "code" TEXT,
    "answer" TEXT NOT NULL,
    "options" TEXT[],

    CONSTRAINT "question_variants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "questions_difficulty_mode_idx" ON "questions"("difficulty", "mode");

-- CreateIndex
CREATE UNIQUE INDEX "question_variants_question_id_language_key" ON "question_variants"("question_id", "language");

-- AddForeignKey
ALTER TABLE "question_variants" ADD CONSTRAINT "question_variants_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
