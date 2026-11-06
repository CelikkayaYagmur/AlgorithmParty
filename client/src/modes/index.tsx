import type { AnswerInput, PublicQuestion } from "@shared/types";
import { ChoiceAnswer } from "./ChoiceAnswer";
import { NumberAnswer } from "./NumberAnswer";
import { OrderAnswer } from "./OrderAnswer";

// Client half of each question module: how a player enters an answer.
// The server half (validation, scoring) lives in server/src/questions/modules.

export interface AnswerProps {
  question: PublicQuestion;
  disabled: boolean;
  onSubmit: (answer: unknown) => void;
}

const INPUTS: Record<AnswerInput["kind"], React.ComponentType<AnswerProps>> = {
  number: NumberAnswer,
  choice: ChoiceAnswer,
  order: OrderAnswer,
};

export function AnswerArea(props: AnswerProps) {
  const Input = INPUTS[props.question.input.kind];
  return <Input {...props} />;
}
