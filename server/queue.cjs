const os = require('os');
const db = require('./database/index.cjs');
const judge = require('./judge.cjs');
const { sanitizeSubmissionForStudent } = require('./serializers.cjs');

let _antiRoteHook = null;
function getAntiRoteHook() {
  if (!_antiRoteHook) {
    _antiRoteHook = require('./antiRoteHook.cjs');
  }
  return _antiRoteHook;
}

class SubmissionQueue {
  constructor() {
    this.queue = [];
    this.enqueuedIds = new Set();
    this.isProcessing = false;
    const cpuCount = os.cpus()?.length || 4;
    this.concurrency = Math.min(8, Math.max(4, Math.floor(cpuCount / 2))); // Adaptive parallel workers
    this.maxConcurrent = this.concurrency;
    this.activeWorkers = 0;
    this.io = null;
  }

  setSocketIO(io) {
    this.io = io;
  }

  setConcurrency(n) {
    const parsed = Number(n);
    if (Number.isFinite(parsed) && parsed >= 1) {
      const clamped = Math.max(1, Math.min(64, Math.round(parsed)));
      this.concurrency = clamped;
      this.maxConcurrent = clamped;
      while (this.activeWorkers < this.concurrency && this.queue.length > 0) {
        this.processNext();
      }
    }
    return this.getQueueStats();
  }

  getQueueStats() {
    return {
      activeCount: this.activeWorkers,
      queuedCount: this.queue.length,
      maxConcurrent: this.concurrency
    };
  }

  enqueue(submissionId) {
    if (!submissionId || this.enqueuedIds.has(submissionId)) {
      return;
    }
    this.enqueuedIds.add(submissionId);
    this.queue.push(submissionId);
    if (this.io) {
      this.io.emit('queue:status', {
        queueLength: this.queue.length,
        activeWorkers: this.activeWorkers,
        maxConcurrent: this.concurrency
      });
    }
    this.processNext();
  }

  async processNext() {
    if (this.activeWorkers >= this.concurrency || this.queue.length === 0) {
      return;
    }

    const submissionId = this.queue.shift();
    this.activeWorkers++;

    try {
      await this.handleSubmission(submissionId);
    } catch (err) {
      console.error('Error handling submission in queue:', err);
    } finally {
      this.enqueuedIds.delete(submissionId);
      this.activeWorkers--;
      if (this.io) {
        this.io.emit('queue:status', {
          queueLength: this.queue.length,
          activeWorkers: this.activeWorkers
        });
      }
      this.processNext();
    }
  }

