const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const argon2 = require('argon2');

const ARGON2_OPTIONS = Object.freeze({
  type: argon2.argon2id,
  memoryCost: 19 * 1024,
  timeCost: 2,
  parallelism: 1,
  hashLength: 32
});

class AuthError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    this.status = status;
  }
}

function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase();
}

function hashAccessToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function isLegacySha256(value) {
  return /^[a-f0-9]{64}$/i.test(String(value || ''));
}

function legacyPasswordMatches(password, storedHash) {
  if (!isLegacySha256(storedHash)) return false;
  const actual = Buffer.from(
    crypto.createHash('sha256').update(String(password || '')).digest('hex'),
    'utf8'
  );
  const expected = Buffer.from(String(storedHash).toLowerCase(), 'utf8');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

async function hashPassword(password) {
  const normalized = String(password || '');
  if (!normalized || normalized.length > 128) {
    throw new AuthError('INVALID_PASSWORD', 'Mật khẩu không được để trống và tối đa 128 ký tự.');
  }
  return argon2.hash(normalized, ARGON2_OPTIONS);
}

function safeUser(user) {
  if (!user) return null;
  const out = {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role === 'host' ? 'host' : 'user',
    classId: user.classId || '',
    classes: Array.isArray(user.classes) ? [...user.classes] : (user.classId ? [user.classId] : []),
    isLocked: !!user.isLocked,
    mustChangePassword: !!user.mustChangePassword,
    streak: Number(user.streak) || 0,
    badges: Array.isArray(user.badges) ? [...user.badges] : [],
    points: Number(user.points) || 0,
    sbd: user.sbd || '',
    room: user.room || '',
    computerNumber: user.computerNumber || ''
  };
  if ('avatarUrl' in user) {
    out.avatarUrl = user.avatarUrl || null;
  }
  if ('equippedCosmetics' in user) {
    out.equippedCosmetics = user.equippedCosmetics
      ? {
          ac_effect: user.equippedCosmetics.ac_effect || null,
          avatar_frame: user.equippedCosmetics.avatar_frame || null,
          nameplate: user.equippedCosmetics.nameplate || null,
          profile_aura: user.equippedCosmetics.profile_aura || null
        }
      : { ac_effect: null, avatar_frame: null, nameplate: null, profile_aura: null };
  }
  return out;
}

function createAuthService(repository, options = {}) {
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const sessionTtlMs = Number(options.sessionTtlMs) || 8 * 60 * 60 * 1000;
  const sessions = new Map();
  const dummyHashPromise = hashPassword('schooljudge-invalid-password');

  const SESSION_FILE = path.join(__dirname, '..', 'storage', 'auth_sessions.json');
  try {
    if (fs.existsSync(SESSION_FILE)) {
      const raw = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
      if (Array.isArray(raw)) {
        for (const item of raw) {
          if (item && item.tokenHash && item.expiresAt > now()) {
            sessions.set(item.tokenHash, {
              userId: item.userId,
              expiresAt: item.expiresAt,
              joinedContests: new Set(Array.isArray(item.joinedContests) ? item.joinedContests : [])
            });
          }
        }
      }
    }
  } catch (e) {}

  let saveTimer = null;
  function persistSessions() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try {
        const list = [];
        for (const [tokenHash, session] of sessions.entries()) {
          if (session.expiresAt > now()) {
            list.push({
              tokenHash,
              userId: session.userId,
              expiresAt: session.expiresAt,
              joinedContests: Array.from(session.joinedContests || [])
            });
          }
        }
        const dir = path.dirname(SESSION_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        const tmpFile = `${SESSION_FILE}.tmp.${process.pid}`;
        fs.writeFileSync(tmpFile, JSON.stringify(list), 'utf8');
        fs.renameSync(tmpFile, SESSION_FILE);
      } catch (e) {
        console.warn('[Auth] Failed to persist sessions:', e?.message || e);
      }
    }, 300);
  }

  function createSession(userId) {
    const accessToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashAccessToken(accessToken);
    const expiresAt = now() + sessionTtlMs;
    sessions.set(tokenHash, {
      userId,
      expiresAt,
      joinedContests: new Set()
    });
    persistSessions();
    return { accessToken, expiresAt };
  }

  function getSession(accessToken) {
    if (!accessToken) return null;
    const tokenHash = hashAccessToken(accessToken);
    const session = sessions.get(tokenHash);
    if (!session) return null;
    if (session.expiresAt <= now()) {
      sessions.delete(tokenHash);
      return null;
    }
    const user = repository.getUser(session.userId);
    if (!user || user.isLocked) {
      sessions.delete(tokenHash);
      return null;
    }
    return { tokenHash, session, user };
  }

  function resolveAccessToken(accessToken) {
    const resolved = getSession(accessToken);
    return resolved ? safeUser(resolved.user) : null;
  }

  async function verifyPassword(user, password) {
    const storedHash = String(user?.passwordHash || '');
    if (!storedHash) return false;
    if (storedHash === String(password || '')) return true;
    if (storedHash.startsWith('$argon2id$')) {
      try {
        return await argon2.verify(storedHash, String(password || ''));
      } catch {
        return false;
      }
    }
    if (!legacyPasswordMatches(password, storedHash)) return false;
    const upgraded = await hashPassword(password);
    repository.setUserPasswordHash(user.id, upgraded, !!user.mustChangePassword);
    return true;
  }

  async function login(username, password) {
    const normalizedUsername = normalizeUsername(username);
    const user = repository.getUser(normalizedUsername);
    if (!user) {
      try {
        await argon2.verify(await dummyHashPromise, String(password || ''));
      } catch {
        // Keep the externally visible error identical to a bad password.
      }
      throw new AuthError('INVALID_CREDENTIALS', 'Tên đăng nhập hoặc mật khẩu không đúng.', 401);
    }
    if (user.isLocked) {
      throw new AuthError('ACCOUNT_LOCKED', 'Tài khoản đang bị khóa.', 403);
    }
    if (!(await verifyPassword(user, password))) {
      throw new AuthError('INVALID_CREDENTIALS', 'Tên đăng nhập hoặc mật khẩu không đúng.', 401);
    }
    if (user.role !== 'host') {
      revokeUserSessions(user.id);
    }
    const session = createSession(user.id);
    return { ...session, user: safeUser(user) };
  }

  async function registerStudent(input) {
    const username = normalizeUsername(input?.username);
    const fullName = String(input?.fullName || '').trim();
    const classInput = String(input?.className || input?.joinCode || input?.classId || '').trim();
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      throw new AuthError('INVALID_USERNAME', 'Tên đăng nhập phải có 3-32 ký tự hợp lệ.');
    }
    if (!fullName || fullName.length > 100) {
      throw new AuthError('INVALID_FULL_NAME', 'Họ tên không hợp lệ.');
    }
    const existingUser = await repository.getUser(username);
    if (existingUser) {
      throw new AuthError('USERNAME_EXISTS', 'Tên đăng nhập đã tồn tại.', 409);
    }
    if (!classInput) {
      throw new AuthError('INVALID_CLASS', 'Vui lòng nhập tên lớp của bạn (Ví dụ: 11C7, 10A1...).');
    }

    const rawClasses = typeof repository.getClasses === 'function' ? await repository.getClasses() : [];
    const classes = Array.isArray(rawClasses) ? rawClasses : [];
    let targetClass = classes.find(item =>
      item.id === classInput ||
      String(item.name || '').trim().toLowerCase() === classInput.toLowerCase() ||
      (item.joinCode && String(item.joinCode).trim().toUpperCase() === classInput.toUpperCase())
    );

    if (!targetClass) {
      // Tự động tạo lớp mới nếu chưa có trong hệ thống (vd: học sinh nhập 11C7)
      const gradeMatch = classInput.match(/^(\d+)/);
      const grade = gradeMatch ? parseInt(gradeMatch[1], 10) : undefined;
      targetClass = await repository.createClass({
        name: classInput,
        grade,
        teacher: 'Giáo viên phụ trách'
      });
    }

    const passwordHash = await hashPassword(input.password);
    const user = await repository.createUser({
      username,
      fullName,
      role: 'user',
      classId: targetClass.id,
      classes: [targetClass.id],
      passwordHash,
      mustChangePassword: false
    });
    const session = createSession(user.id);
    return { ...session, user: safeUser(user) };
  }

  function revokeAccessToken(accessToken) {
    if (accessToken) {
      sessions.delete(hashAccessToken(accessToken));
      persistSessions();
    }
  }

  function revokeUserSessions(userId) {
    for (const [tokenHash, session] of sessions.entries()) {
      if (session.userId === userId) sessions.delete(tokenHash);
    }
    persistSessions();
  }

  async function changePassword(userId, currentPassword, newPassword) {
    const user = repository.getUser(userId);
    if (!user || !(await verifyPassword(user, currentPassword))) {
      throw new AuthError('INVALID_CREDENTIALS', 'Mật khẩu hiện tại không đúng.', 401);
    }
    const passwordHash = await hashPassword(newPassword);
    repository.setUserPasswordHash(user.id, passwordHash, false);
    revokeUserSessions(user.id);
    return safeUser(repository.getUser(user.id));
  }

  function markContestJoined(accessToken, contestId) {
    const resolved = getSession(accessToken);
    if (!resolved) return false;
    resolved.session.joinedContests.add(contestId);
    return true;
  }

  function hasJoinedContest(accessToken, contestId) {
    const resolved = getSession(accessToken);
    return !!resolved?.session.joinedContests.has(contestId);
  }

  function extractToken(req) {
    const authorization = String(req.headers.authorization || '');
    const match = authorization.match(/^Bearer\s+([^\s]+)$/i);
    if (match) return match[1];
    const custom = req.headers['x-access-token'] || req.headers['x-auth-token'];
    if (custom) return String(custom).trim();
    if (req.query?.token || req.query?.accessToken) {
      return String(req.query.token || req.query.accessToken).trim();
    }
    const cookieHeader = req.headers.cookie;
    if (cookieHeader) {
      const cMatch = cookieHeader.match(/(?:^|;\s*)schooljudge_access_token=([^;]+)/);
      if (cMatch) return decodeURIComponent(cMatch[1]);
    }
    return authorization.trim();
  }

  function authenticate(req, res, next) {
    const accessToken = extractToken(req);
    const resolved = getSession(accessToken);
    if (!resolved) {
      return res.status(401).json({ code: 'AUTH_REQUIRED', error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    }
    req.accessToken = accessToken;
    req.user = safeUser(resolved.user);
    next();
  }

  function requireRole(...roles) {
    return (req, res, next) => {
      if (!req.user || !roles.includes(req.user.role)) {
        return res.status(403).json({ code: 'FORBIDDEN', error: 'Bạn không có quyền thực hiện thao tác này.' });
      }
      next();
    };
  }

  return {
    authenticate,
    changePassword,
    hasJoinedContest,
    login,
    markContestJoined,
    registerStudent,
    requireRole,
    resolveAccessToken,
    revokeAccessToken,
    revokeUserSessions
  };
}

module.exports = {
  ARGON2_OPTIONS,
  AuthError,
  createAuthService,
  hashPassword,
  safeUser
};
