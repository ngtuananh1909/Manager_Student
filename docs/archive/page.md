# FRONTEND PAGE INVENTORY - SCHOOLJUDGE LAN

Updated: 2026-11-27
Workspace: /mnt/data/Documents/Manager_Student

---

## 1) Tong quan nhanh

- Setup/Auth screens: 3
- Student screen components dang duoc mount: 11
- Teacher screen components dang duoc mount: 12
- Tong unique screen components toan app (gom ca setup/auth): 24
- StudentDashboard ton tai trong code nhung chua route/mount

Ghi chu:
- Shell dieu huong tong la DesktopShell + KeepAliveViews
- Route nguon su that nam o src/App.tsx
- Co legacy alias route cho teacher de backward compatibility

---

## 2) Route map dang active

## 2.1 Setup/Auth (render theo state, khong qua URL route rieng)

1. DeviceRoleSetup
2. FirstRunSetup (chi host + first run + chua login)
3. LoginView

## 2.2 Student URL routes

1. /contests
2. /problems
3. /workspace
4. /roadmap
5. /arena
6. /sandbox
7. /leaderboard
8. /submissions
9. /badges
10. /transcript
11. /contests/:contestId
12. /contests/:contestId/problem/:problemId
13. /problem-detail

Redirect:
- / -> /contests khi role user

## 2.3 Teacher URL routes

1. /teacher/contests
2. /teacher/problems
3. /teacher/roadmap
4. /teacher/students
5. /teacher/leaderboard
6. /teacher/transcript
7. /teacher/anti-cheat
8. /teacher/classes
9. /teacher/statistics
10. /teacher/achievements
11. /teacher/settings
12. /teacher/live-monitor

Alias:
- /live-monitor -> /teacher/live-monitor

Redirect:
- / -> /teacher/contests khi role host

## 2.4 Legacy alias teacher van duoc normalize

1. /contests-manage
2. /problems-manage
3. /roadmap-manage
4. /students
5. /live-monitor
6. /anti-cheat
7. /classes
8. /statistics
9. /achievements-manage
10. /settings

---

## 3) Core shell va frontend systems

## 3.1 Shell + navigation

- DesktopShell:
  - Sidebar role-based (student/teacher)
  - Top header
  - Command palette
  - User menu, avatar/cosmetics
  - Status bar
- KeepAliveViews:
  - Keep state/scroll/tab DOM khi chuyen page
  - Volatile routes cho exam/live monitor

## 3.2 Context layers

- ThemeProvider:
  - theme mode, reduced motion, 3D level, custom theme policy
- NetworkProvider:
  - serverUrl, socket lifecycle, ping latency, LAN detect
- AuthProvider:
  - token restore, me profile, login/register/logout, setup admin

## 3.3 Visual/motion stack

- Cozy ambient backdrop
- GSAP animation tren nhieu view student
- VFX overlays (fullscreen, editor power mode, celebration)
- Auto update notification modal

## 3.4 Common reusable UI blocks

- StatementViewer (doc/statement renderer)
- ResizableSplitPane (statement <-> editor)
- DiffViewer (expected vs actual)
- VerdictBadge
- ExamLockOverlay
- LANDiscoveryModal
- ExternalIdeModal

---

## 4) Setup/Auth screens (chi tiet)

## 4.1 DeviceRoleSetup

- Muc dich:
  - Chon may host hoac student truoc khi vao auth flow
- Layout chinh:
  - Hero + 2 role cards
  - Theme switcher
  - Background visual
- Tuong tac:
  - Chon role
  - Luu localStorage role
  - Goi electronAPI role (neu co)

## 4.2 FirstRunSetup

- Muc dich:
  - Khoi tao admin dau tien cho he thong
- Layout chinh:
  - Form serverName/fullName/username/password/className
  - Validation message
- Tuong tac:
  - Submit setup
  - Xu ly loi setup

## 4.3 LoginView

- Muc dich:
  - Dang nhap, dang ky, cau hinh network mode
