import type { QuestionDef } from "./types.js";

// Game-like, no-code modes, mostly for beginners: Robot Maze, Swap Sort and
// Logic Puzzles. Maze minimums come from a breadth-first search over every
// possible command, swap minimums are inversion counts, and every logic answer
// was brute-forced (search, simulation or DP); `npm test` re-checks the mazes
// and swaps against the game's own simulator.

const maze = (
  id: string,
  difficulty: QuestionDef["difficulty"],
  title: string,
  grid: string[],
  shortest: string,
): QuestionDef => ({
  id,
  mode: "robot_maze",
  difficulty,
  title,
  prompt:
    "Program the robot 🤖 to stop on the flag 🏁. Each command moves it 1–9 squares in a straight line; walls and edges crash it. Fewest commands earns a ⭐ bonus.",
  explanation: `Fewest commands means fewest turns: long straight runs beat zig-zagging. One shortest program: ${shortest}.`,
  variants: { any: { answer: shortest, options: grid } },
});

const swaps = (id: string, difficulty: QuestionDef["difficulty"], cards: number[], minimum: number): QuestionDef => ({
  id,
  mode: "swap_sort",
  difficulty,
  title: `Sort ${cards.length} cards`,
  prompt: "Sort the cards from smallest to largest by swapping neighbours. Use as few swaps as you can: the minimum earns a ⭐ bonus.",
  explanation: `Every neighbour swap fixes exactly one out-of-order pair, so the minimum is the number of such pairs: ${minimum}. That's exactly the swaps bubble sort makes.`,
  variants: { any: { answer: String(minimum), options: cards.map(String) } },
});

const logic = (
  id: string,
  difficulty: QuestionDef["difficulty"],
  title: string,
  prompt: string,
  answer: string,
  explanation: string,
  options?: string[],
): QuestionDef => ({
  id,
  mode: "logic_puzzle",
  difficulty,
  title,
  prompt,
  explanation,
  variants: { any: { answer, ...(options && { options }) } },
});

