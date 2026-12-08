"use client";

import { useState } from "react";
import Editor from "@monaco-editor/react";
import type { CodeExample, GameState, JudgeFeedback, Language, TestFeedback } from "@shared/types";
import { CheckIcon, CrossIcon } from "@/components/icons";
import { Button, Card, ErrorText } from "@/components/ui";
import { useRoom } from "@/lib/room-context";

const MONACO_LANGUAGE: Record<Language, string> = { python: "python", cpp: "cpp" };

// The draft survives a refresh mid-round (per tab, like the session).
const draftKey = (questionId: string, language: Language) => `algoparty:draft:${questionId}:${language}`;
function loadDraft(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function saveDraft(key: string, code: string) {
  try {
    sessionStorage.setItem(key, code);
  } catch {}
}

export function CodeRound({ game }: { game: GameState }) {
  const { submitCode, codeResult, myId } = useRoom();
  const question = game.question!;
  const input = question.input.kind === "code" ? question.input : null;
  const key = draftKey(question.id, input?.language ?? "python");
  const [code, setCode] = useState(() => loadDraft(key) ?? input?.starter ?? "");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  if (!input) return null;
  const mine = myId ? game.progress?.[myId] : undefined;
  const judging = sending || mine?.judging === true;
  const solved = mine?.solved === true;
  const feedback = codeResult?.round === game.round ? codeResult : null;

  async function submit() {
    if (judging || solved) return;
    setSending(true);
    setError("");
    const res = await submitCode(game.round, code);
    setSending(false);
    if (!res.ok) setError(res.error);
  }

  return (
    <Card className="flex flex-col gap-5">
      <h2 className="text-2xl font-bold tracking-tight">{question.title}</h2>
      <p className="text-lg leading-relaxed whitespace-pre-line">{question.prompt}</p>

      {question.mode === "reverse_engineering" ? (
        <SecretExamples examples={input.examples} />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {input.examples.map((ex, i) => (
            <div key={i} className="rounded-xl border border-line bg-background p-3 font-mono text-sm">
              <p className="mb-1 font-sans text-xs font-semibold uppercase tracking-wider text-muted">Example {i + 1}</p>
              <pre className="whitespace-pre-wrap break-words">{ex.input}</pre>
              <p className="mt-1 text-muted">→ <span className="text-foreground">{ex.expected}</span></p>
            </div>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-line">
        <Editor
          height="320px"
          theme="light"
          language={MONACO_LANGUAGE[input.language]}
          value={code}
          onChange={(value) => {
            setCode(value ?? "");
            saveDraft(key, value ?? "");
          }}
          onMount={(editor, monaco) => {
            editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () =>
              document.getElementById("submit-code")?.click(),
            );
            editor.focus();
          }}
          options={{
            minimap: { enabled: false },
            fontSize: 14,
            scrollBeyondLastLine: false,
            readOnly: solved,
            tabSize: 4,
            automaticLayout: true,
          }}
          loading={<p className="p-4 text-sm text-muted">Loading editor…</p>}
        />
      </div>

      <div className="flex items-center gap-3">
        <Button id="submit-code" onClick={submit} disabled={judging || solved || !code.trim()}>
          {solved ? "Solved" : judging ? "Judging…" : "Submit"}
        </Button>
        <span className="text-sm text-muted">
          {solved
            ? "Waiting for the others…"
            : `${mine?.attempts ?? 0} ${mine?.attempts === 1 ? "attempt" : "attempts"} · ⌘/Ctrl + Enter to submit`}
        </span>
      </div>
      <ErrorText>{error}</ErrorText>
      {feedback && !judging && <Feedback feedback={feedback} />}
    </Card>
  );
}

/** Reverse Engineering: the examples are the puzzle, so show them together, easy to compare. */
function SecretExamples({ examples }: { examples: CodeExample[] }) {
  return (
    <ul className="grid gap-2 font-mono sm:grid-cols-2" aria-label="Examples of the secret rule">
      {examples.map((ex) => (
        <li key={ex.input} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border border-line bg-background px-3 py-2">
          <span className="min-w-0 text-right break-words">{ex.input}</span>
          <span className="text-muted" aria-label="becomes">→</span>
          <span className="min-w-0 font-bold break-words">{ex.expected}</span>
        </li>
      ))}
    </ul>
  );
}

function Feedback({ feedback }: { feedback: JudgeFeedback }) {
  if (feedback.status === "compile_error" || feedback.status === "error") {
    return (
      <div className="flex flex-col gap-2 rounded-xl bg-danger/10 p-4">
        <p className="font-semibold text-danger">
          {feedback.status === "compile_error" ? "Doesn't compile" : "Couldn't judge this attempt"}
        </p>
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-xs">{feedback.compileError}</pre>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className={`rounded-xl px-4 py-3 font-semibold ${feedback.status === "passed" ? "bg-success/15 text-success" : "bg-danger/10 text-danger"}`}>
        {feedback.status === "passed"
          ? `All ${feedback.total} tests passed! Points are revealed when the round ends.`
          : `${feedback.passed} of ${feedback.total} tests passed`}
      </p>
      {feedback.status === "failed" && (
        <ul className="flex flex-col gap-2">
          {feedback.tests.map((test, i) => (
            <TestRow key={i} test={test} index={i} />
          ))}
        </ul>
      )}
    </div>
  );
}

function TestRow({ test, index }: { test: TestFeedback; index: number }) {
  const label = test.hidden ? `Hidden test ${index + 1}` : `Test ${index + 1}`;
  return (
    <li className="rounded-xl border border-line px-3 py-2 text-sm">
      <div className="flex items-center gap-2">
        <span className={test.passed ? "text-success" : "text-danger"} aria-label={test.passed ? "Passed" : "Failed"}>
          {test.passed ? <CheckIcon /> : <CrossIcon />}
        </span>
        <span className="font-medium">{label}</span>
        {!test.passed && test.error && <span className="truncate text-muted">{test.error.split("\n")[0]}</span>}
      </div>
      {!test.passed && !test.hidden && (
        <div className="mt-2 grid gap-2 font-mono text-xs sm:grid-cols-3">
          <Io label="Input" value={test.input} />
          <Io label="Expected" value={test.expected} />
          <Io label="Your output" value={test.error && !test.actual ? test.error : test.actual} />
        </div>
      )}
    </li>
  );
}

function Io({ label, value }: { label: string; value: string | undefined }) {
  return (
    <div className="min-w-0 rounded-lg bg-background p-2">
      <p className="mb-1 font-sans text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words">{value || "(nothing)"}</pre>
    </div>
  );
}
