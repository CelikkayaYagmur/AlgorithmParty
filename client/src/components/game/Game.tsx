"use client";

import { useState } from "react";
import type { AnswerFeedback, GameState, Player, RoomState } from "@shared/types";
import { MODE_LABELS } from "@/components/SettingsForm";
import { Button, Card, ErrorText } from "@/components/ui";
import { useRemainingMs } from "@/lib/clock";
import { useRoom } from "@/lib/room-context";
import { AnswerArea } from "@/modes";

export function Game({ room }: { room: RoomState }) {
  const game = room.game!;

  if (game.phase === "countdown") return <Countdown game={game} />;
  if (game.phase === "finished") return <FinalStandings room={room} />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="flex flex-col gap-4">
        <RoundHeader game={game} />
        {game.phase === "question" ? (
          // Keyed by round so answer state resets for each question.
          <QuestionCard key={game.round} game={game} />
        ) : (
          <RevealCard room={room} />
        )}
      </div>
      <Scoreboard room={room} />
    </div>
  );
}

function Countdown({ game }: { game: GameState }) {
  const remaining = useRemainingMs(game.phaseEndsAt);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-20 text-center">
      <p className="text-muted">Get ready: {game.roundCount} rounds</p>
      <p className="text-8xl font-black tabular-nums text-accent">{Math.max(Math.ceil(remaining / 1000), 1)}</p>
    </div>
  );
}