- Layout chinh:
  - Login/Register panel
  - Network mode pill
  - LAN discovery modal
  - 3D canvas/background
- Tuong tac:
  - login/register
  - chon LAN/Internet
  - mo network modal

---

## 5) Student screens (chi tiet)

## 5.1 ContestsView

- Muc dich:
  - Phong thi, danh sach ky thi, vao phong thi, virtual contest
- Layout chinh:
  - Contest list + tab filter all/running/ended
  - Join modal (class + pin)
  - Active contest arena
  - Optional contest pdf/statement view
- Tuong tac:
  - join contest
  - khoi phuc phien thi theo URL
  - lock status, extra time, suspended/reopened qua socket

## 5.2 ProblemDetail

- Muc dich:
  - Man hinh lam bai chinh (exam/free)
- Layout chinh:
  - Monaco editor
  - StatementViewer
  - ResizableSplitPane
  - IDE studio panels: workspace tree, build messages, complexity, simulator
  - Result/verdict/detail testcase
- Tuong tac:
  - compile check
  - custom run
  - submit
  - socket progress/result
  - autosave draft
  - full viewport IDE mode
  - anti-cheat va exam lock overlay

## 5.3 ProblemsView

- Muc dich:
  - Kho bai tap luyen tap
- Layout chinh:
  - Search + filter (do kho/chu de/status)
  - Problem cards/list
  - Progress/tong quan
- Tuong tac:
  - filter/sort
  - open problem -> ProblemDetail

## 5.4 WorkspaceView

- Muc dich:
  - Personal IDE doc lap contest
- Layout chinh:
  - Multi-project/workspace
  - File explorer, tabs, runner panels
  - Quick open/create file
- Tuong tac:
  - local + cloud sync workspace
  - compile/run
  - stress test guide

## 5.5 RoadmapView

- Muc dich:
  - Lo trinh hoc (stage/topic/lesson), anti-rote learning
- Layout chinh:
  - Stage/topic tree
  - Progress cards
  - Lesson/video modal
  - Sandbox/task section
- Tuong tac:
  - mark progress
  - open lesson/video
  - chay bai lien ket

## 5.6 ArenaTournamentView

- Muc dich:
  - Dau truong 1v1 rating
- Layout chinh:
  - Profile/rating panel
  - Queue + active match panel
  - Arena leaderboard
- Tuong tac:
  - join/leave queue
  - submit code in match
  - surrender/bot match

## 5.7 CustomContestSandbox

- Muc dich:
  - Tu tao contest de tu luyen
- Layout chinh:
  - Sandbox contest list
  - Form tao/sua
  - Problem parser section
- Tuong tac:
  - CRUD custom contest
  - parse text de
  - run/luyen

## 5.8 LeaderboardView

- Muc dich:
  - BXH rating toan truong + BXH theo ky thi
- Layout chinh:
  - Tabs rating/contest leaderboard
  - Contest/class filters
  - Hall of Fame modal
- Tuong tac:
  - select contest
  - view top detail/transcript
  - realtime updates

## 5.9 SubmissionsHistory

- Muc dich:
  - Lich su nop bai
- Layout chinh:
  - Data table submissions
  - Search/filter bar
  - Detail modal (code + testcase detail)
- Tuong tac:
  - server pagination
  - refresh theo socket

## 5.10 BadgesView

- Muc dich:
  - Achievement + reward + gacha + cosmetics/effects
- Layout chinh:
  - Tabs achievements/rewards/gacha/effects
  - Reveal modals
  - Loadout/equip panel
- Tuong tac:
  - redeem reward
  - roll gacha
  - equip cosmetics
  - claim ticket

## 5.11 StudentTranscriptView

- Muc dich:
  - Hoc ba, chart diem/rating, contest history
- Layout chinh:
  - Summary KPI cards
  - Charts
  - Contest timeline/history
  - Certificate section
- Tuong tac:
  - switch graph mode
  - load own transcript or userId query

---

## 6) Teacher screens (chi tiet)

## 6.1 ContestManager

