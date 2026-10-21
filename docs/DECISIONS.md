# Architectural & Pedagogical Decisions (`docs/DECISIONS.md`)

## ADR-01: Placement of `std::sort` and Custom Comparator in Stage 4 (Week 8)
- **Decision**: Introduce `std::sort` and custom comparator functions/structs (`stl_vector_pair_sort`) in **Stage 4 (Week 8, Lessons `L4_03`–`L4_05`)** rather than Stage 5.
- **Rationale**:
  1. In Stage 4 (`L4_06`–`L4_09`), students learn `binary_search`, `lower_bound`, `upper_bound`, and coordinate compression (`sort + unique + lower_bound`), which all require sorted sequences.
  2. In Stage 5 (`L5_05` Two Pointers on sorted arrays and `L5_11` Greedy Interval Scheduling / Exchange Argument), sorting by custom criteria (such as sorting intervals by right endpoint `r` ascending) is a prerequisite tool so Stage 5 lessons can focus purely on algorithmic proof and design (`max 1 newSkill` rule).

## ADR-02: Interleaving Stage 3 (Ad-hoc & Implementation) Across Weeks 6–9 and Later Stages
- **Decision**: Interleave **Stage 3 (`stage-3`, 16 lessons)** with late Stage 2 (Weeks 6–7) and early Stage 4 (Weeks 8–9), while sprinkling Ad-hoc / constructive / pruning review skills into Stages 5–9.
- **Rationale**: Pure math/number theory for 4 consecutive weeks causes beginner fatigue; alternating number theory with concrete simulation, grid direction arrays (`dx, dy`), parity invariants, and string puzzles builds implementation stamina needed for Tin học trẻ / OLP problems.

## ADR-03: Coexistence of New Stage/Lesson Model with Legacy `roadmap_topics`
- **Decision**: Store the rebuilt curriculum in `roadmap_stages`, `roadmap_lessons`, `roadmap_skills`, and `roadmap_lesson_reads` while preserving `roadmap_topics` and migrating any custom attached `problemCodes` from `topic-1`..`topic-20` into their mapped `L*` lessons via `LEGACY_TOPIC_TO_LESSON_MAP`.
- **Rationale**: Prevents any data loss for teachers who previously attached custom problems to `topic-1`..`topic-20`, while allowing clean, strict schema validation on the new 9-Stage / 168-Lesson curriculum.

## ADR-04: Explicit `"read"` vs `"solve"` Lesson Completion Type
- **Decision**: Every lesson has `completionType: "solve" | "read"`. Lessons without attached coding problems (or Stage 9 external contest references) support explicit completion via `"Mark as read"` (`roadmap_lesson_reads`), and stages without imported checkpoint problems fall back to lesson completion percentage ($\ge \text{passScore}\%$).
- **Rationale**: Eliminates the Phase 0 soft-lock bug where lessons or stages with 0 attached problems in the database permanently reported `0%` progress and blocked subsequent stages.
