import type { TestCase } from "../judge/types.js";
import type { QuestionDef } from "./types.js";

// Classic Race: first correct program wins. Programs read stdin and print to
// stdout. Every reference solution (both languages) is checked against every
// test in the real sandbox by `npm run verify:questions`.

const visible = (input: string, expected: string): TestCase => ({ input, expected, hidden: false });
const hidden = (input: string, expected: string): TestCase => ({ input, expected, hidden: true });

const race = (
  id: string,
  difficulty: QuestionDef["difficulty"],
  title: string,
  prompt: string,
  explanation: string,
  python: { starter: string; solution: string },
  cpp: { starter: string; solution: string },
  tests: TestCase[],
): QuestionDef => ({
  id,
  mode: "classic_race",
  difficulty,
  title,
  prompt,
  explanation,
  variants: {
    python: { code: python.starter, answer: python.solution },
    cpp: { code: cpp.starter, answer: cpp.solution },
  },
  tests,
});

const CPP_HEADER = "#include <iostream>\n#include <string>\n#include <vector>\nusing namespace std;\n\n";

export const CODE_BANK: QuestionDef[] = [
  // ---- Beginner ----
  race(
    "race-digit-sum",
    "beginner",
    "Digit sum",
    "Read a non-negative integer N and print the sum of its digits.",
    "Take digits off the end with % 10 and / 10, or just loop over the characters of the input.",
    {
      starter: "n = input().strip()\n\n# print the sum of the digits of n\n",
      solution: "n = input().strip()\nprint(sum(int(d) for d in n))\n",
    },
    {
      starter: CPP_HEADER + "int main() {\n    string n;\n    cin >> n;\n    // print the sum of the digits of n\n    return 0;\n}\n",
      solution: CPP_HEADER + "int main() {\n    string n;\n    cin >> n;\n    int s = 0;\n    for (char c : n) s += c - '0';\n    cout << s << endl;\n    return 0;\n}\n",
    },
    [visible("12345", "15"), visible("0", "0"), hidden("9", "9"), hidden("1000000", "1"), hidden("987654321", "45")],
  ),
  race(
    "race-vowels",
    "beginner",
    "Count the vowels",
    "Read one line of text and print how many vowels (a, e, i, o, u, upper or lower case) it contains.",
    "Lower-case the line once, then count characters that are in \"aeiou\".",
    {
      starter: "line = input()\n\n# print the number of vowels in line\n",
      solution: "line = input()\nprint(sum(1 for c in line.lower() if c in 'aeiou'))\n",
    },
    {
      starter: CPP_HEADER + "int main() {\n    string line;\n    getline(cin, line);\n    // print the number of vowels in line\n    return 0;\n}\n",
      solution: CPP_HEADER + "int main() {\n    string line;\n    getline(cin, line);\n    int n = 0;\n    for (char c : line) {\n        c = tolower(c);\n        if (c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u') n++;\n    }\n    cout << n << endl;\n    return 0;\n}\n",
    },
    [
      visible("Hello World", "3"),
      visible("AEIOU aeiou", "10"),
      hidden("rhythm", "0"),
      hidden("Algorithm Party", "4"),
      hidden("Programming is fun!", "5"),
    ],
  ),

  // ---- Intermediate ----
  race(
    "race-second-largest",
    "intermediate",
    "Runner-up",
    "The first line has N (2 ≤ N ≤ 100000). The second line has N integers, with at least two different values. Print the second largest distinct value.",
    "One pass with two variables (largest, runner-up) is enough; just skip values equal to the largest.",
    {
      starter: "n = int(input())\nnums = list(map(int, input().split()))\n\n# print the second largest distinct value\n",
      solution: "n = int(input())\nnums = set(map(int, input().split()))\nnums.remove(max(nums))\nprint(max(nums))\n",
    },
    {
      starter: CPP_HEADER + "int main() {\n    int n;\n    cin >> n;\n    vector<long long> nums(n);\n    for (auto& x : nums) cin >> x;\n    // print the second largest distinct value\n    return 0;\n}\n",
      solution: CPP_HEADER + "#include <climits>\n\nint main() {\n    int n;\n    cin >> n;\n    long long best = LLONG_MIN, second = LLONG_MIN;\n    for (int i = 0; i < n; i++) {\n        long long x;\n        cin >> x;\n        if (x > best) { second = best; best = x; }\n        else if (x < best && x > second) second = x;\n    }\n    cout << second << endl;\n    return 0;\n}\n",
    },
    [
      visible("5\n3 9 4 9 1", "4"),
      visible("2\n-5 -2", "-5"),
      hidden("6\n7 7 7 7 7 8", "7"),
      hidden("4\n100 -100 50 50", "50"),
      hidden("3\n1000000000 -1000000000 0", "0"),
    ],
  ),
  race(
    "race-palindrome",
    "intermediate",
    "Palindrome check",
    "Read one line. Ignoring case and every character that isn't a letter or digit, is it a palindrome? Print YES or NO.",
    "Filter to letters and digits, lower-case, then compare with its reverse (or walk two pointers inward).",
    {
      starter: "line = input()\n\n# print YES or NO\n",
      solution: "line = input()\ns = [c.lower() for c in line if c.isalnum()]\nprint('YES' if s == s[::-1] else 'NO')\n",
    },
    {
      starter: CPP_HEADER + "int main() {\n    string line;\n    getline(cin, line);\n    // print YES or NO\n    return 0;\n}\n",
      solution: CPP_HEADER + "int main() {\n    string line, s;\n    getline(cin, line);\n    for (char c : line) if (isalnum((unsigned char)c)) s += tolower(c);\n    string r(s.rbegin(), s.rend());\n    cout << (s == r ? \"YES\" : \"NO\") << endl;\n    return 0;\n}\n",
    },
    [
      visible("Racecar", "YES"),
      visible("A man, a plan, a canal: Panama", "YES"),
      hidden("hello", "NO"),
      hidden("No lemon, no melon", "YES"),
      hidden("ab2ba1", "NO"),
    ],
  ),

  // ---- Advanced ----
  race(
    "race-brackets",
    "advanced",
    "Balanced brackets",
    "Read one line made of the characters ()[]{}. Print YES if every bracket is closed in the right order, otherwise NO.",
    "Push opening brackets on a stack; each closing bracket must match the top. The stack must be empty at the end.",
    {
      starter: "s = input().strip()\n\n# print YES or NO\n",
      solution: "s = input().strip()\npairs = {')': '(', ']': '[', '}': '{'}\nstack = []\nok = True\nfor c in s:\n    if c in '([{':\n        stack.append(c)\n    elif not stack or stack.pop() != pairs[c]:\n        ok = False\n        break\nprint('YES' if ok and not stack else 'NO')\n",
    },
    {
      starter: CPP_HEADER + "int main() {\n    string s;\n    cin >> s;\n    // print YES or NO\n    return 0;\n}\n",
      solution: CPP_HEADER + "int main() {\n    string s, st;\n    cin >> s;\n    bool ok = true;\n    for (char c : s) {\n        if (c == '(' || c == '[' || c == '{') st += c;\n        else {\n            char open = c == ')' ? '(' : c == ']' ? '[' : '{';\n            if (st.empty() || st.back() != open) { ok = false; break; }\n            st.pop_back();\n        }\n    }\n    cout << (ok && st.empty() ? \"YES\" : \"NO\") << endl;\n    return 0;\n}\n",
    },
    [
      visible("([]{})", "YES"),
      visible("([)]", "NO"),
      hidden("((((", "NO"),
      hidden("{[()()]}[]", "YES"),
      hidden("}", "NO"),
      hidden("(".repeat(5000) + ")".repeat(5000), "YES"),
    ],
  ),
  race(
    "race-count-primes",
    "advanced",
    "Prime count",
    "Read N (1 ≤ N ≤ 2000000) and print how many prime numbers are ≤ N. Watch the time limit!",
    "Trial division is too slow for N = 2,000,000. The Sieve of Eratosthenes crosses out multiples of each prime in O(N log log N).",
    {
      starter: "n = int(input())\n\n# print how many primes are <= n\n",
      solution: "n = int(input())\nif n < 2:\n    print(0)\nelse:\n    sieve = bytearray([1]) * (n + 1)\n    sieve[0] = sieve[1] = 0\n    for i in range(2, int(n ** 0.5) + 1):\n        if sieve[i]:\n            sieve[i * i :: i] = bytearray(len(range(i * i, n + 1, i)))\n    print(sum(sieve))\n",
    },
    {
      starter: CPP_HEADER + "int main() {\n    int n;\n    cin >> n;\n    // print how many primes are <= n\n    return 0;\n}\n",
      solution: CPP_HEADER + "int main() {\n    int n;\n    cin >> n;\n    vector<bool> composite(n + 1, false);\n    int count = 0;\n    for (long long i = 2; i <= n; i++) {\n        if (composite[i]) continue;\n        count++;\n        for (long long j = i * i; j <= n; j += i) composite[j] = true;\n    }\n    cout << count << endl;\n    return 0;\n}\n",
    },
    [
      visible("10", "4"),
      visible("1", "0"),
      hidden("2", "1"),
      hidden("100", "25"),
      hidden("1000000", "78498"),
      hidden("2000000", "148933"),
    ],
  ),
];
