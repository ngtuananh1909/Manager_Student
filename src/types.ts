export type Role = 'host' | 'user';

export type Verdict = 'AC' | 'WA' | 'TLE' | 'MLE' | 'RE' | 'CE' | 'QUEUED' | 'COMPILING' | 'JUDGING';

export interface TestCase {
  id: string;
  name?: string;
  input: string;
  expectedOutput: string;
  isSample: boolean;
  isTrap?: boolean;
  score?: number;
  points?: number;
}

export interface ProblemSample {
  id?: string;
  name?: string;
  input: string;
  output: string;
  explanation?: string;
}

export interface Problem {
  id: string;
  code: string;
  title: string;
  name?: string;
  difficulty: 'Dễ' | 'Trung bình' | 'Khó';
  points: number;
  timeLimit: number; // ms
  memoryLimit: number; // MB
  category: string;
  description: string;
  inputDescription?: string;
  outputDescription?: string;
  constraints?: string;
  statement?: string;
  statementHtml?: string;
  statementPdf?: string;
  samples?: ProblemSample[];
  sampleCode?: string;
  pdfUrl?: string;
  pdfFileName?: string;
  ioMode?: 'stdin' | 'freopen';
  inputFile?: string;
  outputFile?: string;
  testCases?: TestCase[]; // Kept on server, never sent to student
  testCount?: number;     // Total count of tests (shown to student)
  solution?: string;      // Hướng dẫn / Lời giải thuật toán (Markdown, code mẫu)
  solutionVisible?: boolean; // Cho phép học sinh xem lời giải
  hasSolution?: boolean;  // Đánh dấu bài này có lời giải hay không
  contestId?: string;     // ID kỳ thi bài tập thuộc về
  contestTitle?: string;  // Tên kỳ thi bài tập thuộc về
  contestDocUrl?: string; // Đường dẫn file đề thi đính kèm của kỳ thi
  contestDocFileName?: string; // Tên file đề thi đính kèm
  contestStatementHtml?: string; // HTML nội dung đề thi của kỳ thi
  contestStatementPdf?: string;  // PDF nội dung đề thi của kỳ thi
  contests?: { id: string; title: string; pdfUrl?: string; pdfFileName?: string; statementHtml?: string }[];
  skills?: string[];
  role?: ProblemRole;
  reviewStatus?: ReviewStatus;
  lessonId?: string;
  stageId?: string;
  // Anti-Rote & Roadmap fields
  loai_bai?: 'goc' | 'bien_the' | 'tim_loi' | 'kiem_tra' | 'dem';
  loaiBai?: 'goc' | 'bien_the' | 'tim_loi' | 'kiem_tra' | 'dem';
  bai_goc_id?: string | null;
  baiGocId?: string | null;
  topic_id?: string | null;
  topicId?: string | null;
  thoi_gian_toi_thieu_giay?: number | null;
  thoiGianToiThieuGiay?: number | null;
  min_token_hash?: number | null;
  minTokenHash?: number | null;
  code_loi?: string | null;
  codeLoi?: string | null;
  gioi_han_phut?: number | null;
  gioiHanPhut?: number | null;
}

export interface DiffLine {
  type: 'equal' | 'added' | 'removed' | 'modified';
  lineNo: number; // line number in expected or actual
  content: string;
  expectedContent?: string; // used when type === 'modified' (dòng lệch giá trị)
}

export interface TestResultDetail {
  testIndex: number;
  name?: string;
  status: Verdict;
  time: number;
  memory: number;
  isSample?: boolean;
  isTrap?: boolean;
  scoreEarned?: number;
  message?: string;
  input?: string;
  userOutput?: string;
  expectedOutput?: string;
  diff?: DiffLine[];       // populated on WA, shows first diverging lines
  diffTruncated?: boolean; // true if diff was capped (full diff needs expand)
}

