import { Queue, QueueEvents } from "bullmq";
import type { Judge, JudgeOutcome, JudgeRequest } from "./types.js";

export const JUDGE_QUEUE = "judge";
const WAIT_LIMIT_MS = 120_000;

export function redisConnection(url: string) {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    ...(u.password && { password: decodeURIComponent(u.password) }),
  };
}

/**
 * The game server's side of the queue: submissions become jobs, and the promise
 * resolves when a worker finishes one. Many submissions can wait at once without
 * blocking the game server.
 */
export function createQueueJudge(redisUrl: string): { judge: Judge; close: () => Promise<void> } {
  const connection = redisConnection(redisUrl);
  const queue = new Queue<JudgeRequest, JudgeOutcome>(JUDGE_QUEUE, {
    connection,
    defaultJobOptions: { removeOnComplete: 1000, removeOnFail: 1000, attempts: 1 },
  });
  const events = new QueueEvents(JUDGE_QUEUE, { connection });

  return {
    async judge(request) {
      const job = await queue.add("submission", request);
      return (await job.waitUntilFinished(events, WAIT_LIMIT_MS)) as JudgeOutcome;
    },
    async close() {
      await events.close();
      await queue.close();
    },
  };
}
