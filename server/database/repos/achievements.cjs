'use strict';

const crypto = require('crypto');
const pool = require('../pool.cjs');
const { query, transaction } = pool;
const { DEFAULT_ACHIEVEMENTS, DEFAULT_REWARDS } = require('../../achievementsData.cjs');

function newId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function ensureColumnSync(db, tableName, colName, colDef) {
  const cols = db.pragma(`table_info(${tableName})`);
  if (!Array.isArray(cols) || cols.length === 0) return false;
  if (cols.some(c => c.name === colName)) return false;
  db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${colName} ${colDef}`);
  return true;
}

/**
 * Đảm bảo đầy đủ cột mở rộng trên các bảng Gamification / Custom Contests / Official Report
 * (không tạo bảng mới hay file migration mới để giữ nguyên schema invariant)
 * và nạp/bổ sung metadata cho DEFAULT_ACHIEVEMENTS & DEFAULT_REWARDS trong SQLite.
 */
function ensureGamificationSchemaAndSeed(options = {}) {
  const db = pool.dbInstance;
  if (!db || !db.open) return;

  const addedCondType = ensureColumnSync(db, 'achievements', 'condition_type', "TEXT DEFAULT 'MANUAL'");
  ensureColumnSync(db, 'achievements', 'condition_value', 'INTEGER DEFAULT 1');
  ensureColumnSync(db, 'achievements', 'rarity', "TEXT DEFAULT 'COMMON'");
  ensureColumnSync(db, 'achievements', 'is_active', 'INTEGER DEFAULT 1');
  ensureColumnSync(db, 'achievements', 'updated_at', 'TEXT DEFAULT NULL');

  ensureColumnSync(db, 'rewards', 'image', "TEXT DEFAULT ''");
  const addedStock = ensureColumnSync(db, 'rewards', 'stock', 'INTEGER DEFAULT 10');
  ensureColumnSync(db, 'rewards', 'is_active', 'INTEGER DEFAULT 1');
  ensureColumnSync(db, 'rewards', 'updated_at', 'TEXT DEFAULT NULL');

  ensureColumnSync(db, 'reward_redemptions', 'student_name', "TEXT DEFAULT ''");
  ensureColumnSync(db, 'reward_redemptions', 'reward_name', "TEXT DEFAULT ''");
  ensureColumnSync(db, 'reward_redemptions', 'reward_icon', "TEXT DEFAULT '🎁'");
  ensureColumnSync(db, 'reward_redemptions', 'points_spent', 'INTEGER DEFAULT 0');
  ensureColumnSync(db, 'reward_redemptions', 'status', "TEXT DEFAULT 'PENDING'");
  ensureColumnSync(db, 'reward_redemptions', 'processed_at', 'TEXT DEFAULT NULL');

  ensureColumnSync(db, 'student_custom_contests', 'owner_id', 'TEXT DEFAULT NULL');
  ensureColumnSync(db, 'student_custom_contests', 'last_code', "TEXT DEFAULT ''");
  ensureColumnSync(db, 'student_custom_contests', 'last_run_result', 'TEXT DEFAULT NULL');

  ensureColumnSync(db, 'contests', 'custom_official_report', 'TEXT DEFAULT NULL');
  ensureColumnSync(db, 'users', 'custom_run_count', 'INTEGER DEFAULT 0');

  if (options.skipCatalogSeed) return;

  const nowIso = new Date().toISOString();

  // Seed hoặc backfill metadata cho bảng achievements
  const achCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM achievements').get();
  const achCount = achCountRow ? Number(achCountRow.cnt) : 0;
  if (achCount === 0 && Array.isArray(DEFAULT_ACHIEVEMENTS) && DEFAULT_ACHIEVEMENTS.length > 0) {
    const insertAch = db.prepare(`
      INSERT OR IGNORE INTO achievements (
        id, code, title, description, icon, category,
        condition_type, condition_value, points, rarity, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const seedAchTx = db.transaction((items) => {
      for (const a of items) {
        insertAch.run(
          a.id,
          a.code,
          a.name || a.title || 'Thành tựu',
          a.description || '',
          a.icon || '🏆',
          a.category || 'SPECIAL',
          a.conditionType || 'MANUAL',
          Number(a.conditionValue) || 1,
          a.points !== undefined ? Number(a.points) : 10,
          a.rarity || 'COMMON',
          a.isActive === false ? 0 : 1,
          nowIso,
          nowIso
        );
      }
    });
    seedAchTx(DEFAULT_ACHIEVEMENTS);
  } else if (Array.isArray(DEFAULT_ACHIEVEMENTS) && DEFAULT_ACHIEVEMENTS.length > 0) {
    if (addedCondType) {
      const backfillAch = db.prepare(`
        UPDATE achievements
        SET condition_type = ?, condition_value = ?, rarity = ?, is_active = ?
        WHERE id = ?
      `);
      const backfillAchTx = db.transaction((items) => {
        for (const a of items) {
          backfillAch.run(
            a.conditionType || 'MANUAL',
            Number(a.conditionValue) || 1,
            a.rarity || 'COMMON',
            a.isActive === false ? 0 : 1,
            a.id
          );
        }
      });
      backfillAchTx(DEFAULT_ACHIEVEMENTS);
    } else {
      // Repair seeded default achievements that stayed at condition_type='MANUAL' with updated_at IS NULL
      const repairAch = db.prepare(`
        UPDATE achievements
        SET condition_type = ?, condition_value = ?, rarity = ?, is_active = ?
        WHERE id = ? AND condition_type = 'MANUAL' AND updated_at IS NULL
      `);
      const repairAchTx = db.transaction((items) => {
        for (const a of items) {
          if (!a.conditionType || a.conditionType === 'MANUAL') continue;
          repairAch.run(
            a.conditionType,
            Number(a.conditionValue) || 1,
            a.rarity || 'COMMON',
            a.isActive === false ? 0 : 1,
            a.id
          );
        }
      });
      repairAchTx(DEFAULT_ACHIEVEMENTS);
    }
  }

  // Seed hoặc backfill metadata cho bảng rewards
  const rewCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM rewards').get();
  const rewCount = rewCountRow ? Number(rewCountRow.cnt) : 0;
  if (rewCount === 0 && Array.isArray(DEFAULT_REWARDS) && DEFAULT_REWARDS.length > 0) {
    const insertRew = db.prepare(`
      INSERT OR IGNORE INTO rewards (
        id, name, description, points_cost, icon, image, stock, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const seedRewTx = db.transaction((items) => {
      for (const r of items) {
        const pts = Number(r.pointsRequired ?? r.pointsCost) || 50;
        const stock = r.stock !== undefined && r.stock !== null ? Math.max(0, Number(r.stock)) : 10;
        insertRew.run(
          r.id,
          r.name || 'Phần thưởng',
          r.description || '',
          pts,
          r.icon || '🎁',
          r.image || '',
          stock,
          r.isActive === false ? 0 : 1,
          nowIso,
          nowIso
        );
      }
    });
    seedRewTx(DEFAULT_REWARDS);
  } else if (addedStock && Array.isArray(DEFAULT_REWARDS) && DEFAULT_REWARDS.length > 0) {
    const backfillRew = db.prepare(`
      UPDATE rewards
      SET stock = ?, image = ?, is_active = ?
      WHERE id = ?
    `);
    const backfillRewTx = db.transaction((items) => {
      for (const r of items) {
        const stock = r.stock !== undefined && r.stock !== null ? Math.max(0, Number(r.stock)) : 10;
        backfillRew.run(stock, r.image || '', r.isActive === false ? 0 : 1, r.id);
      }
    });
    backfillRewTx(DEFAULT_REWARDS);
  }
}

function normalizeAchievementRow(row) {
  if (!row) return null;
  const nameVal = row.name || row.title || 'Thành tựu mới';
  const isActiveRaw = row.isActive !== undefined ? row.isActive : row.is_active;
  return {
    id: row.id,
    code: row.code,
    name: nameVal,
    title: row.title || nameVal,
    description: row.description || '',
    icon: row.icon || '🏆',
    category: row.category || 'SPECIAL',
    conditionType: row.conditionType || row.condition_type || 'MANUAL',
    conditionValue: Number(row.conditionValue ?? row.condition_value) || 1,
    points: row.points !== undefined && row.points !== null ? Number(row.points) : 10,
    rarity: row.rarity || 'COMMON',
    isActive: isActiveRaw !== undefined && isActiveRaw !== null ? Boolean(isActiveRaw) : true,
    createdAt: row.createdAt || row.created_at || null,
    updatedAt: row.updatedAt || row.updated_at || row.createdAt || row.created_at || null
  };
}

function normalizeRewardRow(row) {
  if (!row) return null;
  const pts = row.pointsRequired !== undefined && row.pointsRequired !== null
    ? Number(row.pointsRequired)
    : (row.pointsCost !== undefined && row.pointsCost !== null
        ? Number(row.pointsCost)
        : (row.points_cost !== undefined && row.points_cost !== null ? Number(row.points_cost) : 50));
  const stockVal = row.stock !== undefined && row.stock !== null ? Math.max(0, Number(row.stock)) : 10;
  const isActiveRaw = row.isActive !== undefined ? row.isActive : row.is_active;
  return {
    id: row.id,
    name: row.name || 'Phần thưởng mới',
    description: row.description || '',
    icon: row.icon || '🎁',
    image: row.image || '',
    pointsRequired: pts,
    pointsCost: pts,
    stock: stockVal,
    isActive: isActiveRaw !== undefined && isActiveRaw !== null ? Boolean(isActiveRaw) : true,
    createdAt: row.createdAt || row.created_at || null,
    updatedAt: row.updatedAt || row.updated_at || row.createdAt || row.created_at || null
  };
}

function normalizeStudentAchievementRow(row) {
  if (!row) return null;
  const uid = row.studentId || row.userId || row.user_id;
  const ts = row.awardedAt || row.unlockedAt || row.unlocked_at || new Date().toISOString();
  return {
    id: row.id !== undefined && row.id !== null ? String(row.id) : newId('sa'),
    studentId: uid,
    userId: uid,
    achievementId: row.achievementId || row.achievement_id,
    awardedAt: ts,
    unlockedAt: ts
  };
}

function normalizeRedemptionRow(row) {
  if (!row) return null;
  const uid = row.studentId || row.userId || row.user_id;
  const ts = row.requestedAt || row.redeemedAt || row.redeemed_at || new Date().toISOString();
  const processedAt = row.processedAt || row.processed_at || null;
  return {
    id: row.id,
    studentId: uid,
    userId: uid,
    studentName: row.studentName || row.student_name || uid || '',
    rewardId: row.rewardId || row.reward_id,
    rewardName: row.rewardName || row.reward_name || '',
    rewardIcon: row.rewardIcon || row.reward_icon || '🎁',
    pointsSpent: Number(row.pointsSpent ?? row.points_spent) || 0,
    status: row.status || 'PENDING',
    requestedAt: ts,
    redeemedAt: ts,
    ...(processedAt ? { processedAt } : {})
  };
}

function normalizeCustomContestRow(row) {
  if (!row) return null;
  let testCases = [];
  if (Array.isArray(row.testCases)) {
    testCases = row.testCases;
  } else if (Array.isArray(row.test_cases)) {
    testCases = row.test_cases;
  } else if (typeof row.test_cases === 'string' && row.test_cases.trim()) {
    try {
      const parsed = JSON.parse(row.test_cases);
      if (Array.isArray(parsed)) testCases = parsed;
    } catch {}
  }

  let lastRunResult = null;
  if (row.lastRunResult && typeof row.lastRunResult === 'object') {
    lastRunResult = row.lastRunResult;
  } else if (row.last_run_result && typeof row.last_run_result === 'object') {
    lastRunResult = row.last_run_result;
  } else if (typeof row.last_run_result === 'string' && row.last_run_result.trim()) {
    try {
      lastRunResult = JSON.parse(row.last_run_result);
    } catch {}
  }

  const out = {
    id: row.id,
    userId: row.userId || row.user_id || row.owner_id || null,
    title: row.title || 'Bài tự luyện',
    description: row.description || '',
    timeLimit: Number(row.timeLimit ?? row.time_limit) || 1000,
    memoryLimit: Number(row.memoryLimit ?? row.memory_limit) || 256,
    testCases,
    createdAt: row.createdAt || row.created_at || null,
    updatedAt: row.updatedAt || row.updated_at || null
  };
  const lastCode = row.lastCode !== undefined ? row.lastCode : row.last_code;
  if (lastCode) out.lastCode = lastCode;
  if (lastRunResult) out.lastRunResult = lastRunResult;
  return out;
}

/**
 * Lấy danh sách toàn bộ huy hiệu / danh hiệu
 */
async function getAchievements() {
  ensureGamificationSchemaAndSeed();
  const sql = `
    SELECT id, code, title, description, icon, category,
           condition_type, condition_value, points, rarity, is_active, created_at, updated_at
    FROM achievements
    ORDER BY points ASC, id ASC
  `;
  const res = await query(sql);
  if (res.rows.length === 0) {
    return DEFAULT_ACHIEVEMENTS.map(normalizeAchievementRow);
  }
  return res.rows.map(normalizeAchievementRow);
}

async function createAchievement(ach) {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });
  const normalized = normalizeAchievementRow(ach);
  const nowIso = normalized.createdAt || new Date().toISOString();
  await query(
    `
      INSERT INTO achievements (
        id, code, title, description, icon, category,
        condition_type, condition_value, points, rarity, is_active, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      ON CONFLICT (id) DO UPDATE SET
        code = excluded.code,
        title = excluded.title,
        description = excluded.description,
        icon = excluded.icon,
        category = excluded.category,
        condition_type = excluded.condition_type,
        condition_value = excluded.condition_value,
        points = excluded.points,
        rarity = excluded.rarity,
        is_active = excluded.is_active,
        updated_at = excluded.updated_at
    `,
    [
      normalized.id,
      normalized.code,
      normalized.name,
      normalized.description,
      normalized.icon,
      normalized.category,
      normalized.conditionType,
      normalized.conditionValue,
      normalized.points,
      normalized.rarity,
      normalized.isActive ? 1 : 0,
      nowIso,
      normalized.updatedAt || nowIso
    ]
  );
  return normalized;
}

async function updateAchievement(id, ach) {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });
  const normalized = normalizeAchievementRow({ ...ach, id });
  const nowIso = normalized.updatedAt || new Date().toISOString();
  await query(
    `
      UPDATE achievements
      SET code = $1,
          title = $2,
          description = $3,
          icon = $4,
          category = $5,
          condition_type = $6,
          condition_value = $7,
          points = $8,
          rarity = $9,
          is_active = $10,
          updated_at = $11
      WHERE id = $12
    `,
    [
      normalized.code,
      normalized.name,
      normalized.description,
      normalized.icon,
      normalized.category,
      normalized.conditionType,
      normalized.conditionValue,
      normalized.points,
      normalized.rarity,
      normalized.isActive ? 1 : 0,
      nowIso,
      id
    ]
  );
  return normalized;
}

async function deleteAchievement(id) {
  const res = await query('DELETE FROM achievements WHERE id = $1 RETURNING id', [id]);
  return res.rows.length > 0;
}

async function getAllStudentAchievements() {
  const res = await query(`
    SELECT id, user_id, achievement_id, unlocked_at
    FROM student_achievements
    ORDER BY unlocked_at DESC
  `);
  return res.rows.map(normalizeStudentAchievementRow);
}

/**
 * Lấy danh sách huy hiệu đã mở khóa của một học sinh
 */
async function getStudentAchievements(userId) {
  const sql = `
    SELECT sa.id, sa.user_id, sa.achievement_id, sa.unlocked_at,
           a.code, a.title, a.description, a.icon, a.category, a.points
    FROM student_achievements sa
    LEFT JOIN achievements a ON a.id = sa.achievement_id
    WHERE sa.user_id = $1
    ORDER BY sa.unlocked_at DESC
  `;
  const res = await query(sql, [userId]);
  return res.rows.map(normalizeStudentAchievementRow);
}

/**
 * Trao huy hiệu cho học sinh (đồng thời cập nhật điểm thưởng user nếu truyền newPoints)
 */
async function awardAchievement(userId, achievementId, options = {}) {
  const unlockedAt = options.awardedAt || options.unlockedAt || new Date().toISOString();
  return await transaction(async (client) => {
    const userCheck = await client.query('SELECT id FROM users WHERE id = $1', [userId]);
    const achCheck = await client.query('SELECT id FROM achievements WHERE id = $1', [achievementId]);
    if (userCheck.rows.length === 0 || achCheck.rows.length === 0) {
      return null;
    }

    const res = await client.query(
      `
        INSERT INTO student_achievements (user_id, achievement_id, unlocked_at)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, achievement_id) DO NOTHING
        RETURNING id, user_id, achievement_id, unlocked_at
      `,
      [userId, achievementId, unlockedAt]
    );

    if (res.rows.length > 0 && options.userPoints !== undefined) {
      await client.query('UPDATE users SET points = $1 WHERE id = $2', [
        Number(options.userPoints) || 0,
        userId
      ]);
    }

    if (res.rows.length > 0) {
      return normalizeStudentAchievementRow(res.rows[0]);
    }

    const existing = await client.query(
      'SELECT id, user_id, achievement_id, unlocked_at FROM student_achievements WHERE user_id = $1 AND achievement_id = $2',
      [userId, achievementId]
    );
    return existing.rows[0] ? normalizeStudentAchievementRow(existing.rows[0]) : null;
  });
}

/**
 * Lấy danh sách phần thưởng
 */
async function getRewards() {
  ensureGamificationSchemaAndSeed();
  const sql = `
    SELECT id, name, description, points_cost, icon, image, stock, is_active, created_at, updated_at
    FROM rewards
    ORDER BY points_cost ASC, id ASC
  `;
  const res = await query(sql);
  if (res.rows.length === 0) {
    return DEFAULT_REWARDS.map(normalizeRewardRow);
  }
  return res.rows.map(normalizeRewardRow);
}

async function createReward(reward) {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });
  const normalized = normalizeRewardRow(reward);
  const nowIso = normalized.createdAt || new Date().toISOString();
  await query(
    `
      INSERT INTO rewards (
        id, name, description, points_cost, icon, image, stock, is_active, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        points_cost = excluded.points_cost,
        icon = excluded.icon,
        image = excluded.image,
        stock = excluded.stock,
        is_active = excluded.is_active,
        updated_at = excluded.updated_at
    `,
    [
      normalized.id,
      normalized.name,
      normalized.description,
      normalized.pointsRequired,
      normalized.icon,
      normalized.image,
      normalized.stock,
      normalized.isActive ? 1 : 0,
      nowIso,
      normalized.updatedAt || nowIso
    ]
  );
  return normalized;
}

async function updateReward(id, reward) {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });
  const normalized = normalizeRewardRow({ ...reward, id });
  const nowIso = normalized.updatedAt || new Date().toISOString();
  await query(
    `
      UPDATE rewards
      SET name = $1,
          description = $2,
          points_cost = $3,
          icon = $4,
          image = $5,
          stock = $6,
          is_active = $7,
          updated_at = $8
      WHERE id = $9
    `,
    [
      normalized.name,
      normalized.description,
      normalized.pointsRequired,
      normalized.icon,
      normalized.image,
      normalized.stock,
      normalized.isActive ? 1 : 0,
      nowIso,
      id
    ]
  );
  return normalized;
}

async function deleteReward(id) {
  const res = await query('DELETE FROM rewards WHERE id = $1 RETURNING id', [id]);
  return res.rows.length > 0;
}

/**
 * Đổi phần thưởng bằng điểm thưởng (hỗ trợ cả gọi trực tiếp legacy lẫn gọi từ PgAdapter kèm record đầy đủ)
 */
async function redeemReward(userIdOrRecord, rewardId, syncState = {}) {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });

  if (typeof userIdOrRecord === 'object' && userIdOrRecord !== null) {
    const rec = normalizeRedemptionRow(userIdOrRecord);
    return await transaction(async (client) => {
      if (syncState.rewardStock !== undefined) {
        await client.query('UPDATE rewards SET stock = $1, updated_at = $2 WHERE id = $3', [
          Math.max(0, Number(syncState.rewardStock) || 0),
          rec.requestedAt,
          rec.rewardId
        ]);
      }
      if (syncState.userPoints !== undefined) {
        await client.query('UPDATE users SET points = $1 WHERE id = $2', [
          Number(syncState.userPoints) || 0,
          rec.studentId
        ]);
      }
      await client.query(
        `
          INSERT INTO reward_redemptions (
            id, user_id, reward_id, redeemed_at,
            student_name, reward_name, reward_icon, points_spent, status, processed_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          ON CONFLICT (id) DO UPDATE SET
            status = excluded.status,
            processed_at = excluded.processed_at
        `,
        [
          rec.id,
          rec.studentId,
          rec.rewardId,
          rec.requestedAt,
          rec.studentName,
          rec.rewardName,
          rec.rewardIcon,
          rec.pointsSpent,
          rec.status,
          rec.processedAt || null
        ]
      );
      return rec;
    });
  }

  const id = newId('rdm');
  const nowIso = new Date().toISOString();
  const res = await query(
    `
      INSERT INTO reward_redemptions (id, user_id, reward_id, redeemed_at, status)
      VALUES ($1, $2, $3, $4, 'PENDING')
      RETURNING id, user_id, reward_id, redeemed_at, status
    `,
    [id, userIdOrRecord, rewardId, nowIso]
  );
  return normalizeRedemptionRow(res.rows[0]);
}

async function getRewardRedemptions(userId = null) {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });
  const sql = userId
    ? `
      SELECT id, user_id, reward_id, redeemed_at,
             student_name, reward_name, reward_icon, points_spent, status, processed_at
      FROM reward_redemptions
      WHERE user_id = $1
      ORDER BY redeemed_at DESC
    `
    : `
      SELECT id, user_id, reward_id, redeemed_at,
             student_name, reward_name, reward_icon, points_spent, status, processed_at
      FROM reward_redemptions
      ORDER BY redeemed_at DESC
    `;
  const res = await query(sql, userId ? [userId] : []);
  return res.rows.map(normalizeRedemptionRow);
}

async function updateRedemptionStatus(redemptionRecord, refundState = null) {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });
  return await transaction(async (client) => {
    await client.query(
      `
        UPDATE reward_redemptions
        SET status = $1, processed_at = $2
        WHERE id = $3
      `,
      [redemptionRecord.status, redemptionRecord.processedAt || new Date().toISOString(), redemptionRecord.id]
    );
    if (refundState) {
      if (refundState.userId && refundState.userPoints !== undefined) {
        await client.query('UPDATE users SET points = $1 WHERE id = $2', [
          Number(refundState.userPoints) || 0,
          refundState.userId
        ]);
      }
      if (refundState.rewardId && refundState.rewardStock !== undefined) {
        await client.query('UPDATE rewards SET stock = $1 WHERE id = $2', [
          Math.max(0, Number(refundState.rewardStock) || 0),
          refundState.rewardId
        ]);
      }
    }
    return redemptionRecord;
  });
}

async function getStudentCustomContests(userId = null) {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });
  const sql = userId
    ? `
      SELECT id, user_id, owner_id, title, description, time_limit, memory_limit,
             test_cases, last_code, last_run_result, created_at, updated_at
      FROM student_custom_contests
      WHERE user_id = $1 OR owner_id = $1
      ORDER BY updated_at DESC, created_at DESC
    `
    : `
      SELECT id, user_id, owner_id, title, description, time_limit, memory_limit,
             test_cases, last_code, last_run_result, created_at, updated_at
      FROM student_custom_contests
      ORDER BY updated_at DESC, created_at DESC
    `;
  const res = await query(sql, userId ? [userId] : []);
  return res.rows.map(normalizeCustomContestRow);
}

async function upsertStudentCustomContest(record) {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });
  const ownerId = record.userId || null;
  let fkUserId = null;
  if (ownerId) {
    const userRes = await query('SELECT id FROM users WHERE id = $1', [ownerId]);
    if (userRes.rows.length > 0) {
      fkUserId = ownerId;
    }
  }

  const nowIso = new Date().toISOString();
  const createdAt = record.createdAt || nowIso;
  const updatedAt = record.updatedAt || nowIso;
  const testCasesJson = JSON.stringify(Array.isArray(record.testCases) ? record.testCases : []);
  const lastRunJson = record.lastRunResult ? JSON.stringify(record.lastRunResult) : null;

  await query(
    `
      INSERT INTO student_custom_contests (
        id, user_id, owner_id, title, description, time_limit, memory_limit,
        test_cases, last_code, last_run_result, created_at, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (id) DO UPDATE SET
        user_id = excluded.user_id,
        owner_id = excluded.owner_id,
        title = excluded.title,
        description = excluded.description,
        time_limit = excluded.time_limit,
        memory_limit = excluded.memory_limit,
        test_cases = excluded.test_cases,
        last_code = excluded.last_code,
        last_run_result = excluded.last_run_result,
        updated_at = excluded.updated_at
    `,
    [
      record.id,
      fkUserId,
      ownerId,
      record.title || 'Bài tự luyện',
      record.description || '',
      Number(record.timeLimit) || 1000,
      Number(record.memoryLimit) || 256,
      testCasesJson,
      record.lastCode || '',
      lastRunJson,
      createdAt,
      updatedAt
    ]
  );
  return record;
}

async function deleteStudentCustomContest(id, userId = null) {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });
  const res = userId
    ? await query(
        'DELETE FROM student_custom_contests WHERE id = $1 AND (user_id = $2 OR owner_id = $2) RETURNING id',
        [id, userId]
      )
    : await query('DELETE FROM student_custom_contests WHERE id = $1 RETURNING id', [id]);
  return res.rows.length > 0;
}

async function getCustomOfficialReportsMap() {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });
  const res = await query(
    'SELECT id, custom_official_report FROM contests WHERE custom_official_report IS NOT NULL'
  );
  const map = new Map();
  for (const row of res.rows) {
    if (!row.custom_official_report) continue;
    try {
      const parsed = typeof row.custom_official_report === 'string'
        ? JSON.parse(row.custom_official_report)
        : row.custom_official_report;
      if (parsed && typeof parsed === 'object') {
        map.set(row.id, parsed);
      }
    } catch {}
  }
  return map;
}

async function saveOfficialContestReport(contestId, reportObj) {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });
  await query('UPDATE contests SET custom_official_report = $1 WHERE id = $2', [
    JSON.stringify(reportObj),
    contestId
  ]);
  return reportObj;
}

async function resetOfficialContestReport(contestId) {
  ensureGamificationSchemaAndSeed({ skipCatalogSeed: true });
  await query('UPDATE contests SET custom_official_report = NULL WHERE id = $1', [contestId]);
  return true;
}

function getProblemOpenMapSync(userId) {
  const map = new Map();
  const db = pool.dbInstance;
  if (!db || !db.open || !userId) return map;
  try {
    const rows = db.prepare('SELECT problem_id, opened_at FROM problem_open WHERE user_id = ?').all(String(userId));
    for (const r of rows) {
      if (r && r.problem_id && r.opened_at) {
        map.set(r.problem_id, r.opened_at);
      }
    }
  } catch {}
  return map;
}

function getCustomRunCountSync(userId) {
  const db = pool.dbInstance;
  if (!db || !db.open || !userId) return 0;
  try {
    ensureColumnSync(db, 'users', 'custom_run_count', 'INTEGER DEFAULT 0');
    const row = db.prepare('SELECT custom_run_count FROM users WHERE id = ?').get(String(userId));
    return Number(row?.custom_run_count) || 0;
  } catch {
    return 0;
  }
}

function incrementCustomRunCountSync(userId) {
  const db = pool.dbInstance;
  if (!db || !db.open || !userId) return 0;
  try {
    ensureColumnSync(db, 'users', 'custom_run_count', 'INTEGER DEFAULT 0');
    db.prepare('UPDATE users SET custom_run_count = COALESCE(custom_run_count, 0) + 1 WHERE id = ?').run(String(userId));
    const row = db.prepare('SELECT custom_run_count FROM users WHERE id = ?').get(String(userId));
    return Number(row?.custom_run_count) || 0;
  } catch {
    return 0;
  }
}

/**
 * Tự động kiểm tra và trao các danh hiệu cơ bản (First Blood, Speed Demon,...)
 */
async function checkAndAwardAchievements(userId) {
  const awarded = [];
  const subRes = await query('SELECT * FROM submissions WHERE user_id = $1', [userId]);
  const subs = subRes.rows;

  const totalSubs = subs.length;
  const acSubs = subs.filter(s => s.status === 'AC' || s.status === 'Accepted');

  if (totalSubs >= 1) {
    const ach = await awardAchievement(userId, 'ACH_BEG_01');
    if (ach) awarded.push(ach);
  }
  if (acSubs.length >= 1) {
    const ach = await awardAchievement(userId, 'ACH_BEG_02');
    if (ach) awarded.push(ach);
  }
  const distinctAC = new Set(acSubs.map(s => s.problem_id));
  if (distinctAC.size >= 3) {
    const ach = await awardAchievement(userId, 'ACH_BEG_03');
    if (ach) awarded.push(ach);
  }
  if (distinctAC.size >= 5) {
    const ach = await awardAchievement(userId, 'ACH_BEG_04');
    if (ach) awarded.push(ach);
  }

  return awarded;
}

module.exports = {
  ensureGamificationSchemaAndSeed,
  normalizeAchievementRow,
  normalizeRewardRow,
  normalizeStudentAchievementRow,
  normalizeRedemptionRow,
  normalizeCustomContestRow,
  getAchievements,
  createAchievement,
  updateAchievement,
  deleteAchievement,
  getAllStudentAchievements,
  getStudentAchievements,
  awardAchievement,
  getRewards,
  createReward,
  updateReward,
  deleteReward,
  redeemReward,
  getRewardRedemptions,
  updateRedemptionStatus,
  getStudentCustomContests,
  upsertStudentCustomContest,
  deleteStudentCustomContest,
  getCustomOfficialReportsMap,
  saveOfficialContestReport,
  resetOfficialContestReport,
  checkAndAwardAchievements,
  getProblemOpenMapSync,
  getCustomRunCountSync,
  incrementCustomRunCountSync
};
