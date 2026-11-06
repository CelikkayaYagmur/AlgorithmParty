"""Compiles and runs one submission against every test input.

Reads a JSON job on stdin:
  {"language": "python" | "cpp", "code": str, "inputs": [str, ...],
   "timeLimitMs": int, "outputLimit": int}
Writes one JSON result on stdout:
  {"compileError": str} or {"runs": [{"stdout", "stderr", "exitCode", "timeMs", "timedOut"}, ...]}
Stops at the first time-out, so "runs" can be shorter than "inputs".

The player's program runs as uid 65534, separate from this script (root inside
the container), so it can't read or write this process's pipes or memory.
Comparing output with the expected answers happens outside the sandbox.
"""
import json
import os
import subprocess
import sys
import time

NOBODY = 65534
WORK = "/tmp/work"      # root-owned, read-only for the program
BUILD = "/tmp/build"    # owned by nobody; compiler output goes here
COMPILE_TIMEOUT_S = 15
STDERR_LIMIT = 2000


def as_nobody():
    os.setgroups([])
    os.setgid(NOBODY)
    os.setuid(NOBODY)


def read_limited(path, limit):
    with open(path, "rb") as f:
        data = f.read(limit + 1)
    text = data[:limit].decode("utf-8", errors="replace")
    return text + ("\n…(output truncated)" if len(data) > limit else "")


def run(cmd, stdin_text, timeout_s, output_limit, cwd):
    """Runs cmd as nobody with output captured to files (bounded by the tmpfs size)."""
    out_path, err_path = f"{WORK}/out", f"{WORK}/err"
    with open(out_path, "wb") as out, open(err_path, "wb") as err:
        os.chmod(out_path, 0o600)
        os.chmod(err_path, 0o600)
        start = time.monotonic()
        proc = subprocess.Popen(
            cmd, stdin=subprocess.PIPE, stdout=out, stderr=err, cwd=cwd,
            preexec_fn=as_nobody, close_fds=True, env={"PATH": "/usr/bin:/bin", "HOME": "/tmp"},
        )
        timed_out = False
        try:
            proc.communicate(stdin_text.encode(), timeout=timeout_s)
        except subprocess.TimeoutExpired:
            timed_out = True
            proc.kill()
            proc.wait()
        except BrokenPipeError:
            proc.wait()
        elapsed_ms = int((time.monotonic() - start) * 1000)
    return {
        "stdout": read_limited(out_path, output_limit),
        "stderr": read_limited(err_path, STDERR_LIMIT),
        "exitCode": proc.returncode,
        "timeMs": elapsed_ms,
        "timedOut": timed_out,
    }


def main():
    job = json.load(sys.stdin)
    language, code = job["language"], job["code"]
    timeout_s = job["timeLimitMs"] / 1000
    output_limit = job.get("outputLimit", 65536)

    os.makedirs(WORK, mode=0o755)
    os.makedirs(BUILD, mode=0o755)
    os.chown(BUILD, NOBODY, NOBODY)

    if language == "python":
        src = f"{WORK}/main.py"
        cmd = ["python3", "-I", "-S", src]
    elif language == "cpp":
        src = f"{WORK}/main.cpp"
        cmd = [f"{BUILD}/main"]
    else:
        print(json.dumps({"compileError": f"Unsupported language: {language}"}))
        return

    with open(src, "w") as f:
        f.write(code)
    os.chmod(src, 0o644)

    if language == "cpp":
        build = run(["g++", "-O2", "-std=c++17", "-o", f"{BUILD}/main", src],
                    "", COMPILE_TIMEOUT_S, 8000, BUILD)
        if build["timedOut"] or build["exitCode"] != 0:
            msg = build["stderr"] or build["stdout"] or "Compilation timed out"
            print(json.dumps({"compileError": msg.replace(f"{WORK}/", "")}))
            return

    runs = []
    for test_input in job["inputs"]:
        result = run(cmd, test_input, timeout_s, output_limit, BUILD)
        runs.append(result)
        # One time-out is enough to know; don't hold up the queue with the rest.
        if result["timedOut"]:
            break
    print(json.dumps({"runs": runs}))


if __name__ == "__main__":
    main()
