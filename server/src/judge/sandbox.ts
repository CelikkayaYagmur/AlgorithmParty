import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { grade, type SandboxRun } from "./compare.js";
import type { JudgeOutcome, JudgeRequest } from "./types.js";

export const SANDBOX_IMAGE = process.env.SANDBOX_IMAGE ?? "algoparty-sandbox";
const DOCKER = process.env.DOCKER_BIN ?? "docker";
const MAX_CODE_BYTES = 20_000;
const COMPILE_ALLOWANCE_MS = 20_000;

// The doc's security rules: no network, CPU/memory/process limits, nothing
// persists. The runner gets only the capabilities it needs to drop the player's
// program to an unprivileged user (CHOWN, SETUID, SETGID) and to stop it (KILL);
// the program itself ends up with none.
function dockerArgs(name: string): string[] {
  return [
    "run", "-i", "--rm", "--name", name,
    "--network", "none",
    "--memory", "256m", "--memory-swap", "256m",
    "--cpus", "1",
    "--pids-limit", "64",
    "--read-only",
    "--tmpfs", "/tmp:rw,exec,nosuid,size=32m",
    "--cap-drop", "ALL",
    "--cap-add", "CHOWN", "--cap-add", "SETUID", "--cap-add", "SETGID", "--cap-add", "KILL",
    "--security-opt", "no-new-privileges",
    "--ulimit", "nofile=64:64",
    SANDBOX_IMAGE,
  ];
}

/** Runs a submission in a fresh container and grades it. */
export async function runInSandbox(req: JudgeRequest): Promise<JudgeOutcome> {
  if (Buffer.byteLength(req.code) > MAX_CODE_BYTES) {
    return { status: "compile_error", passed: 0, total: req.tests.length, tests: [], compileError: "Code is too long" };
  }
  const name = `algoparty-run-${randomUUID()}`;
  const wallLimitMs = COMPILE_ALLOWANCE_MS + req.tests.length * (req.timeLimitMs + 500);
  const job = JSON.stringify({
    language: req.language,
    code: req.code,
    inputs: req.tests.map((t) => t.input),
    timeLimitMs: req.timeLimitMs,
    outputLimit: 65_536,
  });

  const raw = await new Promise<string>((resolve, reject) => {
    const child = spawn(DOCKER, dockerArgs(name), { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    // Backstop if the runner itself hangs: kill the container.
    const timer = setTimeout(() => spawn(DOCKER, ["kill", name], { stdio: "ignore" }), wallLimitMs);
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`Couldn't start docker: ${e.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(`Sandbox exited with ${code}: ${stderr.trim().slice(-500)}`));
    });
    child.stdin.end(job);
  });

  const result = JSON.parse(raw) as { compileError?: string; runs?: SandboxRun[] };
  if (result.compileError !== undefined) {
    return { status: "compile_error", passed: 0, total: req.tests.length, tests: [], compileError: result.compileError.slice(0, 4000) };
  }
  return grade(req.tests, result.runs ?? []);
}
