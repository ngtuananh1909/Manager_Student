'use strict';

const crypto = require('crypto');
const { query, transaction } = require('../pool.cjs');

function newId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function hashPassword(password) {
  if (!password) return '';
  return crypto.createHash('sha256').update(password).digest('hex');
}

/**
 * Lấy danh sách toàn bộ người dùng kèm theo danh sách ID lớp học của họ
 */
async function getUsers() {
  const sql = `
    SELECT 
      u.id, u.username, u.password_hash AS "passwordHash", u.full_name AS "fullName",
      u.role, u.streak, u.is_locked AS "isLocked", u.must_change_password AS "mustChangePassword",
      COALESCE(u.contest_rating, 1200) AS "contestRating",
      COALESCE(u.rating_history, '[]'::jsonb) AS "ratingHistory",
      COALESCE(u.points, 0) AS points,
      COALESCE(u.arena_wins, 0) AS "arenaWins",
      COALESCE(u.arena_losses, 0) AS "arenaLosses",
      COALESCE(u.arena_draws, 0) AS "arenaDraws",
      u.created_at AS "createdAt",
      u.device_hardware_hash AS "deviceHardwareHash",
      u.device_os_hash AS "deviceOsHash",
      u.device_registered_at AS "deviceRegisteredAt",
      u.device_unreliable AS "deviceUnreliable",
      u.sbd,
      u.room,
      u.computer_number AS "computerNumber",
      COALESCE(
        array_agg(se.class_id) FILTER (WHERE se.class_id IS NOT NULL),
        ARRAY[]::VARCHAR[]
      ) AS classes
    FROM users u
    LEFT JOIN student_enrollments se ON se.student_id = u.id
    GROUP BY u.id
    ORDER BY u.created_at ASC
  `;
  const res = await query(sql);
  return res.rows.map(row => {
    const classes = Array.isArray(row.classes) ? row.classes : [];
    return {
      ...row,
      classes,
      contestRating: Number(row.contestRating) || 1200,
      ratingHistory: Array.isArray(row.ratingHistory) ? row.ratingHistory : [],
      points: Number(row.points) || 0,
      classId: classes[0] || 'cls-1'
    };
  });
}

/**
 * Tìm người dùng theo ID hoặc username
 */
async function getUser(idOrUsername) {
  if (!idOrUsername) return null;
  const sql = `
    SELECT 
      u.id, u.username, u.password_hash AS "passwordHash", u.full_name AS "fullName",
      u.role, u.streak, u.is_locked AS "isLocked", u.must_change_password AS "mustChangePassword",
      COALESCE(u.contest_rating, 1200) AS "contestRating",
      COALESCE(u.rating_history, '[]'::jsonb) AS "ratingHistory",
      COALESCE(u.points, 0) AS points,
      COALESCE(u.arena_wins, 0) AS "arenaWins",
      COALESCE(u.arena_losses, 0) AS "arenaLosses",
      COALESCE(u.arena_draws, 0) AS "arenaDraws",
      u.created_at AS "createdAt",
      u.device_hardware_hash AS "deviceHardwareHash",
      u.device_os_hash AS "deviceOsHash",
      u.device_registered_at AS "deviceRegisteredAt",
      u.device_unreliable AS "deviceUnreliable",
      u.sbd,
      u.room,
      u.computer_number AS "computerNumber",
      COALESCE(
        array_agg(se.class_id) FILTER (WHERE se.class_id IS NOT NULL),
        ARRAY[]::VARCHAR[]
      ) AS classes
    FROM users u
    LEFT JOIN student_enrollments se ON se.student_id = u.id
    WHERE u.id = $1 OR LOWER(u.username) = LOWER($1)
    GROUP BY u.id
  `;
  const res = await query(sql, [idOrUsername]);
  if (res.rows.length === 0) return null;
  const user = res.rows[0];
  user.classes = Array.isArray(user.classes) ? user.classes : [];
  user.contestRating = Number(user.contestRating) || 1200;
  user.ratingHistory = Array.isArray(user.ratingHistory) ? user.ratingHistory : [];
  user.points = Number(user.points) || 0;
  user.classId = user.classes[0] || 'cls-1';
  return user;
}

/**
 * Tạo người dùng mới
 */
