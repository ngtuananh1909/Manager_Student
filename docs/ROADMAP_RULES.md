# Roadmap Rules & Unlock Logic (`docs/ROADMAP_RULES.md`)

## 1. Stage Parameters & Structure
- **Total Duration**: 6 months (26 weeks), `8 hours/week` (`208 total hours`).
- **Stages**: 9 Stages (`stage-1` through `stage-9`).
- **Stage Fields**:
  - `id`: `"stage-1"` .. `"stage-9"`
  - `order`: `1` .. `9`
  - `title`: Stage title
  - `weekRange`: e.g. `"Tuần 1 - 3"`
  - `monthRange`: e.g. `"Tháng 1"`
  - `goal`: Measurable outcome of the stage
  - `hoursPerWeek`: Default `8`
  - `skillGainedAtEnd`: Concrete C++ competitive programming skill summary gained upon passing the stage
  - `passScore`: Default `70` (70%, configurable per stage via admin API/UI)
  - `checkpointProblemIds`: Array of problem codes serving as the Stage Checkpoint
  - `type`: `"practice"` or `"theory-only"`

## 2. Lesson Rules
- **Total Lessons**: 168 lessons (`L1_01` .. `L9_06`).
- **Lesson Fields**:
  - `id`, `stageId`, `order`, `stageOrder`, `week`, `title`
  - `shortTheoryNote`: Concise Markdown theory note
  - `workedExample`: `{ statement, sampleInput, sampleOutput, solutionCode, explanationSteps, reviewStatus }`
  - `difficulty`: `"Dễ" | "Trung bình" | "Khó"`
  - `estimatedMinutes`: Estimated time to complete (30–180 minutes)
  - `prerequisiteIds`: Directed Acyclic Graph (DAG) of prerequisite lesson IDs
  - `newSkills`: Array of skill tags introduced in this lesson (**maximum 1 skill from Stage 2 onward**)
  - `reviewSkills`: Array of previously learned skill tags reinforced in this lesson
  - `problemIds`: Zero or more attached problem codes
  - `hints`: Step-by-step hints (never giving away the full answer at once)
  - `completionType`: `"solve"` (completed when attached problems are solved) or `"read"` (completed via the `"Mark as read"` button when `problemIds.length === 0` or designated as theory/contest reference)
  - `reviewStatus`: `"reviewed"` (for existing verified content) or `"needs_admin_review"` (for newly authored content)

## 3. DAG & Unlock Rules
1. **Strict DAG**: `prerequisiteIds` across all lessons must form a valid Directed Acyclic Graph (no self-loops, no cycles, no missing lesson IDs). The database layer (`_hasLessonCycle` and `validateRoadmapSeed`) rejects any create/update that introduces a cycle.
2. **Lesson Completion**:
   - If `lesson.completionType === "solve"` and `lesson.problemIds.length > 0`: completed when the student achieves `AC` (or $\ge$ stage `passScore`) on the required lesson problems, OR when marked read if no problems are currently attached in the DB.
   - If `lesson.completionType === "read"` (or `lesson.problemIds.length === 0`): completed when the student clicks **"Đánh dấu đã đọc" (`Mark as read`)**, persisted in `roadmap_lesson_reads`.
3. **Lesson Unlocking**:
   - A lesson is unlocked for a student if all lessons in `lesson.prerequisiteIds` are completed AND its Stage is unlocked.
   - If locked, the system computes explicit `lockReasons` (e.g., `"Cần hoàn thành bài học tiên quyết: L1_01"` or `"Cần đạt tối thiểu 70% bài kiểm tra tổng kết Chặng 1"`).
4. **Stage Checkpoint & Stage Unlocking**:
   - Stage 1 (`stage-1`) is unlocked by default.
   - Stage $K$ ($K \ge 2$) unlocks when the student passes Stage $K-1$:
     - If Stage $K-1$ has `type === "practice"` and non-empty `checkpointProblemIds` existing in the problem bank: the student's average best score across `checkpointProblemIds` must be $\ge \text{stage.passScore}\%$ (default `70%`), and at least `passScore%` of lessons in Stage $K-1$ are completed.
     - If Stage $K-1$ has `type === "theory-only"` or its checkpoint problems have not yet been imported by the admin: Stage $K-1$ is passed when $\ge \text{stage.passScore}\%$ of its lessons are completed.
   - Admin (`role === 'host'`) always has full access and preview/edit capabilities on all stages and lessons.
