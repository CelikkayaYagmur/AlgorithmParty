// Judge worker: takes submissions off the Redis queue and runs each one in a
// throwaway sandbox container. Run several of these to judge faster.
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { Worker } from "bullmq";
import { JUDGE_QUEUE, redisConnection } from "./judge/queue.js";
import { SANDBOX_IMAGE, runInSandbox } from "./judge/sandbox.js";
import type { JudgeOutcome, JudgeRequest } from "./judge/types.js";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
const CONCURRENCY = Number(process.env.JUDGE_CONCURRENCY ?? 2);

try {
  execFileSync(process.env.DOCKER_BIN ?? "docker", ["image", "inspect", SANDBOX_IMAGE], { stdio: "ignore" });
} catch {
  console.error(`Sandbox image "${SANDBOX_IMAGE}" not found (or docker isn't on PATH). Run \`npm run sandbox:build\`.`);
  process.exit(1);
}

const worker = new Worker<JudgeRequest, JudgeOutcome>(
  JUDGE_QUEUE,
  async (job) => runInSandbox(job.data),
  { connection: redisConnection(REDIS_URL), concurrency: CONCURRENCY },
);
worker.on("completed", (job, res) => console.log(`judged ${job.id}: ${res.status} ${res.passed}/${res.total}`));
worker.on("failed", (job, err) => console.error(`job ${job?.id} failed: ${err.message}`));
console.log(`Judge worker ready (concurrency ${CONCURRENCY}, image ${SANDBOX_IMAGE}).`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await worker.close();
    process.exit(0);
  });
}