async function createUser(user) {
  if (!user.passwordHash) {
    const error = new Error('A pre-hashed password is required');
    error.code = 'PASSWORD_HASH_REQUIRED';
    throw error;
  }

  const id = user.id || newId('usr');
  const username = user.username.trim().toLowerCase();
  const fullName = user.fullName || user.username;
  const role = user.role || 'user';
  const streak = Number(user.streak) || 1;
  const isLocked = !!user.isLocked;
  const mustChangePassword = !!user.mustChangePassword;

  // Xử lý các lớp học (N:N) - tôn trọng mảng rỗng `classes: []` khi caller truyền tường minh
  const hasExplicitClasses = Array.isArray(user.classes);
  let classes = hasExplicitClasses
    ? user.classes
    : (user.classId ? [user.classId] : []);

  return await transaction(async (client) => {
    // Nếu chưa chỉ định lớp nào và là user thường, mới gán mặc định lớp đầu tiên
    if (!hasExplicitClasses && !user.classId && classes.length === 0 && role === 'user') {
      const clsRes = await client.query('SELECT id FROM classes ORDER BY created_at ASC LIMIT 1');
      if (clsRes.rows.length > 0) classes = [clsRes.rows[0].id];
    }

    const contestRating = Number(user.contestRating) || 1200;
    const ratingHistory = JSON.stringify(Array.isArray(user.ratingHistory) ? user.ratingHistory : []);
    const points = Number(user.points) || 0;
    const arenaWins = Number(user.arenaWins) || 0;
    const arenaLosses = Number(user.arenaLosses) || 0;
    const arenaDraws = Number(user.arenaDraws) || 0;
    const sbd = user.sbd || null;
    const room = user.room || null;
    const computerNumber = user.computerNumber || null;

    const insertUserSql = `
      INSERT INTO users (id, username, password_hash, full_name, role, streak, is_locked, must_change_password, contest_rating, rating_history, points, arena_wins, arena_losses, arena_draws, sbd, room, computer_number)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      RETURNING id, username, password_hash AS "passwordHash", full_name AS "fullName",
                role, streak, is_locked AS "isLocked", must_change_password AS "mustChangePassword",
                contest_rating AS "contestRating", rating_history AS "ratingHistory", points,
                arena_wins AS "arenaWins", arena_losses AS "arenaLosses", arena_draws AS "arenaDraws",
                sbd, room, computer_number AS "computerNumber",
                created_at AS "createdAt"
    `;
    const res = await client.query(insertUserSql, [
      id, username, user.passwordHash, fullName, role, streak, isLocked, mustChangePassword,
      contestRating, ratingHistory, points, arenaWins, arenaLosses, arenaDraws,
      sbd, room, computerNumber
    ]);
    const created = res.rows[0];

    // Ghi vào bảng student_enrollments
    for (const classId of classes) {
      await client.query(`
        INSERT INTO student_enrollments (student_id, class_id)
        SELECT $1, id FROM classes WHERE id = $2
        ON CONFLICT DO NOTHING
      `, [id, classId]);
    }

    created.classes = classes;
    created.classId = classes[0] || null;
    return created;
  });
}

/**
 * Cập nhật thông tin người dùng
 */
async function updateUser(id, updates = {}) {
  const current = await getUser(id);
  if (!current) return null;

  await transaction(async (client) => {
    const fields = [];
    const values = [];
    let idx = 1;

    if (updates.fullName !== undefined) {
      fields.push(`full_name = $${idx++}`);
      values.push(updates.fullName.trim());
    }
    if (updates.isLocked !== undefined) {
      fields.push(`is_locked = $${idx++}`);
      values.push(!!updates.isLocked);
    }
    if (updates.streak !== undefined) {
      fields.push(`streak = $${idx++}`);
      values.push(Number(updates.streak));
    }
    if (updates.mustChangePassword !== undefined) {
      fields.push(`must_change_password = $${idx++}`);
      values.push(!!updates.mustChangePassword);
    }
    if (updates.contestRating !== undefined) {
      fields.push(`contest_rating = $${idx++}`);
      values.push(Number(updates.contestRating) || 1200);
    }
    if (updates.ratingHistory !== undefined) {
      fields.push(`rating_history = $${idx++}`);
      values.push(JSON.stringify(Array.isArray(updates.ratingHistory) ? updates.ratingHistory : []));
    }
    if (updates.points !== undefined) {
      fields.push(`points = $${idx++}`);
      values.push(Number(updates.points) || 0);
    }
    if (updates.arenaWins !== undefined) {
      fields.push(`arena_wins = $${idx++}`);
      values.push(Number(updates.arenaWins) || 0);
    }
    if (updates.arenaLosses !== undefined) {
      fields.push(`arena_losses = $${idx++}`);
      values.push(Number(updates.arenaLosses) || 0);
    }
    if (updates.arenaDraws !== undefined) {
      fields.push(`arena_draws = $${idx++}`);
      values.push(Number(updates.arenaDraws) || 0);
    }

        if (updates.deviceHardwareHash !== undefined) {
      fields.push(`device_hardware_hash = $${idx++}`);
      values.push(updates.deviceHardwareHash);
    }
    if (updates.deviceOsHash !== undefined) {
      fields.push(`device_os_hash = $${idx++}`);
      values.push(updates.deviceOsHash);
    }
    if (updates.deviceRegisteredAt !== undefined) {
      fields.push(`device_registered_at = $${idx++}`);
      values.push(updates.deviceRegisteredAt);
    }
    if (updates.sbd !== undefined) {
      fields.push(`sbd = $${idx++}`);
      values.push(updates.sbd);
    }
    if (updates.room !== undefined) {
      fields.push(`room = $${idx++}`);
      values.push(updates.room);
    }
    if (updates.computerNumber !== undefined) {
      fields.push(`computer_number = $${idx++}`);
      values.push(updates.computerNumber);
    }
    if (updates.deviceUnreliable !== undefined) {
      fields.push(`device_unreliable = $${idx++}`);
      values.push(updates.deviceUnreliable === null ? null : !!updates.deviceUnreliable);
    }

if (fields.length > 0) {
      values.push(current.id);
      const updateSql = `UPDATE users SET ${fields.join(', ')} WHERE id = $${idx}`;
      await client.query(updateSql, values);
    }

    // Cập nhật quan hệ lớp học nếu có
    if (Array.isArray(updates.classes)) {
      await client.query('DELETE FROM student_enrollments WHERE student_id = $1', [current.id]);
      for (const classId of updates.classes) {
        await client.query(
          'INSERT INTO student_enrollments (student_id, class_id) SELECT $1, id FROM classes WHERE id = $2 ON CONFLICT DO NOTHING',
          [current.id, classId]
        );
      }
    } else if (updates.classId) {
      await client.query('DELETE FROM student_enrollments WHERE student_id = $1', [current.id]);
      await client.query(
        'INSERT INTO student_enrollments (student_id, class_id) SELECT $1, id FROM classes WHERE id = $2 ON CONFLICT DO NOTHING',
        [current.id, updates.classId]
      );
    }
  });

  return await getUser(current.id);
}

