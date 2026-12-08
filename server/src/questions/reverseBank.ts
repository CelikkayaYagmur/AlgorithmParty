import type { TestCase } from "../judge/types.js";
import type { QuestionDef } from "./types.js";

// Reverse Engineering: find the secret rule from the examples, then code it.
// Players see the id, title and prompt during the round, so none of them may
// give the rule away; it is explained afterwards. Checked in the real sandbox
// by `npm run verify:questions`.

type Pair = [input: string, output: string];

const INPUTS = {
  number: {
    python: "n = int(input())\n",
    cpp: "    long long n;\n    cin >> n;\n",
  },
  pair: {
    python: "a, b = map(int, input().split())\n",
    cpp: "    long long a, b;\n    cin >> a >> b;\n",
  },
  text: {
    python: "s = input().strip()\n",
    cpp: "    string s;\n    cin >> s;\n",
  },
};

const CPP_TOP = "#include <iostream>\n#include <string>\n#include <vector>\nusing namespace std;\n\nint main() {\n";
const CPP_END = "    return 0;\n}\n";

const secret = (q: {
  id: string;
  difficulty: QuestionDef["difficulty"];
  title: string;
  kind: keyof typeof INPUTS;
  /** What inputs look like, e.g. "a whole number from 0 to 1000". */
  input: string;
  rule: string;
  /** The program after the input has been read. */
  python: string;
  cpp: string;
  examples: Pair[];
  hidden: Pair[];
}): QuestionDef => {
  const read = INPUTS[q.kind];
  const test = (hidden: boolean) => ([input, expected]: Pair): TestCase => ({ input, expected, hidden });
  return {
    id: q.id,
    mode: "reverse_engineering",
    difficulty: q.difficulty,
    title: q.title,
    prompt: `A secret rule turns each input into an output. Crack it, then write a program that does the same.\nInput: ${q.input}.`,
    explanation: q.rule,
    variants: {
      python: {
        code: `${read.python}\n# print what the secret rule gives\n`,
        answer: read.python + q.python,
      },
      cpp: {
        code: `${CPP_TOP}${read.cpp}    // print what the secret rule gives\n${CPP_END}`,
        answer: CPP_TOP + read.cpp + q.cpp + CPP_END,
      },
    },
    tests: [...q.examples.map(test(false)), ...q.hidden.map(test(true))],
  };
};