- Muc dich:
  - Quan ly ky thi end-to-end
- Layout chinh:
  - Contest list + filters
  - Create/edit wizard (scope/policy/problems)
  - Report/export area
- Tuong tac:
  - CRUD contest
  - import/parse contest
  - open leaderboard/report

## 6.2 ProblemManager

- Muc dich:
  - Ngan hang de va testcase
- Layout chinh:
  - Problem list/filter
  - Create/edit form
  - Testcase manager
  - Statement preview
- Tuong tac:
  - CRUD problem
  - import testcase folder
  - parse reform text/file

## 6.3 RoadmapManager

- Muc dich:
  - Quan tri curriculum/stage/topic/video
- Layout chinh:
  - Tabs curriculum/matrix/topics/videos
  - Stage/lesson editor modal
  - Video library/player
- Tuong tac:
  - CRUD stage/lesson
  - class pacing config
  - register/upload video

## 6.4 StudentManager

- Muc dich:
  - Quan ly hoc sinh/tai khoan/attendance
- Layout chinh:
  - Directory + attendance tabs
  - Add/reset/batch modals
  - Attendance control widgets
- Tuong tac:
  - CRUD user
  - phan lop
  - reset password
  - contest attendance whitelist

## 6.5 LiveMonitor

- Muc dich:
  - Giam sat phong thi thoi gian thuc
- Layout chinh:
  - KPI strip + filters
  - Student live frame grid
  - Inspector panel
  - Lock/broadcast controls
- Tuong tac:
  - focus hoc sinh
  - set lock/unlock
  - send alerts
  - toggle monitor modes

## 6.6 PlagiarismView

- Muc dich:
  - Theo doi anti-rote flags va scan dao code
- Layout chinh:
  - Flags tab
  - Plagiarism result tab
  - Pair inspect modal
- Tuong tac:
  - mark resolved flags
  - run scan theo problem + threshold

## 6.7 ClassManager

- Muc dich:
  - Quan ly lop hoc va import hoc sinh nhanh
- Layout chinh:
  - Class list
  - Create class section
  - Add single/batch/paste student modals
- Tuong tac:
  - CRUD class
  - batch create users
  - promote school year

## 6.8 StatisticsView

- Muc dich:
  - Bao cao thong ke tong hop
- Layout chinh:
  - Tabs overview/submissions/reports
  - Charts 2D/3D
  - Code/submission modal
- Tuong tac:
  - multi-dimension filters
  - export CSV
  - open official reports

## 6.9 AchievementsManager

- Muc dich:
  - Quan tri achievements/rewards/redemptions/gacha
- Layout chinh:
  - Tabs achievements/rewards/redemptions/gacha config
  - CRUD modals
- Tuong tac:
  - create/edit achievement
  - reward inventory
  - direct award/grant ticket

## 6.10 JudgeSettings

- Muc dich:
  - Cau hinh he thong cham, backup/migration, update
- Layout chinh:
  - Diagnostics panel
  - System settings form
  - Backup/restore/migration tools
  - Theme policy + anti-rote config
- Tuong tac:
  - save settings
  - reset/register device
  - create/restore backup
  - migration/sync roadmap
  - update app

## 6.11 LeaderboardView (teacher context)

- Muc dich:
  - BXH trong vai tro teacher (dung chung component)
- Layout chinh:
  - nhu student leaderboard + context teacher
- Tuong tac:
  - xem theo contest/class/rating

## 6.12 StudentTranscriptView (teacher context)

- Muc dich:
  - Xem hoc ba hoc sinh o context teacher
- Layout chinh:
  - dung chung component transcript
- Tuong tac:
  - truyen userId de xem hoc ba hoc sinh bat ky

---

## 7) API clusters (de Stitch hieu data complexity)

## 7.1 Auth/System

