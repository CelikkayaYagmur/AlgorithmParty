import type { AnswerInput, PublicQuestion } from "@shared/types";
import { ChoiceAnswer } from "./ChoiceAnswer";
import { MazeAnswer } from "./MazeAnswer";
import { NumberAnswer } from "./NumberAnswer";
import { OrderAnswer } from "./OrderAnswer";
import { SwapAnswer } from "./SwapAnswer";

// Client half of each question module: how a player enters an answer.
// The server half (validation, scoring) lives in server/src/questions/modules.

export interface AnswerProps {
  question: PublicQuestion;
  disabled: boolean;
  onSubmit: (answer: unknown) => void;
}

// Code rounds have their own screen (components/game/CodeRound.tsx).
const INPUTS: Record<Exclude<AnswerInput["kind"], "code">, React.ComponentType<AnswerProps>> = {
  number: NumberAnswer,
  choice: ChoiceAnswer,
  order: OrderAnswer,
  maze: MazeAnswer,
  swaps: SwapAnswer,
};

export function AnswerArea(props: AnswerProps) {
  const { kind } = props.question.input;
  if (kind === "code") return null;
  const Input = INPUTS[kind];
  return <Input {...props} />;
}