/**
 * Đổi mật khẩu người dùng
 */
async function setUserPasswordHash(id, passwordHash, mustChangePassword = false) {
  if (!passwordHash) {
    const error = new Error('A pre-hashed password is required');
    error.code = 'PASSWORD_HASH_REQUIRED';
    throw error;
  }
  const sql = `
    UPDATE users 
    SET password_hash = $1, must_change_password = $2 
    WHERE id = $3 OR LOWER(username) = LOWER($3)
    RETURNING id
  `;
  const res = await query(sql, [passwordHash, !!mustChangePassword, id]);
  if (res.rows.length === 0) return null;
  return await getUser(res.rows[0].id);
}

/**
 * Bật/tắt trạng thái khóa tài khoản
 */
async function toggleUserLock(id) {
  const current = await getUser(id);
  if (!current) return null;
  const newLock = !current.isLocked;
  await query('UPDATE users SET is_locked = $1 WHERE id = $2', [newLock, current.id]);
  current.isLocked = newLock;
  return current;
}

/**
 * Xóa người dùng
 */
async function deleteUser(id) {
  const res = await query('DELETE FROM users WHERE id = $1 OR LOWER(username) = LOWER($1) RETURNING id', [id]);
  return res.rows.length > 0;
}

/**
 * Xác thực tài khoản đăng nhập
 */
async function authenticate(username, password) {
  if (!username) return null;
  const user = await getUser(username.trim());
  if (!user) return null;

  const hash = hashPassword(password);
  if (user.passwordHash && user.passwordHash !== hash) {
    return null;
  }
  return user;
}

/**
 * Kiểm tra xem hệ thống có phải lần đầu chạy (chưa có tài khoản admin/host nào)
 */
async function isFirstRun() {
  const res = await query("SELECT COUNT(*) AS count FROM users WHERE role IN ('host', 'admin')");
  return parseInt(res.rows[0].count, 10) === 0;
}

/**
 * Thiết lập tài khoản Admin đầu tiên khi mới cài đặt
 */
async function setupFirstAdmin(adminData) {
  if (!adminData.passwordHash) {
    const error = new Error('A pre-hashed password is required');
    error.code = 'PASSWORD_HASH_REQUIRED';
    throw error;
  }

  return await transaction(async (client) => {
    const adminId = adminData.id || newId('usr');
    const classId = adminData.classId || newId('cls');

    // 1. Tạo lớp mặc định
    const className = adminData.className || "Lớp Tin Học 1";
    await client.query(`
      INSERT INTO classes (id, name, teacher, join_code)
      VALUES ($1, $2, $3, $4)
    `, [classId, className, adminData.fullName || "Quản trị viên / Giáo viên", "TIN01"]);

    // 2. Tạo tài khoản Host
    const insertAdminSql = `
      INSERT INTO users (id, username, password_hash, full_name, role)
      VALUES ($1, $2, $3, $4, 'host')
      RETURNING id, username, password_hash AS "passwordHash", full_name AS "fullName", role, created_at AS "createdAt"
    `;
    const adminRes = await client.query(insertAdminSql, [
      adminId, adminData.username.trim().toLowerCase(), adminData.passwordHash, adminData.fullName || "Quản trị viên / Giáo viên"
    ]);

    // 3. Cập nhật serverName nếu có
    if (adminData.serverName) {
      await client.query(`
        INSERT INTO settings (key, value)
        VALUES ('serverName', $1)
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
      `, [JSON.stringify(adminData.serverName.trim())]);
    }

    return {
      admin: adminRes.rows[0],
      defaultClass: { id: classId, name: className, teacher: adminData.fullName, joinCode: "TIN01" }
    };
  });
}

module.exports = {
  getUsers,
  getUser,
  createUser,
  updateUser,
  setUserPasswordHash,
  toggleUserLock,
  deleteUser,
  authenticate,
  isFirstRun,
  setupFirstAdmin,
  hashPassword
};