  async handleSubmission(submissionId) {
    const sub = db.getSubmission(submissionId);
    if (!sub) return;

    const problem = db.getProblem(sub.problemId);
    if (!problem) {
      db.updateSubmission(submissionId, { status: 'RE', message: 'Không tìm thấy bài tập' });
      return;
    }

    // Emit start judging
    if (this.io) {
      this.io.to(`user:${sub.userId}`).to(`role:host`).emit(`submission:${submissionId}:status`, { status: 'JUDGING', message: 'Bắt đầu chấm bài...' });
      this.io.to(`user:${sub.userId}`).to('role:host').emit('submission:update', { id: submissionId, status: 'JUDGING' });
    }

    const contest = sub.contestId ? db.getContest(sub.contestId) : null;
    const effectiveSub = (
      sub.requireFreopen === undefined &&
      contest &&
      (contest.requireFreopen || contest.ioMode === 'freopen')
    )
      ? { ...sub, requireFreopen: true }
      : sub;

    const result = await judge.gradeSubmission(effectiveSub, problem, (progress) => {
      if (this.io) {
        this.io.to(`user:${sub.userId}`).to('role:host').emit(`submission:${submissionId}:progress`, progress);
        this.io.to(`user:${sub.userId}`).to('role:host').emit('submission:progress', { id: submissionId, ...progress });
      }
    });

    // Update submission in DB
    const updated = db.updateSubmission(submissionId, {
      status: result.status,
      score: result.score,
      passedTests: result.passedTests,
      totalTests: result.totalTests,
      executionTime: result.executionTime,
      memoryUsed: result.memoryUsed,
      compileError: result.compileError,
      details: result.details
    });

    // Check gamification badges (non-blocking guard)
    try {
      this.checkGamification(sub.userId, updated, problem);
    } catch (gamErr) {
      console.error('[Gamification check error]:', gamErr);
    }

    // Broadcast results (Sanitize secret inputs/outputs for students)
    const studentResult = sanitizeSubmissionForStudent(updated);

    if (this.io) {
      this.io.to(`user:${sub.userId}`).emit(`submission:${submissionId}:result`, studentResult);
      this.io.to(`user:${sub.userId}`).emit('submission:finished', studentResult);
      this.io.to('role:host').emit(`submission:${submissionId}:result`, updated);
      this.io.to('role:host').emit('submission:finished', updated);
      try {
        const lb = await db.getLeaderboard();
        this.io.to('role:user').to('role:host').emit('leaderboard:update', lb);
      } catch (lbErr) {
        console.error('Failed to update leaderboard in queue:', lbErr);
      }
    }

    // ─── 4A. ANTI-ROTE POST-GRADING HOOK (BẤT ĐỒNG BỘ, TRY/CATCH, LAZY-LOADED) ───
    // Chạy bất đồng bộ, bọc try/catch; lỗi hoặc chậm ở hook tuyệt đối không ảnh hưởng việc chấm bài hay trả kết quả
    setImmediate(async () => {
      try {
        await getAntiRoteHook().runPostGradingAntiRoteHook({ sub, updatedSubmission: updated, problem });
      } catch (err) {
        console.warn('⚠️ [AntiRoteHook non-blocking error]:', err.message);
      }
    });
  }

  checkGamification(userId, submission, problem) {
    const user = db.getUser(userId);
    if (!user || user.role !== 'user') return;

    const currentBadges = new Set(user.badges || []);
    let updated = false;

    // Check FIRST_BLOOD (First student to get AC on this problem)
    if (submission.status === 'AC') {
      const otherACs = db.getSubmissions({ problemId: problem.id })
        .filter(s => s.status === 'AC' && s.id !== submission.id);
      if (otherACs.length === 0 && !currentBadges.has('FIRST_BLOOD')) {
        currentBadges.add('FIRST_BLOOD');
        updated = true;
      }

      // Check SPEED_DEMON (< 15ms execution time)
      if (submission.executionTime > 0 && submission.executionTime <= 15 && !currentBadges.has('SPEED_DEMON')) {
        currentBadges.add('SPEED_DEMON');
        updated = true;
      }

      // Check PERFECTIONIST (AC on first submission of this problem)
      const userSubs = db.getSubmissions({ userId, problemId: problem.id });
      if (userSubs.length === 1 && !currentBadges.has('PERFECTIONIST')) {
        currentBadges.add('PERFECTIONIST');
        updated = true;
      }
    }

    if (updated) {
      user.badges = Array.from(currentBadges);
      db.save();
      if (typeof db.bumpCacheVersion === 'function') {
        db.bumpCacheVersion('users', 'achievements');
      }
      if (this.io) {
        this.io.to(`user:${user.id}`).emit('badge:unlocked', { userId: user.id, badges: user.badges });
      }
    }

    // Check dynamic achievements system
    try {
      const newAchievements = db.checkAndAwardAchievements(userId);
      const refreshedUser = typeof db.getUserById === 'function' ? db.getUserById(userId) : db.getUser(userId);
      if (this.io) {
        if (newAchievements && newAchievements.length > 0) {
          for (const item of newAchievements) {
            this.io.to(`user:${user.id}`).emit('achievement:unlocked', item);
          }
        }
        if (refreshedUser) {
          this.io.to(`user:${user.id}`).emit('user:stats_updated', {
            userId: refreshedUser.id,
            points: Number(refreshedUser.points) || 0,
            streak: Number(refreshedUser.streak) || 0
          });
        }
      }
    } catch (e) {
      console.error('[Achievements check error]', e);
    }
  }
}

module.exports = new SubmissionQueue();
