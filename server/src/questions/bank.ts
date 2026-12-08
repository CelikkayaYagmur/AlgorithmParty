import { CODE_BANK } from "./codeBank.js";
import { REVERSE_BANK } from "./reverseBank.js";
import { GAME_BANK } from "./gameBank.js";
import type { QuestionDef } from "./types.js";

// The starting question set. Every answer was verified by running code: number
// puzzles by brute force, Output Prediction snippets in both Python and C++,
// traces with real implementations of each algorithm, and Classic Race
// solutions in the sandbox (`npm run verify:questions`).
// `npm run db:seed` loads this file into PostgreSQL.

const n = (
  id: string,
  difficulty: QuestionDef["difficulty"],
  title: string,
  prompt: string,
  answer: string,
  explanation: string,
): QuestionDef => ({
  id,
  mode: "numeric_puzzle",
  difficulty,
  title,
  prompt,
  explanation,
  variants: { any: { answer } },
});

const out = (
  id: string,
  difficulty: QuestionDef["difficulty"],
  title: string,
  explanation: string,
  variants: QuestionDef["variants"],
): QuestionDef => ({
  id,
  mode: "output_prediction",
  difficulty,
  title,
  prompt: "What does this code print?",
  explanation,
  variants,
});

/** `order` is the correct order; players get the same items shuffled. */
const trace = (
  id: string,
  difficulty: QuestionDef["difficulty"],
  title: string,
  prompt: string,
  order: string[],
  explanation: string,
  code?: string,
): QuestionDef => ({
  id,
  mode: "algorithm_trace",
  difficulty,
  title,
  prompt,
  explanation,
  variants: { any: { answer: order.join(", "), ...(code !== undefined && { code }) } },
});

const GRAPH = `A: B, D
B: A, C, E
C: B, F
D: A, E
E: B, D, F
F: C, E`;

const TREE = `        F
      /   \\
     B     G
    / \\     \\
   A   D     I
      / \\   /
     C   E H`;

