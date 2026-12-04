# Question generator prompt

Copy everything inside the box below (also saved as `prompt_question_generate.txt` in the project folder)
into ChatGPT, Claude, Gemini or another AI chat. Change the **MY REQUEST** section, send it, and paste the
JSON reply into **Admin → Problem & tests → Import problem from JSON**.

Set **Answer style** to `FUNCTION` for a HackerRank-style question (candidates complete a function), or
`PROGRAM` for a classic stdin/stdout program.

````text
You are an expert competitive-programming problem setter. Create ONE coding problem for a timed
assessment, with test cases, and return it as ONE JSON object in the exact format below.

=== MY REQUEST ===
Topic / idea: <e.g. "arrays – maximum subarray sum", or "any", or describe your own problem>
Difficulty: <easy | medium | hard>
Candidate level: <e.g. freshers / 1-2 years experience>
Time to solve: <e.g. 30 minutes>
Answer style: FUNCTION        (FUNCTION = HackerRank-style function to complete, PROGRAM = full program reading stdin)
Number of public sample tests: 2
Number of hidden tests: 8
Extra notes: <optional, e.g. "story about a library", "no graphs">
==================

HOW THE PLATFORM RUNS CODE (the problem MUST fit this):
- Candidates use C, C++, Java, Python 3 or JavaScript (Node.js).
- FUNCTION style: candidates only write one function. The platform passes the arguments, calls the
  function, and checks what it returns. You define the function with these types ONLY:
    int, long, bool, string, int[], long[], string[], int[][]
  (no floats/doubles, no chars, no objects; a string is one line of text without line breaks).
  The function must have 1 to 8 parameters. Use camelCase names such as twoSum, nums, target.
- PROGRAM style: the program reads ALL input from stdin and prints the answer to stdout.
- Grading is an EXACT match of the returned/printed value. There is NO special checker, so:
  * the answer for every input must be UNIQUE (if several answers could be valid, add a rule that
    picks exactly one, e.g. "return the smallest index", "return the indices in increasing order");
  * avoid floating-point answers;
  * say exactly what to return for edge cases (e.g. "return -1 if no answer exists").
- Default limits: 2000 ms per test and 256 MB. Choose constraints so that the intended solution
  runs well within the limit in Python, and a clearly too-slow approach (if any) fails.

TEST CASE RULES:
- Public samples ("hidden": false) are shown to candidates: keep them small and illustrative.
- Hidden tests ("hidden": true) must cover: minimum-size input, edge cases (zeros, negatives,
  duplicates, all-equal values, empty arrays if the constraints allow them), typical cases, tricky
  cases that break common wrong solutions, and 1-2 larger cases.
- EVERY expected answer MUST be correct. Keep each test SHORT enough to write fully inside the JSON
  (at most ~50 numbers per test). Never write "..." or placeholders, and never describe a test
  instead of writing it.
- Before writing each answer, compute it carefully with your reference solution and double-check it
  step by step. If you can execute code, RUN the reference solution on every test and copy its output.
- All values must respect the stated constraints and the declared types (int = 32-bit).

OUTPUT FORMAT — reply with ONLY this JSON object, nothing before or after it.

For FUNCTION style:
{
  "title": "Two Sum",
  "description": "The full problem statement. Plain text; separate paragraphs with \n\n.",
  "inputFormat": "Describe each parameter, e.g. nums: array of integers\ntarget: integer",
  "outputFormat": "Describe exactly what the function returns.",
  "constraints": "One constraint per line, e.g. 2 <= nums.length <= 10^4\n-10^9 <= nums[i] <= 10^9",
  "examples": "Explain why the sample answers are correct.",
  "timeLimitMs": 2000,
  "memoryLimitMb": 256,
  "function": {
    "name": "twoSum",
    "params": [ { "name": "nums", "type": "int[]" }, { "name": "target", "type": "int" } ],
    "returnType": "int[]"
  },
  "tests": [
    { "args": { "nums": [2, 7, 11, 15], "target": 9 }, "returns": [0, 1], "hidden": false },
    { "args": { "nums": [3, 2, 4], "target": 6 }, "returns": [1, 2], "hidden": true }
  ],
  "referenceSolution": "Complete, correct Python 3 function with the same name and parameters."
}
- "args" has one entry per parameter, using JSON values: numbers, true/false, "text",
  [arrays], and [[rows]] for int[][] (every row the same length).
- "returns" is the exact value the function must return, as a JSON value of the return type.

For PROGRAM style: the same object WITHOUT "function", and each test is
    { "input": "3\n1 2 3\n", "expected": "6\n", "hidden": false }
  where "input" / "expected" are the exact stdin / stdout text, each ending with \n.
  "referenceSolution" is then a complete Python 3 program that reads stdin and prints the answer.

JSON RULES:
- Valid JSON only: double quotes, no comments, no trailing commas.
- Inside strings, write line breaks as \n and escape double quotes as \".
- List the public samples first, then the hidden tests.
````

## After pasting

1. In the admin panel, open **Problem & tests**, expand **Import problem from JSON**, paste the reply,
   and click **Fill form from JSON**. Each test shows a green ✓ preview (or a red ⚠ explaining what is wrong).
2. Review the form, then click **Save problem & tests**. The question is also kept in the **Question library**.
3. **Check the AI's answers before the real test.** Start the session, join from your phone as `checker`,
   paste the `referenceSolution` (it is not imported; candidates never see it), choose Python 3, and click
   **Submit**. Every test must pass. If one fails, fix that test (or ask the AI to recheck it) and save again.
   Then click **New session…** with "keep problem" so `checker` is not in the results.
