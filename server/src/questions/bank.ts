import type { QuestionDef } from "./types.js";

// Sample questions for playtesting the game loop. Answers were checked by brute
// force. Week 3 moves these into PostgreSQL via a seed script and adds the
// Output Prediction and Algorithm Trace modes.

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
];
