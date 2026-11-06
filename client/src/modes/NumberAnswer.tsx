"use client";

import { useState } from "react";
import { Button, TextInput } from "@/components/ui";
import type { AnswerProps } from "./index";

export function NumberAnswer({ disabled, onSubmit }: AnswerProps) {
  const [value, setValue] = useState("");

  return (
    <form
      className="flex gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onSubmit(value);
      }}
    >
      <TextInput
        value={value}
        onChange={(e) => setValue(e.target.value)}
        inputMode="numeric"
        autoComplete="off"
        placeholder="Your answer"
        disabled={disabled}
        autoFocus
        className="font-mono text-2xl"
      />
      <Button type="submit" disabled={disabled || !value.trim()}>
        Submit
      </Button>
    </form>
  );
}