export interface Submission {
  id: string;
  userId: string;
  userName: string;
  userFullName?: string;
  className?: string;
  ip?: string;
  createdAt?: string;
  problemId: string;
  problemCode: string;
  code: string;
  status: Verdict;
  score: number;
  passedTests: number;
  totalTests: number;
  executionTime: number;
  memoryUsed: number;
  submittedAt: string;
  compileError?: string;
  details?: TestResultDetail[];
  contestId?: string;
  contestTitle?: string;
  canViewDetails?: boolean;
  isVirtual?: boolean;
  participationType?: 'REAL' | 'VIRTUAL';
  virtualSessionId?: string;
}

export interface ContestReportProblem {
  id: string;
  code: string;
  title: string;
  points?: number;
}

export interface ContestReportRow {
  stt: number;
  userId?: string;
  fullName: string;
  className: string;
  problemScores?: Record<string, number>;
  score: number;
  problemsSolved?: number;
  totalSubmissions?: number;
  participationType: 'REAL' | 'VIRTUAL';
}

export interface ContestReport {
  contestId: string;
  contestTitle: string;
  startTime: string;
  endTime: string;
  totalScore: number;
  participantCount: number;
  problems?: ContestReportProblem[];
  rows: ContestReportRow[];
}

export type VirtualSessionStatus = 'not_started' | 'running' | 'left' | 'completed' | 'timeout';

export interface VirtualSession {
  id: string;
  userId: string;
  userName: string;
  contestId: string;
  contestTitle: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  status: VirtualSessionStatus;
  lastActiveAt?: string;
  endReason?: 'manual' | 'timeout' | 'admin';
  allowReopen?: boolean;
  score?: number;
  problemsSolved?: number;
  totalSubmissions?: number;
  createdAt: string;
}

export type ScopeType = 'ALL' | 'GRADE' | 'CLASS' | 'STUDENT';

export type ScoringMode = 'LIVE_BEST' | 'OLYMPIC_LATEST' | 'PRETEST';

export type ExamCategory = 
  | 'regular'     // Kiểm tra thường xuyên / 15 phút
  | 'midterm'     // Giữa kỳ
  | 'final'       // Cuối kỳ / Học kỳ
  | 'practice'    // Luyện tập
  | 'olympic'     // Olympic Tin học
  | 'hsg'         // Học sinh giỏi
  | 'other';      // Khác

