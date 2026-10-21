# Roadmap Curriculum Content (`docs/ROADMAP_CONTENT.md`)

## Overview
- **Duration**: 6 months (26 weeks), `8 hours/week` = `208 total hours`
- **Language**: C++ (`g++ -std=c++17 -O2`)
- **Audience**: Beginners from zero aiming at Tin học trẻ & Olympic Tin học (OLP), class of 40–50 students
- **Stages**: 9 Stages (`stage-1` .. `stage-9`)
- **Lessons**: 168 Lessons (`L1_01` .. `L9_06`)
- **Skills**: 42 Canonical Skills (`docs/SKILLS.md`)

## Seed File Architecture (`server/seeds/roadmap/`)
Content is organized into clean, modular seed files so teachers/admins can easily edit or extend lessons:
- `server/seeds/roadmap/skillsSeed.cjs` — 42 canonical skill definitions (`SKILLS_SEED`).
- `server/seeds/roadmap/stagesSeed.cjs` — 9 stage definitions (`STAGES_SEED`) with `weekRange`, `monthRange`, `goal`, `hoursPerWeek`, `skillGainedAtEnd`, `passScore`, `checkpointProblemIds`, `type`.
- `server/seeds/roadmap/existingProblemsSeed.cjs` — The 12 verified `RM_*` problems (`RM_FASTIO`, `RM_COMPARE`, `RM_LOGIC`, `RM_TICKET`, `RM_LOOPSUM`, `RM_DIVISORS`, `RM_PRIME`, `RM_TWOPOINTERS`, `RM_GREEDY`, `RM_FROGJUMP`, `RM_MAXSUBARRAY`, `RM_DIJKSTRA`) with 10 deterministic testcases each, plus non-destructive skill/role mapping for existing DB problems (`CAU1`..`HANHTRINH`, etc.) and legacy `topic-1`..`topic-20` migration map.
- `server/seeds/roadmap/stage1LessonsSeed.cjs` — 24 lessons of Stage 1 (`L1_01`..`L1_24`).
- `server/seeds/roadmap/stages2To9LessonsSeed.cjs` — 144 lessons of Stages 2–9 (`L2_01`..`L9_06`).
- `server/seeds/roadmap/lessonsSeed.cjs` — Combined 168-lesson ordered array (`LESSONS_SEED`).
- `server/seeds/roadmap/index.cjs` — Validator (`validateRoadmapSeed()`) and non-destructive migration (`migrateAndSeedRoadmapState()`).

## Stage Summary Table

| Stage | Order | Title | Weeks | Months | Lessons | Hours | Default Pass Score | Checkpoint Problems |
|---|---|---|---|---|---|---|---|---|
| `stage-1` | 1 | Chặng 1: Nền tảng C++ & Tư duy Lập trình | Tuần 1 - 3 | Tháng 1 | 24 (`L1_01`..`L1_24`) | 24h | 70% | `RM_TICKET`, `RM_LOOPSUM` |
| `stage-2` | 2 | Chặng 2: Số học & Toán học Cơ bản | Tuần 3 - 7 | Tháng 1 - 2 | 24 (`L2_01`..`L2_24`) | 28h | 70% | `RM_DIVISORS`, `RM_PRIME` |
| `stage-3` | 3 | Chặng 3: Kỹ thuật Ad-hoc, Mô phỏng & Quan sát | Tuần 6 - 9 | Tháng 2 - 3 | 16 (`L3_01`..`L3_16`) | 16h | 70% | `CAU2`, `SODACBIET` |
| `stage-4` | 4 | Chặng 4: Thư viện Chuẩn C++ (STL) & Cấu trúc Dữ liệu Cơ bản | Tuần 8 - 11 | Tháng 2 - 3 | 20 (`L4_01`..`L4_20`) | 24h | 70% | `SODEP`, `DOANCON` |
| `stage-5` | 5 | Chặng 5: Kỹ thuật Thiết kế Thuật toán Cốt lõi | Tuần 10 - 14 | Tháng 3 - 4 | 22 (`L5_01`..`L5_22`) | 28h | 70% | `RM_TWOPOINTERS`, `RM_GREEDY` |
| `stage-6` | 6 | Chặng 6: Quy hoạch Động (Dynamic Programming) | Tuần 14 - 18 | Tháng 4 - 5 | 22 (`L6_01`..`L6_22`) | 32h | 70% | `RM_FROGJUMP`, `RM_MAXSUBARRAY` |
| `stage-7` | 7 | Chặng 7: Lý thuyết Đồ thị & Thuật toán trên Cây | Tuần 18 - 22 | Tháng 5 - 6 | 20 (`L7_01`..`L7_20`) | 28h | 70% | `RM_DIJKSTRA`, `HANHTRINH` |
| `stage-8` | 8 | Chặng 8: Cấu trúc Dữ liệu & Thuật toán Nâng cao | Tuần 22 - 26 | Tháng 6 | 14 (`L8_01`..`L8_14`) | 20h | 70% | `DELNUM` |
| `stage-9` | 9 | Chặng 9: Luyện đề Tổng hợp & Thi thử Tin học trẻ / OLP | Tuần 24 - 26 | Tháng 6 | 6 (`L9_01`..`L9_06`) | 8h | 70% | `RM_MAXSUBARRAY`, `RM_DIJKSTRA` |