- /api/system/setup
- /api/auth/login
- /api/auth/register
- /api/auth/me
- /api/system/*
- /api/update/info

## 7.2 Student exam/workflow

- /api/contests
- /api/contests/:id/join
- /api/problems
- /api/submissions
- /api/submissions/:id
- /api/custom-run
- /api/compile-check
- /api/student/exam-lock-status
- /api/virtual-sessions/*

## 7.3 Roadmap/anti-rote

- /api/roadmap
- /api/roadmap/progress
- /api/roadmap/videos
- /api/anti-rote/*

## 7.4 Arena

- /api/arena/profile
- /api/arena/leaderboard
- /api/arena/active-match

## 7.5 Achievement/reward/cosmetics

- /api/achievements*
- /api/student/achievements
- /api/rewards*
- /api/rewards/redemptions
- /api/cosmetics/*
- /api/admin/cosmetics/*

## 7.6 Teacher ops

- /api/users*
- /api/classes*
- /api/users/online
- /api/contests/:id/attendance
- /api/diagnostics
- /api/contests/:id/official-report
- /api/reform/parse-contest
- /api/reform/parse-problem
- /api/sample-tests*

---

## 8) Realtime sockets (UI states can thay doi tuc thi)

- submission:* (progress/result)
- contest:* (updated/extra_time/suspended/reopened)
- student:lock_state
- monitor:* (teacher live monitor)
- arena:* (queue/match updates)

---

## 9) State variants Stitch can ve cho moi page

Moi page nen co it nhat cac state:

1. Loading
2. Empty
3. Error
4. Success/Loaded
5. Permission-denied (neu role khong hop le)
6. Offline/Disconnected

Them state dac thu:

- Contest/ProblemDetail:
  - Exam locked
  - Contest ended
  - Virtual session active
  - Anti-cheat warning
- LiveMonitor:
  - No online students
  - High alert mode
- Rewards/Gacha:
  - Out-of-stock reward
  - Insufficient points/tickets

---

## 10) Danh sach file nguon de doi chieu nhanh

- src/App.tsx
- src/components/DesktopShell.tsx
- src/components/KeepAliveViews.tsx
- src/context/AuthContext.tsx
- src/context/NetworkContext.tsx
- src/context/ThemeContext.tsx
- src/views/DeviceRoleSetup.tsx
- src/views/FirstRunSetup.tsx
- src/views/LoginView.tsx
- src/views/Student/ContestsView.tsx
- src/views/Student/ProblemDetail.tsx
- src/views/Student/ProblemsView.tsx
- src/views/Student/WorkspaceView.tsx
- src/views/Student/RoadmapView.tsx
- src/views/Student/ArenaTournamentView.tsx
- src/views/Student/CustomContestSandbox.tsx
- src/views/Student/LeaderboardView.tsx
- src/views/Student/SubmissionsHistory.tsx
- src/views/Student/BadgesView.tsx
- src/views/Student/StudentTranscriptView.tsx
- src/views/Student/StudentDashboard.tsx
- src/views/Teacher/ContestManager.tsx
- src/views/Teacher/ProblemManager.tsx
- src/views/Teacher/RoadmapManager.tsx
- src/views/Teacher/StudentManager.tsx
- src/views/Teacher/LiveMonitor.tsx
- src/views/Teacher/PlagiarismView.tsx
- src/views/Teacher/ClassManager.tsx
- src/views/Teacher/StatisticsView.tsx
- src/views/Teacher/AchievementsManager.tsx
- src/views/Teacher/JudgeSettings.tsx

---

## 11) Ghi chu quy chieu cho ban giao Stitch

- View architecture hien tai: desktop app shell + role-based workspace
- Dich vu route dang hash-router theo role
- Khong phai tat ca URL la route rieng (3 setup/auth screen render theo state)
- Co shared screens giua student/teacher:
  - LeaderboardView
  - StudentTranscriptView
- Mot so module rat day tinh nang (de can chia section khi design):
  - ProblemDetail
  - ContestManager
  - JudgeSettings
  - LiveMonitor
  - BadgesView

Ket luan:
- He thong frontend da co day du bo page lon cho ca student va teacher.
- page.md nay la inventory tong hop de dua qua Stitch ve lai toan bo page va tung chi tiet.