export interface Contest {
  id: string;
  title: string;
  description: string;
  mode: 'offline' | 'online'; // 'offline' = Mạng LAN phòng máy (Không cần Internet); 'online' = Trực tuyến qua Internet
  scoringMode?: ScoringMode;  // 'LIVE_BEST' (Vừa chấm vừa nộp) | 'OLYMPIC_LATEST' (Olympic) | 'PRETEST' (Chấm thử)
  category?: ExamCategory | string; // Phân loại kỳ thi
  scopeType?: ScopeType;      // 'ALL' (Toàn trường) | 'GRADE' (Theo khối) | 'CLASS' (Theo lớp) | 'STUDENT' (Chỉ định học sinh)
  targetGrades?: number[];    // Danh sách khối áp dụng (vd: [6, 7])
  targetClasses?: string[];   // Danh sách ID/Tên lớp áp dụng
  targetStudents?: string[];  // Danh sách ID học sinh áp dụng
  totalScore?: number;        // Tổng điểm kỳ thi (mặc định 100, có thể cấu hình 10, 50...)
  memoryLimit?: number;       // Giới hạn RAM (MB), mặc định 256MB, hỗ trợ tới 5120MB (5GB)
  classIds: string[];         // Lớp được tham gia ([] = tất cả, giữ đồng bộ với targetClasses)
  problemIds: string[];       // Danh sách ID/Code bài tập trong đề thi
  startTime: string;          // ISO string
  endTime: string;            // ISO string
  durationMinutes: number;    // Thời lượng làm bài (phút)
  effectiveEndTime?: string;  // Thời điểm kết thúc tính riêng cho thí sinh (ISO string)
  joinedAt?: string;          // Thời điểm bắt đầu vào phòng thi của thí sinh (ISO string)
  reopened?: boolean;          // Đã được giáo viên mở lại quyền thi
  status: 'upcoming' | 'running' | 'ended';
  gradingMode: 'direct' | 'batch_after_deadline'; // Chấm trực tiếp hay chấm sau khi hết giờ
  freezeScoreboardMinutes: number; // Đóng băng BXH trước khi hết giờ (phút)
  pinCode?: string;           // Mã PIN phòng thi
  requiresPin?: boolean;      // Server-safe signal; the PIN value is never returned to students
  allowReopen?: boolean;      // Cho phép thí sinh vào lại kỳ thi sau khi rời màn hình (mặc định: true)
  manualEndOnly?: boolean;    // Chỉ kết thúc kỳ thi khi giáo viên bấm nút Dừng (mặc định: true)
  ioMode?: 'stdin' | 'freopen'; // Phương thức I/O ('stdin' | 'freopen')
  antiCheat: {
    preventTabSwitch: boolean;
    maxTabViolations: number;
    preventCopyPaste: boolean;
    matchDevice?: boolean;
  };
  createdAt: string;
  pdfUrl?: string;
  pdfFileName?: string;
  statementHtml?: string;     // HTML nội dung đề thi (tự động chuyển từ docx/md)
  statementPdf?: string;      // PDF nội dung đề thi
  problems?: Problem[];
  candidateIds?: string[];    // Danh sách học sinh chỉ định (giữ đồng bộ với targetStudents)
  hideTestDetailsForStudents?: boolean; // Ẩn chi tiết input/output đối với thí sinh
  requireFreopen?: boolean;   // Bắt buộc dùng freopen("<tenbai>.inp", "r", stdin) và freopen("<tenbai>.out", "w", stdout)
  ipWhitelist?: string;       // Dải IP hoặc danh sách IP hợp lệ được phép thi (vd: 192.168.1.* hoặc 192.168.1.1-192.168.1.50)
}

export interface User {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  classId: string;            // Lớp chính (backward compatibility)
  classes?: string[];         // Danh sách tất cả các lớp/nhóm mà học sinh tham gia (N:N)
  points?: number;            // Điểm tích lũy thành tích để đổi quà
  streak?: number;
  badges?: string[];
  isLocked?: boolean;
  mustChangePassword?: boolean;
  sbd?: string;
  room?: string;
  computerNumber?: string;
}

export type AchievementRarity = 'COMMON' | 'UNCOMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';

export type AchievementConditionType = 
  | 'FIRST_SUBMISSION'
  | 'FIRST_AC'
  | 'AC_COUNT'
  | 'SUBMISSION_COUNT'
  | 'CONTEST_COUNT'
  | 'PERFECT_SCORE'
  | 'STREAK'
  | 'SOLVE_COUNT'
  | 'FAST_SOLVE'
  | 'PARTICIPATION'
  | 'CUSTOM';

export interface Achievement {
  id: string;
  code: string;
  name: string;
  description: string;
  icon: string;               // Emoji hoặc Lucide icon
  category: 'BEGINNER' | 'PROBLEM_SOLVING' | 'CONTEST' | 'STREAK' | 'SPEED' | 'ACCURACY' | 'DEDICATION' | 'SPECIAL' | 'MASTERY';
  conditionType: AchievementConditionType;
  conditionValue: number;
  points: number;             // Điểm thưởng khi đạt được
  rarity: AchievementRarity;
  isActive: boolean;
  rewardId?: string;          // Tùy chọn liên kết với phần thưởng cụ thể
  createdAt?: string;
  updatedAt?: string;
}

export interface StudentAchievement {
  id: string;
  studentId: string;
  achievementId: string;
  awardedAt: string;
}