export const REVERSE_BANK: QuestionDef[] = [
  // ---- Beginner ----
  secret({
    id: "reverse-b1",
    difficulty: "beginner",
    title: "Secret machine A",
    kind: "number",
    input: "a whole number from -1000 to 1000",
    rule: "The rule: multiply the number by itself, then add 1. The outputs 1, 2, 5, 10 are the square numbers 0, 1, 4, 9 shifted up by one, and -3 giving the same as 3 is the other clue.",
    python: "print(n * n + 1)\n",
    cpp: "    cout << n * n + 1 << endl;\n",
    examples: [["0", "1"], ["1", "2"], ["2", "5"], ["3", "10"], ["10", "101"], ["-3", "10"]],
    hidden: [["7", "50"], ["-10", "101"], ["1000", "1000001"]],
  }),
  secret({
    id: "reverse-b2",
    difficulty: "beginner",
    title: "Secret machine B",
    kind: "text",
    input: "one lower-case word",
    rule: "The rule: the first letter followed by the last letter. A one-letter word uses its only letter twice.",
    python: "print(s[0] + s[-1])\n",
    cpp: "    cout << s.front() << s.back() << endl;\n",
    examples: [["python", "pn"], ["maze", "me"], ["party", "py"], ["robot", "rt"], ["go", "go"], ["a", "aa"]],
    hidden: [["algorithm", "am"], ["z", "zz"], ["level", "ll"]],
  }),
  secret({
    id: "reverse-b3",
    difficulty: "beginner",
    title: "Secret machine C",
    kind: "pair",
    input: "two whole numbers from -1000 to 1000",
    rule: "The rule: the distance between the two numbers, abs(a - b). Swapping them changes nothing, and equal numbers give 0.",
    python: "print(abs(a - b))\n",
    cpp: "    cout << (a > b ? a - b : b - a) << endl;\n",
    examples: [["3 8", "5"], ["8 3", "5"], ["4 4", "0"], ["10 1", "9"], ["-2 5", "7"], ["-6 -1", "5"]],
    hidden: [["0 0", "0"], ["-1000 1000", "2000"], ["17 -4", "21"]],
  }),

  // ---- Intermediate ----
  secret({
    id: "reverse-i1",
    difficulty: "intermediate",
    title: "Secret machine D",
    kind: "number",
    input: "a whole number from 0 to 1000000",
    rule: "The rule: how many 1s the number has in binary. Powers of two (1, 2, 8) give 1, and 7 = 111 and 255 = 11111111 are all ones.",
    python: "print(bin(n).count('1'))\n",
    cpp: "    int ones = 0;\n    for (; n > 0; n /= 2) ones += n % 2;\n    cout << ones << endl;\n",
    examples: [["0", "0"], ["1", "1"], ["2", "1"], ["3", "2"], ["7", "3"], ["8", "1"], ["10", "2"], ["255", "8"]],
    hidden: [["1023", "10"], ["1024", "1"], ["1000000", "7"], ["21", "3"]],
  }),
  secret({
    id: "reverse-i2",
    difficulty: "intermediate",
    title: "Secret machine E",
    kind: "text",
    input: "one lower-case word",
    rule: "The rule: run-length encoding. Each run of the same letter becomes the letter and the run's length. Letters that come back later start a new run.",
    python: "out = ''\ni = 0\nwhile i < len(s):\n    j = i\n    while j < len(s) and s[j] == s[i]:\n        j += 1\n    out += s[i] + str(j - i)\n    i = j\nprint(out)\n",
    cpp: "    for (size_t i = 0; i < s.size();) {\n        size_t j = i;\n        while (j < s.size() && s[j] == s[i]) j++;\n        cout << s[i] << j - i;\n        i = j;\n    }\n    cout << endl;\n",
    examples: [["aaa", "a3"], ["aab", "a2b1"], ["abc", "a1b1c1"], ["aabbaa", "a2b2a2"], ["zzzzzzzzzzzz", "z12"], ["hello", "h1e1l2o1"]],
    hidden: [["x", "x1"], ["mississippi", "m1i1s2i1s2i1p2i1"], ["bbbbbbbbbba", "b10a1"]],
  }),
  secret({
    id: "reverse-i3",
    difficulty: "intermediate",
    title: "Secret machine F",
    kind: "number",
    input: "a whole number from 0 to 1000000000",
    rule: "The rule: count the holes in the digits as they're drawn! 0, 6 and 9 have one hole and 8 has two; every other digit (4 included, here) has none. The number's value doesn't matter at all.",
    python: "print(sum({'0': 1, '6': 1, '9': 1, '8': 2}.get(d, 0) for d in str(n)))\n",
    cpp: "    int holes = 0;\n    for (char d : to_string(n)) {\n        if (d == '0' || d == '6' || d == '9') holes++;\n        if (d == '8') holes += 2;\n    }\n    cout << holes << endl;\n",
    examples: [["0", "1"], ["8", "2"], ["10", "1"], ["12345", "0"], ["66", "2"], ["77", "0"], ["88", "4"], ["1990", "3"]],
    hidden: [["6", "1"], ["1000000000", "9"], ["8096", "5"], ["4", "0"]],
  }),

  // ---- Advanced ----
  secret({
    id: "reverse-a1",
    difficulty: "advanced",
    title: "Secret machine G",
    kind: "number",
    input: "a whole number from 1 to 100000",
    rule: "The rule: how many Collatz steps it takes to reach 1 (halve even numbers; turn an odd n into 3n + 1). Powers of two go straight down: 2, 4 and 8 take 1, 2 and 3 steps.",
    python: "steps = 0\nwhile n != 1:\n    n = n // 2 if n % 2 == 0 else 3 * n + 1\n    steps += 1\nprint(steps)\n",
    cpp: "    int steps = 0;\n    while (n != 1) {\n        n = n % 2 == 0 ? n / 2 : 3 * n + 1;\n        steps++;\n    }\n    cout << steps << endl;\n",
    examples: [["1", "0"], ["2", "1"], ["3", "7"], ["4", "2"], ["5", "5"], ["6", "8"], ["7", "16"], ["8", "3"]],
    hidden: [["27", "111"], ["97", "118"], ["65536", "16"], ["10", "6"]],
  }),
  secret({
    id: "reverse-a2",
    difficulty: "advanced",
    title: "Secret machine H",
    kind: "text",
    input: "a string of digits from 1 to 9, with no digit more than 9 times in a row",
    rule: "The rule: read the digits out loud (\"look and say\"). 21 is \"one 2, one 1\", so it becomes 1211.",
    python: "out = ''\ni = 0\nwhile i < len(s):\n    j = i\n    while j < len(s) and s[j] == s[i]:\n        j += 1\n    out += str(j - i) + s[i]\n    i = j\nprint(out)\n",
    cpp: "    for (size_t i = 0; i < s.size();) {\n        size_t j = i;\n        while (j < s.size() && s[j] == s[i]) j++;\n        cout << j - i << s[i];\n        i = j;\n    }\n    cout << endl;\n",
    examples: [["1", "11"], ["11", "21"], ["21", "1211"], ["1211", "111221"], ["7", "17"], ["333", "33"]],
    hidden: [["111221", "312211"], ["5555", "45"], ["999999999", "99"], ["123", "111213"]],
  }),
  secret({
    id: "reverse-a3",
    difficulty: "advanced",
    title: "Secret machine I",
    kind: "number",
    input: "a whole number from 1 to 3999",
    rule: "The rule: how many letters the number has as a Roman numeral. 5 = V, 10 = X and 1000 = M need one; 8 = VIII needs four.",
    python: "values = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1]\nletters = 0\nfor v in values:\n    size = 2 if str(v)[0] in '49' else 1\n    letters += n // v * size\n    n %= v\nprint(letters)\n",
    cpp: "    vector<int> digitLetters = {0, 1, 2, 3, 2, 1, 2, 3, 4, 2};\n    int letters = n / 1000;\n    for (n %= 1000; n > 0; n /= 10) letters += digitLetters[n % 10];\n    cout << letters << endl;\n",
    examples: [["1", "1"], ["3", "3"], ["4", "2"], ["5", "1"], ["8", "4"], ["9", "2"], ["10", "1"], ["38", "7"], ["50", "1"], ["1000", "1"]],
    hidden: [["3888", "15"], ["1994", "7"], ["3999", "9"], ["400", "2"], ["2000", "2"]],
  }),
];