export const GAME_BANK: QuestionDef[] = [
  // ---- Robot Maze ----
  maze(
    "maze-first-steps",
    "beginner",
    "First steps",
    [
      "S...#",
      "###.#",
      "....#",
      ".####",
      "....G",
    ],
    "\u21923 \u21932 \u21903 \u21932 \u21924",
  ),
  maze(
    "maze-zigzag",
    "beginner",
    "Zig-zag",
    [
      "S#...",
      ".#.#.",
      ".#.#.",
      ".#.#.",
      "...#G",
    ],
    "\u21934 \u21922 \u21914 \u21922 \u21934",
  ),
  maze(
    "maze-around",
    "beginner",
    "Around the block",
    [
      ".....",
      ".###.",
      ".#G#.",
      ".#.#.",
      "S#...",
    ],
    "\u21914 \u21924 \u21934 \u21902 \u21912",
  ),
  maze(
    "maze-spiral",
    "intermediate",
    "Spiral",
    [
      "S......",
      "######.",
      ".......",
      ".######",
      ".#G....",
      ".#####.",
      ".......",
    ],
    "\u21926 \u21932 \u21906 \u21934 \u21926 \u21912 \u21904",
  ),
  maze(
    "maze-shortcut",
    "intermediate",
    "Find the shortcut",
    [
      "S..#...",
      ".#.#.#.",
      ".#...#.",
      ".#####.",
      ".......",
      "#####.#",
      "G......",
    ],
    "\u21934 \u21925 \u21932 \u21905",
  ),
  maze(
    "maze-labyrinth",
    "advanced",
    "Labyrinth",
    [
      "S.#.....",
      ".##.###.",
      "....#...",
      "###.#.##",
      "....#...",
      ".####.#.",
      ".#....#.",
      "...##.#G",
    ],
    "\u21932 \u21923 \u21912 \u21924 \u21932 \u21902 \u21932 \u21922 \u21933",
  ),
  maze(
    "maze-long-way",
    "advanced",
    "The long way",
    [
      "S.......",
      "#######.",
      "........",
      ".#######",
      "........",
      "#######.",
      "G#......",
      ".......#",
    ],
    "\u21927 \u21932 \u21907 \u21932 \u21927 \u21932 \u21901 \u21931 \u21906 \u21911",
  ),

  // ---- Swap Sort ----
  swaps("swap-four", "beginner", [3, 1, 4, 2], 3),
  swaps("swap-five", "beginner", [2, 5, 1, 4, 3], 5),
  swaps("swap-reverse", "beginner", [4, 3, 2, 1], 6),
  swaps("swap-six", "intermediate", [6, 2, 5, 1, 4, 3], 10),
  swaps("swap-almost", "intermediate", [1, 2, 6, 4, 5, 3], 5),
  swaps("swap-seven", "advanced", [7, 3, 6, 1, 5, 2, 4], 14),
  swaps("swap-eight", "advanced", [5, 8, 2, 7, 1, 6, 3, 4], 17),

  // ---- Logic Puzzles ----
  logic(
    "logic-river",
    "beginner",
    "River crossing",
    "A farmer must take a wolf, a goat and a cabbage across a river. The boat holds the farmer and one of them. Left alone, the wolf eats the goat and the goat eats the cabbage. What is the fewest number of boat trips (counting each way)?",
    "7",
    "Goat over, back, wolf over, bring the goat back, cabbage over, back, goat over: 7 trips. The trick is taking something back.",
    ["7", "5", "9", "11"],
  ),
  logic(
    "logic-nine-balls",
    "beginner",
    "The heavy ball",
    "9 balls look identical, but one is slightly heavier. Using a balance scale, how many weighings do you need to be sure which ball it is?",
    "2",
    "Split into three groups of 3. One weighing finds the heavy group (if the pans balance, it's the group left off); a second finds the ball. Each weighing has 3 outcomes, so 9 balls need only 2.",
    ["2", "1", "3", "4"],
  ),
  logic(
    "logic-snail",
    "beginner",
    "Snail in a well",
    "A snail is at the bottom of a 10 m well. Every day it climbs 3 m, and every night it slips back 2 m. On which day does it reach the top?",
    "8",
    "After 7 days and nights it's at 7 m. On day 8 it climbs the last 3 m and is out before it can slip back. Not day 10!",
  ),
  logic(
    "logic-bridge",
    "intermediate",
    "Bridge at night",
    "Four people must cross a bridge at night with one torch. At most two can cross at a time, a pair walks at the slower one's speed, and the torch has to be carried every time. They take 1, 2, 5 and 10 minutes. What is the fewest minutes for everyone to cross?",
    "17",
    "1 and 2 cross (2), 1 returns (1), 5 and 10 cross together (10), 2 returns (2), 1 and 2 cross (2): 17. Send the two slowest together.",
  ),
  logic(
    "logic-doors",
    "intermediate",
    "100 doors",
    "100 doors are closed. On pass 1 you flip every door, on pass 2 every 2nd door, on pass 3 every 3rd, and so on up to pass 100. How many doors are open at the end?",
    "10",
    "A door is flipped once for each of its divisors. Only perfect squares have an odd number of divisors, so doors 1, 4, 9, …, 100 stay open: 10 doors.",
  ),
  logic(
    "logic-eggs",
    "advanced",
    "Two eggs, 100 floors",
    "You have two eggs and a 100-floor building, and want the highest floor an egg survives a drop from. A broken egg can't be reused. What is the fewest drops that guarantees the answer?",
    "14",
    "Drop the first egg from floors 14, 27, 39, … (each gap one smaller), then go up one floor at a time with the second. 14 + 13 + … + 1 ≥ 100, so 14 drops is enough, and 13 isn't.",
  ),
  logic(
    "logic-twelve-coins",
    "advanced",
    "The fake coin",
    "12 coins look identical, but one is fake: it's either heavier or lighter, you don't know which. With a balance scale, how many weighings guarantee finding the fake and whether it's heavier or lighter?",
    "3",
    "There are 24 possibilities (12 coins × heavier/lighter). Each weighing has 3 outcomes: 2 weighings give only 9, 3 give 27 ≥ 24. A clever 4-4-4 split makes 3 work.",
    ["3", "2", "4", "5"],
  ),
  logic(
    "logic-ants",
    "advanced",
    "Ants on a stick",
    "Ants are placed anywhere on a 100 cm stick, each facing left or right, all walking at 1 cm per second. When two ants meet, both turn around. Ants fall off at the ends. What is the longest it can take, in seconds, until every ant has fallen off?",
    "100",
    "Two ants bouncing off each other look exactly like two ants walking through each other. So it's as if every ant just walks straight off the stick: at most 100 seconds.",
  ),
];