export interface Reward {
  id: string;
  name: string;
  description: string;
  icon: string;               // Emoji (vd: 🥤, 🍪, 🖊️, 📚, 🍫, 🎒)
  image?: string;
  pointsRequired: number;     // Số điểm cần để đổi
  stock: number;              // Số lượng còn trong kho (>= 0)
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RewardRedemption {
  id: string;
  studentId: string;
  studentName: string;
  rewardId: string;
  rewardName: string;
  rewardIcon: string;
  pointsSpent: number;
  requestedAt: string;
  redeemedAt?: string;
  processedAt?: string;
  status: 'PENDING' | 'APPROVED' | 'CLAIMED' | 'REJECTED' | 'FULFILLED' | 'CANCELLED';
}

export type AttendanceStatus = 'present' | 'absent_excused' | 'absent_unexcused' | 'submitted' | 'suspended';

export interface StudentAttendance {
  userId: string;
  username: string;
  fullName: string;
  classId: string;
  status: AttendanceStatus;
  extraMinutes: number;
  reason?: string;
  ip?: string;
  isOnline?: boolean;
  lastActive?: string;
  submissionsCount?: number;
  currentScore?: number;
}

export interface UserExamRecord {
  contestId: string;
  contestTitle: string;
  date: string;
  score: number;
  maxScore?: number;
  totalScore?: number;
  scorePercentage?: number;
  rank: number;
  totalParticipants: number;
  problemsSolved: number;
  totalProblems: number;
  status: AttendanceStatus;
  participated?: boolean;
  extraMinutes?: number;
  reason?: string;
}

export interface ClassGroup {
  id: string;
  name: string;
  grade?: number;             // Khối lớp (vd: 6, 7, 8, 9, 10, 11, 12)
  teacher: string;
  joinCode: string;
}

export interface LeaderboardEntry {
  userId: string;
  userName: string;
  username: string;
  classId: string;
  totalScore: number;
  problemsSolved: number;
  totalSubmissions: number;
  solvedProblems: Record<string, { score: number; status: Verdict; time: number }>;
  badges: string[];
  rating?: number;
  points?: number;
  ratingHistory?: any[];
  className?: string;
}

export interface RatingLeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  fullName: string;
  className: string;
  classId: string;
  classes?: string[];
  classNames?: string[];
  rating: number;
  maxRating: number;
  lastDelta: number;
  contestsCount: number;
  points: number;
  streak?: number;
  avatar?: string | null;
}

export interface DiagnosticsInfo {
  hasDocker: boolean;
  dockerVersion: string;
  hasGpp: boolean;
  gppPath: string;
  gppVersion: string;
  platform: string;
  localIps: Array<{ name: string; address: string; netmask: string }>;
  queue: {
    length: number;
    activeWorkers: number;
    concurrency: number;
  };
  settings: {
    serverName: string;
    port: number;
    compilerPath: string;
    useDocker: boolean;
    dockerImage: string;
    contestMode: boolean | string | number;
    contestEndTime: string | null;
    freezeScoreboard: boolean | string | number;
    allowCustomRun: boolean;
    submissionMode?: 'direct' | 'batch';
    submissionsClosed?: boolean | string | number;
    device_registration_enabled?: boolean | string | number;
  };
}

export interface DiscoveredServer {
  app: string;
  name: string;
  ip: string;
  allIps: string[];
  port: number;
  discoveredIp: string;
  lastSeen: number;
}

export interface BatchGradeProgress {
  total: number;
  done: number;
  success: number;
  errors: number;
  currentUser?: string;
  currentProblem?: string;
  cancelled?: boolean;
  finished?: boolean;
  errorList?: Array<{ submissionId: string; userName: string; problemCode?: string; error: string; status?: Verdict }>;
}

export interface RoadmapExercise {
  code: string;
  title: string;
  difficulty: string;
  points: number;
  isPassed: boolean;
  userScore?: number;
}

