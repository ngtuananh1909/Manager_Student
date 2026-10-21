# Problem Authoring & Verification Rules (`docs/PROBLEM_AUTHORING.md`)

## 1. Non-Negotiable Quality Rules
1. **Unique Valid Output**: Every newly authored problem must have **exactly one valid output** for every valid input so the existing standard diff judge can grade it deterministically without a custom checker.
   - If a problem could have multiple valid answers, specify a canonical tie-breaker (e.g., *"in ra chỉ số nhỏ nhất"*, *"in theo thứ tự từ điển nhỏ nhất"*).
2. **Testcase Coverage ($\ge 10$ Tests)**:
   - Minimum **10 testcases** per problem (`2 sample` + `8 hidden`).
   - Must cover:
     - **Sample tests (Tests 1–2)**: Match statement samples with clear explanations.
     - **Boundary minimum (Test 3)**: Smallest valid $N$ (e.g., $N=1$, $0$, single element).
     - **Corner / Degenerate cases (Tests 4–5)**: All equal elements, all negative, already sorted, reverse sorted, prime/power-of-two edges, disconnected graph, etc.
     - **Medium stress tests (Tests 6–7)**: Random structured inputs at mid constraints.
     - **Overflow & Max-constraint tests (Tests 8–10)**: Maximum $N$ and maximum values forcing `long long` and optimal time complexity.
3. **Compiler & Judge Verification**:
   - Reference C++17 solution (`solution.cpp`) must compile cleanly with `g++ -std=c++17 -O2 -Wall` and pass all 10 tests (`AC`, well within `timeLimit` and `memoryLimit`).
   - A naive / slow / 32-bit overflow solution (`slow_or_wrong.cpp`) must fail (`TLE` or `WA`) on the hidden tests to prove test strength.
4. **Skill Constraint**:
   - Every problem must only require skills introduced up to its attached lesson (`skills` array contains only canonical IDs from `docs/SKILLS.md`).
5. **Review Status**:
   - All newly authored problems and worked examples start with `reviewStatus: "needs_admin_review"` until approved by the teacher/admin (`"reviewed"`).
   - Past Tin học trẻ / OLP problems in Stage 9 may be referenced **by title and external link only**; never copy copyrighted contest statements.