function RoundHeader({ game }: { game: GameState }) {
  const remaining = useRemainingMs(game.phaseEndsAt);
  const fraction = game.phaseDurationMs ? remaining / game.phaseDurationMs : 0;
  const seconds = Math.ceil(remaining / 1000);
  const isQuestion = game.phase === "question";
  const urgent = isQuestion && seconds <= 5;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-semibold">
          Round {game.round} <span className="text-muted">of {game.roundCount}</span>
          {game.question && (
            <span className="ml-2 text-muted">· {MODE_LABELS[game.question.mode].name}</span>
          )}
        </span>
        <span className={`font-mono tabular-nums ${urgent ? "text-danger" : "text-muted"}`}>
          {isQuestion ? `${seconds}s` : `Next in ${seconds}s`}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface">
        <div
          className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
            urgent ? "bg-danger" : isQuestion ? "bg-accent" : "bg-muted/40"
          }`}
          style={{ width: `${fraction * 100}%` }}
        />
      </div>
    </div>
  );
}

function QuestionCard({ game }: { game: GameState }) {
  const { submitAnswer, myId } = useRoom();
  const question = game.question!;
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  // Also covers a refresh mid-round: the server remembers we answered.
  const answered = feedback !== null || (myId !== undefined && game.answered.includes(myId));

  async function handleSubmit(answer: unknown) {
    setSending(true);
    setError("");
    const res = await submitAnswer(game.round, answer);
    setSending(false);
    if (res.ok) setFeedback(res.data);
    else setError(res.error);
  }

  return (
    <Card className="flex flex-col gap-5">
      <h2 className="text-2xl font-bold tracking-tight">{question.title}</h2>
      <p className="text-lg leading-relaxed whitespace-pre-line">{question.prompt}</p>
      {question.code && <CodeBlock code={question.code} />}

      {answered ? (
        <div
          className={`rounded-xl px-4 py-3 font-semibold ${
            feedback === null
              ? "bg-surface text-muted"
              : feedback.correct
                ? "bg-success/15 text-success"
                : "bg-danger/15 text-danger"
          }`}
        >
          {feedback === null
            ? "Answer locked in."
            : feedback.correct
              ? `Correct! +${feedback.points}`
              : "Not quite."}
          <span className="ml-2 font-normal text-muted">Waiting for the others…</span>
        </div>
      ) : (
        <AnswerArea question={question} disabled={sending} onSubmit={handleSubmit} />
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function CodeBlock({ code }: { code: string }) {
  return (
    <pre className="overflow-x-auto rounded-xl border border-line bg-background p-4 font-mono text-sm leading-relaxed">
      <code>{code}</code>
    </pre>
  );
}

function RevealCard({ room }: { room: RoomState }) {
  const reveal = room.game!.reveal!;
  const question = room.game!.question;
  const longAnswer = reveal.correctAnswer.length > 12;
  const nickname = nicknames(room.players);
  const results = [...reveal.results].sort(
    (a, b) => b.points - a.points || (a.timeMs ?? Infinity) - (b.timeMs ?? Infinity),
  );

  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">Answer</span>
        <span
          className={`font-mono font-black break-words text-success ${longAnswer ? "text-2xl" : "text-4xl"}`}
        >
          {reveal.correctAnswer}
        </span>
      </div>
      {question?.code && <CodeBlock code={question.code} />}
      <p className="rounded-xl bg-surface px-4 py-3 leading-relaxed">💡 {reveal.explanation}</p>
      <ul className="flex flex-col gap-2">
        {results.map((r) => (
          <li key={r.playerId} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
            <span className={r.correct ? "text-success" : "text-danger"}>{r.correct ? "✓" : "✗"}</span>
            <span className="truncate font-medium">{nickname.get(r.playerId) ?? "Someone"}</span>
            <span className="truncate font-mono text-muted">{r.answer ?? "no answer"}</span>
            {r.timeMs !== null && (
              <span className="text-xs text-muted tabular-nums">{(r.timeMs / 1000).toFixed(1)}s</span>
            )}
            <span className="ml-auto font-semibold tabular-nums">{r.points > 0 ? `+${r.points}` : "0"}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Scoreboard({ room }: { room: RoomState }) {
  const { myId } = useRoom();
  const game = room.game!;
  const gained = new Map(game.reveal?.results.map((r) => [r.playerId, r.points]));

  return (
    <Card className="flex h-fit flex-col gap-3">
      <h2 className="text-lg font-semibold">Scoreboard</h2>
      <ol className="flex flex-col gap-1.5">
        {ranked(room).map(({ player, score, rank }) => (
          <li
            key={player.id}
            className={`flex items-center gap-3 rounded-xl px-3 py-2 transition ${
              player.id === myId ? "bg-accent/15" : "bg-surface"
            } ${player.connected ? "" : "opacity-50"}`}
          >
            <span className="w-5 text-right text-sm text-muted tabular-nums">{rank}</span>
            <span className="truncate font-medium">{player.nickname}</span>
            {game.phase === "question" && game.answered.includes(player.id) && (
              <span className="text-xs text-success" title="Answered">
                ✓
              </span>
            )}
            <span className="ml-auto flex items-baseline gap-2 tabular-nums">
              {game.phase === "reveal" && (gained.get(player.id) ?? 0) > 0 && (
                <span className="text-xs text-success">+{gained.get(player.id)}</span>
              )}
              <span className="font-semibold">{score}</span>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function FinalStandings({ room }: { room: RoomState }) {
  const { myId, backToLobby } = useRoom();
  const [error, setError] = useState("");
  const isHost = room.players.some((p) => p.id === myId && p.isHost);
  const standings = ranked(room);
  const medals = ["🥇", "🥈", "🥉"];

  return (
    <Card className="mx-auto flex w-full max-w-lg flex-col gap-6 text-center">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-muted">Final standings</p>
        <p className="mt-2 text-3xl font-black">{standings[0]?.player.nickname} wins!</p>
      </div>
      <ol className="flex flex-col gap-2 text-left">
        {standings.map(({ player, score, rank }) => (
          <li
            key={player.id}
            className={`flex items-center gap-3 rounded-xl px-4 py-3 ${
              rank === 1 ? "bg-accent/20 text-lg font-bold" : "bg-surface"
            }`}
          >
            <span className="w-7 text-center">{medals[rank - 1] ?? rank}</span>
            <span className="truncate">{player.nickname}</span>
            {player.id === myId && <span className="text-xs text-muted">you</span>}
            <span className="ml-auto font-semibold tabular-nums">{score}</span>
          </li>
        ))}
      </ol>
      <ErrorText>{error}</ErrorText>
      {isHost ? (
        <Button
          onClick={async () => {
            const res = await backToLobby();
            if (!res.ok) setError(res.error);
          }}
        >
          Back to lobby
        </Button>
      ) : (
        <p className="text-sm text-muted">Waiting for the host to start another match…</p>
      )}
    </Card>
  );
}

/** Players by score (ties share a rank), then by name. */
function ranked(room: RoomState) {
  const scores = room.game?.scores ?? {};
  const sorted = [...room.players]
    .map((player) => ({ player, score: scores[player.id] ?? 0 }))
    .sort((a, b) => b.score - a.score || a.player.nickname.localeCompare(b.player.nickname));
  return sorted.map((entry) => ({
    ...entry,
    rank: sorted.findIndex((e) => e.score === entry.score) + 1,
  }));
}

function nicknames(players: Player[]) {
  return new Map(players.map((p) => [p.id, p.nickname]));
}