export interface RoadmapTopic {
  id: string;
  title: string;
  description: string;
  guide?: string;
  level: string;
  icon?: string;
  order: number;
  problemCodes: string[];
  exercises?: RoadmapExercise[];
  total?: number;
  completed?: number;
  progressPercent?: number;
  phase?: string;
  difficulty?: string;
  prerequisites?: string[];
  estimatedMinutes?: number;
  stageId?: string;
  // Anti-Rote & Roadmap fields
  loai_bai?: 'goc' | 'bien_the' | 'tim_loi' | 'kiem_tra' | 'dem';
  loaiBai?: 'goc' | 'bien_the' | 'tim_loi' | 'kiem_tra' | 'dem';
  bai_goc_id?: string | null;
  baiGocId?: string | null;
  topic_id?: string | null;
  topicId?: string | null;
  thoi_gian_toi_thieu_giay?: number | null;
  thoiGianToiThieuGiay?: number | null;
  min_token_hash?: number | null;
  minTokenHash?: number | null;
  code_loi?: string | null;
  codeLoi?: string | null;
  gioi_han_phut?: number | null;
  gioiHanPhut?: number | null;
}

export type ProblemRole = 'practice' | 'combined' | 'review' | 'checkpoint';
export type ReviewStatus = 'needs_admin_review' | 'reviewed';
export type RoadmapStageType = 'practice' | 'theory-only';
export type RoadmapCompletionType = 'solve' | 'read';

export interface RoadmapSkill {
  id: string;
  title: string;
  stageId: string;
  weekIntroduced: number;
  description: string;
}

export interface RoadmapWorkedExample {
  statement: string;
  sampleInput: string;
  sampleOutput: string;
  solutionCode: string;
  explanationSteps: string[];
  reviewStatus: ReviewStatus;
}

export interface RoadmapStage {
  id: string;
  order: number;
  title: string;
  weekRange: string;
  monthRange: string;
  goal: string;
  hoursPerWeek: number;
  estimatedTotalHours?: number;
  estimatedHours?: number;
  skillGainedAtEnd: string;
  skillGained?: string;
  passScore: number;
  checkpointProblemIds: string[];
  type: RoadmapStageType;
  skillsIntroduced?: string[];
}

export interface RoadmapLesson {
  id: string;
  stageId: string;
  order: number;
  stageOrder?: number;
  week?: number;
  title: string;
  priority?: 'MUST' | 'NICE_TO_HAVE';
  shortTheoryNote: string;
  theoryNote?: string;
  workedExample: RoadmapWorkedExample;
  difficulty: 'Dễ' | 'Trung bình' | 'Khó';
  estimatedMinutes: number;
  prerequisiteIds: string[];
  newSkills: string[];
  reviewSkills: string[];
  problemIds: string[];
  hints: string[];
  completionType: RoadmapCompletionType;
  reviewStatus?: ReviewStatus;
  externalContestRefs?: { title: string; url: string; platform: string }[];
  exercises?: RoadmapExercise[];
  isCompleted?: boolean;
  isLocked?: boolean;
  lockReasons?: string[];
  isUnlocked?: boolean;
  readAt?: string | null;
  completedAt?: string | null;
  isReadMarked?: boolean;
}

export interface RoadmapSkillMastery {
  skillId: string;
  title: string;
  stageId: string;
  weekIntroduced: number;
  description: string;
  mastery: number;
  status: 'unstarted' | 'weak' | 'learning' | 'mastered';
  completedIntroLessons: number;
  totalIntroLessons: number;
  completedReviewLessons: number;
  totalReviewLessons: number;
  solvedProblems: number;
  totalProblems: number;
  attemptedProblems: number;
  failedAttempts: number;
}

export interface RoadmapNextUpRecommendation {
  type: 'next_up';
  lessonId: string;
  title: string;
  stageId: string;
  week?: number;
  estimatedMinutes: number;
  completionType: RoadmapCompletionType;
  problemIds: string[];
  reason: string;
}

export interface RoadmapRemedialRecommendation {
  type: 'remedial';
  skillId: string;
  skillTitle: string;
  mastery: number;
  triggerProblemCode: string | null;
  failedAttempts: number;
  lessonId: string | null;
  lessonTitle: string;
  recommendedProblemIds: string[];
  reason: string;
}

