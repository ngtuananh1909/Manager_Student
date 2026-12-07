'use strict';
// Hall of Fame: opt-in public achievement profiles shared inside the LAN.
// Privacy: profiles are hidden by default; only fullName/class/ratings/badges are exposed (never username,
// submissions, source code or testcases). Opt-in settings live in a standalone JSON file so they work
// with any database backend.
const fs = require('fs');
const path = require('path');
const { findSeed, sortHonors } = require('./hallOfFameSeed.cjs');

const RARITY_WEIGHT = { MYTHIC: 6, LEGENDARY: 5, EPIC: 4, RARE: 3, UNCOMMON: 2, COMMON: 1 };
const MAX_BIO = 200;
const MAX_MOTTO = 80;
const MAX_FEATURED = 6;

function cleanText(value, max) {
  return String(value ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function createSettingsStore(getDataDir) {
  let cache = null;
  let filePath = null;

  const resolvePath = () => {
    if (filePath) return filePath;
    let dir = path.join(process.cwd(), 'data');
    try {
      const d = getDataDir && getDataDir();
      if (d) dir = d;
    } catch {}
    try { fs.mkdirSync(dir, { recursive: true }); } catch {}
    filePath = path.join(dir, 'hall_of_fame.json');
    return filePath;
  };

  const load = () => {
    if (cache) return cache;
    try {
      const parsed = JSON.parse(fs.readFileSync(resolvePath(), 'utf8'));
      cache = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      cache = {};
    }
    return cache;
  };

  const persist = () => {
    const target = resolvePath();
    const tmp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), 'utf8');
    fs.renameSync(tmp, target);
  };

  return {
    hasExplicitPublic(userId) {
      const s = load()[userId];
      return !!(s && typeof s.public === 'boolean');
    },
    get(userId) {
      const s = load()[userId];
      return {
        public: !!(s && s.public),
        bio: (s && s.bio) || '',
        motto: (s && s.motto) || '',
        featuredBadgeIds: Array.isArray(s && s.featuredBadgeIds) ? s.featuredBadgeIds : [],
        updatedAt: (s && s.updatedAt) || null,
      };
    },
    set(userId, patch) {
      const all = load();
      all[userId] = { ...(all[userId] || {}), ...patch, updatedAt: new Date().toISOString() };
      persist();
      return this.get(userId);
    },
    explicitIds() {
      return Object.keys(load());
    },
  };
}