## Reused `RM_*` Problems (12 Problems, 10 Tests Each)
1. `RM_FASTIO` (`prob-rm-fastio`) — `L1_02` (`cpp_io_structure`, `cpp_types_overflow`), `role: "practice"`, `reviewStatus: "reviewed"`
2. `RM_COMPARE` (`prob-rm-compare`) — `L1_06` (`cpp_conditionals`), `role: "practice"`, `reviewStatus: "reviewed"`
3. `RM_LOGIC` (`prob-rm-logic`) — `L1_07` (`cpp_conditionals`), `role: "practice"`, `reviewStatus: "reviewed"`
4. `RM_TICKET` (`prob-rm-ticket`) — `L1_08` & Stage 1 Checkpoint (`cpp_conditionals`, `cpp_arithmetic_mod`), `role: "checkpoint"`, `reviewStatus: "reviewed"`
5. `RM_LOOPSUM` (`prob-rm-loopsum`) — `L1_09` & Stage 1 Checkpoint (`cpp_loops_1d`, `cpp_types_overflow`), `role: "checkpoint"`, `reviewStatus: "reviewed"`
6. `RM_DIVISORS` (`prob-rm-divisors`) — `L2_02` & Stage 2 Checkpoint (`nt_divisors_sqrt`), `role: "checkpoint"`, `reviewStatus: "reviewed"`
7. `RM_PRIME` (`prob-rm-prime`) — `L2_07` & Stage 2 Checkpoint (`nt_divisors_sqrt`), `role: "checkpoint"`, `reviewStatus: "reviewed"`
8. `RM_TWOPOINTERS` (`prob-rm-twopointers`) — `L5_05` & Stage 5 Checkpoint (`two_pointers_window`), `role: "checkpoint"`, `reviewStatus: "reviewed"`
9. `RM_GREEDY` (`prob-rm-greedy`) — `L5_11` & Stage 5 Checkpoint (`greedy_strategies`, `stl_vector_pair_sort`), `role: "checkpoint"`, `reviewStatus: "reviewed"`
10. `RM_FROGJUMP` (`prob-rm-frogjump`) — `L6_03` & Stage 6 Checkpoint (`dp_1d_foundations`), `role: "checkpoint"`, `reviewStatus: "reviewed"`
11. `RM_MAXSUBARRAY` (`prob-rm-maxsubarray`) — `L6_04` & Stage 6 Checkpoint (`dp_1d_foundations`), `role: "checkpoint"`, `reviewStatus: "reviewed"`
12. `RM_DIJKSTRA` (`prob-rm-dijkstra`) — `L7_09` & Stage 7 Checkpoint (`graph_shortest_paths`), `role: "checkpoint"`, `reviewStatus: "reviewed"`