export interface RoadmapSpacedReviewItem {
  id: string;
  type: 'spaced_review';
  intervalTag: '+1w' | '+3w' | '+6w';
  intervalLabel: string;
  skillId: string;
  skillTitle: string;
  mastery: number;
  sourceLessonId: string;
  sourceLessonTitle: string;
  reviewLessonId: string;
  reviewLessonTitle: string;
  problemIds: string[];
  dueReason: string;
}

export interface RoadmapStudentProgressResponse {
  stages: (RoadmapStage & {
    existingCheckpoints?: string[];
    checkpointExercises?: RoadmapExercise[];
    checkpointScore?: number;
    isCheckpointPassed?: boolean;
    completedLessonsCount?: number;
    totalLessonsCount?: number;
    lessonCompletionPercent?: number;
    isPassed?: boolean;
    passedVia?: string | null;
    isLocked?: boolean;
    isUnlocked?: boolean;
    lockReasons?: string[];
  })[];
  lessons: RoadmapLesson[];
  skills: RoadmapSkill[];
  skillMastery: RoadmapSkillMastery[];
  recommendations: {
    nextUp: RoadmapNextUpRecommendation | null;
    remedial: RoadmapRemedialRecommendation[];
    spacedReview: RoadmapSpacedReviewItem[];
  };
  spacedReviewQueue: RoadmapSpacedReviewItem[];
  summary: {
    totalStages: number;
    passedStagesCount: number;
    unlockedStagesCount: number;
    currentStageId: string;
    currentStageTitle: string;
    totalLessons: number;
    completedLessonsCount: number;
    overallProgressPercent: number;
    masteredSkillsCount: number;
    totalSkillsCount: number;
  };
}

export interface RoadmapClassMatrixStudentRow {
  userId: string;
  username: string;
  fullName: string;
  classId: string;
  className: string;
  currentStageId: string;
  currentStageTitle: string;
  nextUpLessonId: string | null;
  nextUpLessonTitle: string | null;
  completedLessonsCount: number;
  totalLessonsCount: number;
  overallProgressPercent: number;
  passedStagesCount: number;
  masteredSkillsCount: number;
  averageSkillMastery: number;
  stageProgress: Record<string, {
    stageId: string;
    order: number;
    completedLessons: number;
    totalLessons: number;
    percent: number;
    checkpointScore: number;
    isPassed: boolean;
    isUnlocked: boolean;
  }>;
  weakSkills: { skillId: string; title: string; mastery: number }[];
  stuckProblems: { code: string; failedAttempts: number; skillId: string; lessonId: string | null }[];
}

export interface RoadmapClassMatrixResponse {
  totalStudents: number;
  averageProgressPercent: number;
  stageStats: {
    stageId: string;
    order: number;
    title: string;
    unlockedCount: number;
    passedCount: number;
    passRatePercent: number;
    avgLessonPercent: number;
    avgCheckpointScore: number;
  }[];
  bottleneckProblems: { code: string; stuckStudentsCount: number }[];
  students: RoadmapClassMatrixStudentRow[];
  progressPercent?: number;
}

export interface CustomTestCase {
  id: string;
  name: string;
  input: string;
  expectedOutput: string;
  score?: number;
}

export interface StudentCustomContest {
  id: string;
  userId: string;
  title: string;
  description?: string;
  timeLimit?: number; // ms
  memoryLimit?: number; // MB
  testCases: CustomTestCase[];
  createdAt: string;
  lastCode?: string;
  lastRunResult?: {
    status: Verdict;
    score: number;
    passedTests: number;
    totalTests: number;
    executionTime: number;
    memoryUsed: number;
    compileError?: string;
    details?: Array<{
      testIndex: number;
      name?: string;
      status: Verdict;
      time: number;
      memory: number;
      userOutput?: string;
      expectedOutput?: string;
      diff?: DiffLine[];
    }>;
  };
}


