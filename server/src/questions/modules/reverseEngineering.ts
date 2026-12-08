import type { ModeModule } from "../types.js";
import { classicRace } from "./classicRace.js";

// Reverse Engineering: players only see inputs and outputs of a secret function
// and write a program that does the same. Judged and scored like Classic Race;
// the hidden tests catch programs that just repeat the examples.
export const reverseEngineering: ModeModule = { ...classicRace, mode: "reverse_engineering" };