export const QUESTION_BANK: QuestionDef[] = [
  // ---- Beginner ----
  n(
    "num-gauss",
    "beginner",
    "Young Gauss",
    "What is 1 + 2 + 3 + … + 100?",
    "5050",
    "Pair the ends: 1+100, 2+99, … gives 50 pairs of 101 = 5050.",
  ),
  n(
    "num-handshakes",
    "beginner",
    "Party handshakes",
    "10 people meet and everyone shakes hands with everyone else exactly once. How many handshakes happen?",
    "45",
    "Each of 10 people shakes 9 hands, but that counts every handshake twice: 10 × 9 / 2 = 45.",
  ),
  n(
    "num-sevens",
    "beginner",
    "Lucky sevens",
    "You write down every number from 1 to 100. How many times do you write the digit 7?",
    "20",
    "10 times in the ones place (7, 17, …, 97) and 10 times in the tens place (70–79). 77 counts twice.",
  ),
  n(
    "num-binary",
    "beginner",
    "Binary to decimal",
    "What is the binary number 101101 in decimal?",
    "45",
    "32 + 8 + 4 + 1 = 45.",
  ),
  n(
    "num-doubling",
    "beginner",
    "Doubling loop",
    "x starts at 1 and a loop doubles it each step. How many steps until x is greater than 1000?",
    "10",
    "2¹⁰ = 1024 is the first power of two above 1000.",
  ),
  n(
    "num-squares",
    "beginner",
    "Hidden squares",
    "A 3×3 grid is made of 9 small squares. How many squares of any size can you find in it?",
    "14",
    "9 of size 1×1, 4 of size 2×2 and 1 of size 3×3.",
  ),

  // ---- Intermediate ----
  n(
    "num-lcm",
    "intermediate",
    "Divisible by all",
    "What is the smallest positive number that is divisible by every number from 1 to 10?",
    "2520",
    "Take the highest prime powers up to 10: 2³ × 3² × 5 × 7 = 2520.",
  ),
  n(
    "num-zeros-100",
    "intermediate",
    "Factorial zeros",
    "How many zeros are at the end of 100! (100 factorial)?",
    "24",
    "Each zero needs a factor of 5 (2s are plentiful): 100/5 + 100/25 = 20 + 4 = 24.",
  ),
  n(
    "num-binary-search",
    "intermediate",
    "Binary search",
    "A sorted list has 1,000,000 items. What is the maximum number of comparisons binary search needs to find an item?",
    "20",
    "Each comparison halves the range, and 2²⁰ ≈ 1.05 million.",
  ),
  n(
    "num-stairs",
    "intermediate",
    "Climbing stairs",
    "You climb a staircase of 10 steps, taking 1 or 2 steps at a time. In how many different ways can you reach the top?",
    "89",
    "ways(n) = ways(n−1) + ways(n−2): the Fibonacci numbers. ways(10) = 89.",
  ),
  n(
    "num-fizzbuzz-sum",
    "intermediate",
    "FizzBuzz sum",
    "What is the sum of all numbers below 100 that are multiples of 3 or 5?",
    "2318",
    "Multiples of 3 (1683) + multiples of 5 (950) − multiples of 15, counted twice (315) = 2318.",
  ),
  n(
    "num-primes-50",
    "intermediate",
    "Prime count",
    "How many prime numbers are smaller than 50?",
    "15",
    "2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47.",
  ),

  // ---- Advanced ----
  n(
    "num-bst-count",
    "advanced",
    "Counting trees",
    "How many structurally different binary search trees can store the keys 1, 2, 3, 4, 5?",
    "42",
    "Pick each key as the root and multiply the counts of left and right subtrees: the Catalan number C₅ = 42.",
  ),
  n(
    "num-pow-mod",
    "advanced",
    "Last two digits",
    "What are the last two digits of 2¹⁰⁰?",
    "76",
    "2²⁰ ends in 76, and 76 × 76 also ends in 76, so every power 2²⁰ᵏ ends in 76.",
  ),
  n(
    "num-grid-paths",
    "advanced",
    "Grid paths",
    "On a 4×4 grid of squares, you walk along the lines from the top-left corner to the bottom-right corner, moving only right or down. How many different paths are there?",
    "70",
    "Every path is 4 rights and 4 downs in some order: C(8, 4) = 70.",
  ),
  n(
    "num-josephus",
    "advanced",
    "Josephus circle",
    "10 people stand in a circle, numbered 1 to 10. Starting from person 1, every second person is removed (2, 4, 6, …) until one remains. Which number survives?",
    "5",
    "Write 10 = 8 + 2. The survivor is 2 × 2 + 1 = 5.",
  ),
  n(
    "num-zeros-1000",
    "advanced",
    "Big factorial zeros",
    "How many zeros are at the end of 1000! (1000 factorial)?",
    "249",
    "Count factors of 5: 1000/5 + 1000/25 + 1000/125 + 1000/625 = 200 + 40 + 8 + 1 = 249.",
  ),

  // ---- Output Prediction (Python and C++ variants) ----
  out(
    "out-loop-sum",
    "beginner",
    "Running total",
    "range(1, 5) and i < 5 both stop before 5: 1 + 2 + 3 + 4 = 10.",
    {
      python: { code: "total = 0\nfor i in range(1, 5):\n    total += i\nprint(total)", answer: "10", options: ["10", "15", "4", "9"] },
      cpp: { code: "int total = 0;\nfor (int i = 1; i < 5; i++) {\n    total += i;\n}\ncout << total;", answer: "10", options: ["10", "15", "4", "9"] },
    },
  ),
  out(
    "out-halving",
    "beginner",
    "Halving",
    "20 \u2192 10 \u2192 5 \u2192 2 \u2192 1: four integer halvings. This is why halving loops are O(log n).",
    {
      python: { code: "n = 20\nsteps = 0\nwhile n > 1:\n    n //= 2\n    steps += 1\nprint(steps)", answer: "4", options: ["4", "5", "10", "3"] },
      cpp: { code: "int n = 20;\nint steps = 0;\nwhile (n > 1) {\n    n /= 2;\n    steps++;\n}\ncout << steps;", answer: "4", options: ["4", "5", "10", "3"] },
    },
  ),
  out(
    "out-string-index",
    "beginner",
    "Pick the letters",
    "Indexes start at 0, so index 1 is 'a'; the last character is 'y'.",
    {
      python: { code: "s = \"party\"\nprint(s[1] + s[-1])", answer: "ay", options: ["ay", "pa", "ty", "ar"] },
      cpp: { code: "string s = \"party\";\ncout << s[1] << s[s.size() - 1];", answer: "ay", options: ["ay", "pa", "ty", "ar"] },
    },
  ),
  out(
    "out-int-div",
    "beginner",
    "Quotient and remainder",
    "17 = 3 \u00d7 5 + 2. Integer division drops the fraction and % gives what's left.",
    {
      python: { code: "a = 17\nb = 5\nprint(a // b, a % b)", answer: "3 2", options: ["3 2", "3.4 2", "3 3", "2 3"] },
      cpp: { code: "int a = 17, b = 5;\ncout << a / b << \" \" << a % b;", answer: "3 2", options: ["3 2", "3.4 2", "3 3", "2 3"] },
    },
  ),
  out(
    "out-nested-loops",
    "intermediate",
    "Triangle loops",
    "The inner loop runs 0, 1, 2, 3 times: 0 + 1 + 2 + 3 = 6.",
    {
      python: { code: "count = 0\nfor i in range(4):\n    for j in range(i):\n        count += 1\nprint(count)", answer: "6", options: ["6", "16", "10", "4"] },
      cpp: { code: "int count = 0;\nfor (int i = 0; i < 4; i++) {\n    for (int j = 0; j < i; j++) {\n        count++;\n    }\n}\ncout << count;", answer: "6", options: ["6", "16", "10", "4"] },
    },
  ),
  out(
    "out-fib-rec",
    "intermediate",
    "Recursive mystery",
    "f is Fibonacci: 0, 1, 1, 2, 3, 5, 8, 13, so f(7) = 13.",
    {
      python: { code: "def f(n):\n    if n < 2:\n        return n\n    return f(n - 1) + f(n - 2)\n\nprint(f(7))", answer: "13", options: ["13", "21", "8", "7"] },
      cpp: { code: "int f(int n) {\n    if (n < 2) return n;\n    return f(n - 1) + f(n - 2);\n}\n// in main:\ncout << f(7);", answer: "13", options: ["13", "21", "8", "7"] },
    },
  ),
  out(
    "out-swap",
    "intermediate",
    "Swap and combine",
    "After the swap a[1] = 4 and a[3] = 2, so 4 \u00d7 10 + 2 = 42.",
    {
      python: { code: "a = [1, 2, 3, 4, 5]\na[1], a[3] = a[3], a[1]\nprint(a[1] * 10 + a[3])", answer: "42", options: ["42", "24", "22", "44"] },
      cpp: { code: "int a[] = {1, 2, 3, 4, 5};\nswap(a[1], a[3]);\ncout << a[1] * 10 + a[3];", answer: "42", options: ["42", "24", "22", "44"] },
    },
  ),
  out(
    "out-lowbit",
    "advanced",
    "Bit trick",
    "x & -x keeps only the lowest set bit. 12 is 1100 in binary, so the result is 100 = 4.",
    {
      python: { code: "x = 12\nprint(x & -x)", answer: "4", options: ["4", "12", "8", "0"] },
      cpp: { code: "int x = 12;\ncout << (x & -x);", answer: "4", options: ["4", "12", "8", "0"] },
    },
  ),
  out(
    "out-collatz",
    "advanced",
    "Collatz steps",
    "6 \u2192 3 \u2192 10 \u2192 5 \u2192 16 \u2192 8 \u2192 4 \u2192 2 \u2192 1 takes 8 steps.",
    {
      python: { code: "n = 6\nsteps = 0\nwhile n != 1:\n    if n % 2 == 0:\n        n //= 2\n    else:\n        n = 3 * n + 1\n    steps += 1\nprint(steps)", answer: "8", options: ["8", "6", "9", "16"] },
      cpp: { code: "int n = 6, steps = 0;\nwhile (n != 1) {\n    if (n % 2 == 0) n /= 2;\n    else n = 3 * n + 1;\n    steps++;\n}\ncout << steps;", answer: "8", options: ["8", "6", "9", "16"] },
    },
  ),
  out(
    "out-rec-print",
    "advanced",
    "Recursive ruler",
    "p(n) prints p(n\u22121), then n, then p(n\u22121) again: 1, then 121, then 1213121.",
    {
      python: { code: "def p(n):\n    if n == 0:\n        return\n    p(n - 1)\n    print(n, end=\"\")\n    p(n - 1)\n\np(3)", answer: "1213121", options: ["1213121", "3213123", "123321", "1231231"] },
      cpp: { code: "void p(int n) {\n    if (n == 0) return;\n    p(n - 1);\n    cout << n;\n    p(n - 1);\n}\n// in main:\np(3);", answer: "1213121", options: ["1213121", "3213123", "123321", "1231231"] },
    },
  ),

  // ---- Algorithm Trace ----
  trace(
    "trace-bubble-pass",
    "beginner",
    "Bubble sort, one pass",
    "Bubble sort runs on [5, 1, 4, 2, 8]. Put the numbers in the order they are in after the first full pass.",
    ["1", "4", "2", "5", "8"],
    "One pass compares neighbours left to right and swaps when needed, so the largest value (8) bubbles to the end; 5 moves up until it meets 8.",
  ),
  trace(
    "trace-selection",
    "beginner",
    "Selection sort, two passes",
    "Selection sort runs on [29, 10, 14, 37, 13]. Put the numbers in their order after the first two passes.",
    ["10", "13", "14", "37", "29"],
    "Pass 1 swaps the minimum (10) to the front; pass 2 swaps the next minimum (13) into position 2. 29 ends up where 13 was.",
  ),
  trace(
    "trace-insertion",
    "intermediate",
    "Insertion sort, part way",
    "Insertion sort runs on [4, 3, 2, 10, 12, 1, 5, 6]. Put the numbers in their order once the first 6 elements are sorted.",
    ["1", "2", "3", "4", "10", "12", "5", "6"],
    "Insertion sort grows a sorted prefix: after six elements, 1 has slid all the way to the front, while 5 and 6 haven't been touched yet.",
  ),
  trace(
    "trace-bfs",
    "intermediate",
    "Breadth-first search",
    "Run BFS from A on this graph, visiting neighbours in alphabetical order. Put the nodes in the order they are visited.",
    ["A", "B", "D", "C", "E", "F"],
    "BFS finishes every node at distance 1 (B, D) before distance 2 (C, E), then F at distance 3.",
    GRAPH,
  ),
  trace(
    "trace-dfs",
    "intermediate",
    "Depth-first search",
    "Run recursive DFS from A on this graph, visiting neighbours in alphabetical order. Put the nodes in the order they are visited.",
    ["A", "B", "C", "F", "E", "D"],
    "DFS dives as deep as it can: A → B → C → F → E → D, and only backtracks when stuck.",
    GRAPH,
  ),
  trace(
    "trace-partition",
    "advanced",
    "Quicksort partition",
    "One Lomuto partition step runs on [3, 7, 8, 6, 2, 1, 9, 5, 4] with the last element (4) as the pivot. Put the numbers in their order after this step.",
    ["3", "2", "1", "4", "7", "8", "9", "5", "6"],
    "Smaller values (3, 2, 1) are swapped to the front in the order they're found; the pivot then swaps into place right after them, sending 6 to the end.",
  ),
  trace(
    "trace-min-heap",
    "advanced",
    "Min-heap inserts",
    "Insert 5, 3, 8, 1, 9, 2 one by one into an empty binary min-heap. Put the values in the order they sit in the heap's array.",
    ["1", "3", "2", "5", "9", "8"],
    "Each insert goes to the end and sifts up past bigger parents: 1 rises to the root, and 2 swaps with its parent 8.",
  ),
  trace(
    "trace-postorder",
    "advanced",
    "Post-order traversal",
    "Put the nodes of this binary tree in post-order (left subtree, right subtree, then the node itself).",
    ["A", "C", "E", "D", "B", "H", "I", "G", "F"],
    "Post-order visits the root last: the whole left subtree (A C E D B), then the right subtree (H I G), then F.",
    TREE,
  ),

  // ---- Robot Maze, Swap Sort, Logic Puzzles ----
  ...GAME_BANK,

  // ---- Classic Race (code) ----
  ...CODE_BANK,
  ...REVERSE_BANK,
];