function register(app, { db, getDataDir, getCosmeticsStore }) {
  const store = createSettingsStore(getDataDir);
  const wrap = (v) => Promise.resolve(v);

  // Effective settings = stored settings, falling back to the built-in seed (public by default, seed motto).
  const effective = (userId, entry) => {
    const stored = store.get(userId);
    const seed = findSeed(entry);
    if (!seed) return { ...stored, honors: [] };
    return {
      ...stored,
      public: store.hasExplicitPublic(userId) ? stored.public : true,
      motto: stored.motto || seed.motto || '',
      honors: sortHonors(seed.honors),
    };
  };

  async function loadContext() {
    const [rating, board, achievements] = await Promise.all([
      wrap(typeof db.getRatingLeaderboard === 'function' ? db.getRatingLeaderboard(null) : []).catch(() => []),
      wrap(typeof db.getLeaderboard === 'function' ? db.getLeaderboard() : []).catch(() => []),
      wrap(typeof db.getAchievements === 'function' ? db.getAchievements() : []).catch(() => []),
    ]);
    const ratingById = new Map((Array.isArray(rating) ? rating : []).map((r) => [r.userId, r]));
    const solvedById = new Map(
      (Array.isArray(board) ? board : []).map((b) => [b.userId, Number(b.problemsSolved) || 0])
    );
    const achById = new Map((Array.isArray(achievements) ? achievements : []).map((a) => [a.id, a]));
    return { ratingById, solvedById, achById, globalCount: Array.isArray(rating) ? rating.length : 0 };
  }

  async function buildProfile(userId, ctx) {
    const base = ctx.ratingById.get(userId);
    if (!base) return null;
    const user = (await wrap(db.getUser(userId)).catch(() => null)) || {};
    const history = Array.isArray(user.ratingHistory) ? user.ratingHistory : [];
    const earned = await wrap(db.getStudentAchievements(userId)).catch(() => []);
    const settings = effective(userId, base);

    const badges = (Array.isArray(earned) ? earned : [])
      .map((e) => {
        const a = ctx.achById.get(e.achievementId);
        if (!a) return null;
        return {
          id: a.id,
          name: a.name,
          description: a.description,
          icon: a.icon,
          rarity: a.rarity || 'COMMON',
          category: a.category || '',
          points: a.points || 0,
          awardedAt: e.awardedAt || null,
        };
      })
      .filter(Boolean)
      .sort(
        (x, y) =>
          (RARITY_WEIGHT[y.rarity] || 0) - (RARITY_WEIGHT[x.rarity] || 0) ||
          String(y.awardedAt || '').localeCompare(String(x.awardedAt || ''))
      );

    const featured = settings.featuredBadgeIds
      .map((id) => badges.find((b) => b.id === id))
      .filter(Boolean);
    const showcase = featured.length > 0 ? featured : badges.slice(0, 3);

    const ranks = history.map((h) => Number(h.rank)).filter((n) => Number.isFinite(n) && n > 0);
    let avatarUrl = base.avatar || null;
    let equipped = null;
    try {
      const pub = getCosmeticsStore && getCosmeticsStore().getPublicProfileCosmetics(userId);
      if (pub) {
        avatarUrl = pub.avatarUrl || avatarUrl;
        equipped = pub.equipped || null;
      }
    } catch {}

    return {
      userId,
      fullName: base.fullName,
      className: base.className,
      avatarUrl,
      equippedCosmetics: equipped,
      rating: base.rating,
      maxRating: base.maxRating,
      globalRank: base.rank,
      globalCount: ctx.globalCount,
      contestsCount: base.contestsCount,
      points: base.points,
      streak: base.streak,
      solved: ctx.solvedById.get(userId) || 0,
      bestRank: ranks.length ? Math.min(...ranks) : null,
      podiums: ranks.filter((r) => r <= 3).length,
      achievementsCount: badges.length,
      motto: settings.motto,
      bio: settings.bio,
      honors: settings.honors,
      honorsCount: settings.honors.length,
      badges,
      showcase,
      featuredBadgeIds: settings.featuredBadgeIds,
      ratingHistory: history.slice(-30).map((h) => ({
        contestTitle: cleanText(h.contestTitle, 80),
        rank: h.rank ?? null,
        newRating: h.newRating,
        delta: h.delta,
      })),
    };
  }

  const canView = (req, targetId, ctx) => {
    const me = req.user || {};
    if (me.id === targetId) return true;
    if (me.role && me.role !== 'user') return true;
    return effective(targetId, ctx.ratingById.get(targetId)).public;
  };

  app.get('/api/hall-of-fame', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const ctx = await loadContext();
      const entries = [];
      const candidates = new Set(store.explicitIds());
      for (const [id, e] of ctx.ratingById) if (findSeed(e)) candidates.add(id);
      for (const id of candidates) {
        if (!effective(id, ctx.ratingById.get(id)).public) continue;
        const p = await buildProfile(id, ctx);
        if (!p) continue;
        entries.push({
          userId: p.userId,
          fullName: p.fullName,
          className: p.className,
          avatarUrl: p.avatarUrl,
          equippedCosmetics: p.equippedCosmetics,
          rating: p.rating,
          maxRating: p.maxRating,
          contestsCount: p.contestsCount,
          solved: p.solved,
          streak: p.streak,
          points: p.points,
          podiums: p.podiums,
          bestRank: p.bestRank,
          achievementsCount: p.achievementsCount,
          honorsCount: p.honorsCount,
          topHonor: p.honors[0] || null,
          motto: p.motto,
          showcase: p.showcase.slice(0, 3),
        });
      }
      entries.sort(
        (a, b) =>
          b.rating - a.rating || b.points - a.points || String(a.fullName).localeCompare(String(b.fullName))
      );
      const me = req.user?.id ? effective(req.user.id, ctx.ratingById.get(req.user.id)) : null;
      if (me) delete me.honors;
      return res.json({ entries, me });
    } catch (err) {
      console.error('Hall of Fame list error:', err);
      return res.status(500).json({ error: 'Không tải được Hall of Fame.' });
    }
  });

  app.get('/api/hall-of-fame/:userId', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const targetId = String(req.params.userId || '');
      const ctx = await loadContext();
      if (!canView(req, targetId, ctx)) {
        return res.status(403).json({ error: 'Hồ sơ này chưa được công khai.' });
      }
      const profile = await buildProfile(targetId, ctx);
      if (!profile) return res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
      return res.json({
        ...profile,
        isPublic: effective(targetId, ctx.ratingById.get(targetId)).public,
        isMe: req.user?.id === targetId,
      });
    } catch (err) {
      console.error('Hall of Fame profile error:', err);
      return res.status(500).json({ error: 'Không tải được hồ sơ.' });
    }
  });

  app.put('/api/hall-of-fame/me', async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!req.user?.id) return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
    try {
      const body = req.body || {};
      const patch = {};
      if (body.public !== undefined) patch.public = !!body.public;
      if (body.bio !== undefined) patch.bio = cleanText(body.bio, MAX_BIO);
      if (body.motto !== undefined) patch.motto = cleanText(body.motto, MAX_MOTTO);
      if (body.featuredBadgeIds !== undefined) {
        const earned = await wrap(db.getStudentAchievements(req.user.id)).catch(() => []);
        const owned = new Set((Array.isArray(earned) ? earned : []).map((e) => e.achievementId));
        patch.featuredBadgeIds = (Array.isArray(body.featuredBadgeIds) ? body.featuredBadgeIds : [])
          .map(String)
          .filter((id, i, arr) => owned.has(id) && arr.indexOf(id) === i)
          .slice(0, MAX_FEATURED);
      }
      return res.json({ success: true, me: store.set(req.user.id, patch) });
    } catch (err) {
      console.error('Hall of Fame update error:', err);
      return res.status(500).json({ error: 'Không lưu được cài đặt.' });
    }
  });
}

module.exports = { register, cleanText };
