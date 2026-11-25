'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pool = require('./pool.cjs');
const {
  CATEGORY_TO_COLUMN,
  RARITY_TIERS,
  RARITY_BY_ID,
  TOTAL_GACHA_WEIGHT,
  ITEMS_BY_RARITY,
  DEFAULT_FREE_ITEM_IDS,
  PITY_THRESHOLDS,
  DEFAULT_COSMETICS_CONFIG,
  getItem,
  isDefaultFreeItem,
  isValidAvatarPreset,
  getCatalogPayload
} = require('../cosmeticsCatalog.cjs');

const MAX_AVATAR_BYTES = 512 * 1024; // 512 KB
const SAFE_AVATAR_FILENAME_RE = /^av_[a-zA-Z0-9_-]+\.(jpg|png|webp)$/;
const EXT_TO_MIME = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp'
};

let _initializedDb = null;
const _publicCache = new Map();
let _syncHooks = {
  getCachedUserPoints: null,
  syncCachedUserPoints: null
};

function makeHttpError(status, message, code = null) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

function emptyEquipped() {
  return {
    ac_effect: null,
    avatar_frame: null,
    nameplate: null,
    profile_aura: null,
    screen_takeover: null,
    viewport_border: null,
    cursor_trail: null
  };
}

function mergeOwnedWithFreeDefaults(dbOwnedIds) {
  return Array.from(new Set([...(dbOwnedIds || []), ...DEFAULT_FREE_ITEM_IDS]));
}

function getAvatarsDir() {
  const baseDir = process.env.SCHOOLJUDGE_DATA_DIR
    ? path.resolve(process.env.SCHOOLJUDGE_DATA_DIR)
    : process.cwd();
  return path.join(baseDir, 'uploads', 'avatars');
}

function setPointsSyncHooks(hooks = {}) {
  _syncHooks = {
    getCachedUserPoints: typeof hooks.getCachedUserPoints === 'function' ? hooks.getCachedUserPoints : null,
    syncCachedUserPoints: typeof hooks.syncCachedUserPoints === 'function' ? hooks.syncCachedUserPoints : null
  };
}

function ensureCosmeticsTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_cosmetics_profile (
      user_id TEXT PRIMARY KEY,
      avatar_url TEXT DEFAULT NULL,
      shards INTEGER DEFAULT 0,
      tickets INTEGER DEFAULT 0,
      equipped_ac TEXT DEFAULT NULL,
      equipped_frame TEXT DEFAULT NULL,
      equipped_nameplate TEXT DEFAULT NULL,
      equipped_aura TEXT DEFAULT NULL,
      equipped_takeover TEXT DEFAULT NULL,
      equipped_viewport_border TEXT DEFAULT NULL,
      equipped_cursor_trail TEXT DEFAULT NULL,
      pity_cm INTEGER DEFAULT 0,
      pity_master INTEGER DEFAULT 0,
      pity_gm INTEGER DEFAULT 0,
      pity_lgm INTEGER DEFAULT 0,
      total_pulls INTEGER DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_owned_cosmetics (
      user_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      obtained_via TEXT DEFAULT 'gacha',
      obtained_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, item_id)
    );

    CREATE TABLE IF NOT EXISTS gacha_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      rarity TEXT NOT NULL,
      is_duplicate INTEGER DEFAULT 0,
      shards_awarded INTEGER DEFAULT 0,
      triggered_pity TEXT DEFAULT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_gacha_history_user ON gacha_history(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_gacha_history_recent ON gacha_history(created_at DESC);

    CREATE TABLE IF NOT EXISTS badge_ticket_claims (
      user_id TEXT NOT NULL,
      achievement_id TEXT NOT NULL,
      claimed_at TEXT NOT NULL,
      PRIMARY KEY (user_id, achievement_id)
    );
  `);

  // Idempotent column auto-upgrade for existing DBs & restored older backups (zero migrations modified)
  const existingCols = new Set(
    db.prepare('PRAGMA table_info(user_cosmetics_profile)').all().map(c => String(c.name))
  );
  const vfxColumns = [
    'equipped_takeover',
    'equipped_viewport_border',
    'equipped_cursor_trail'
  ];
  for (const col of vfxColumns) {
    if (!existingCols.has(col)) {
      db.exec(`ALTER TABLE user_cosmetics_profile ADD COLUMN ${col} TEXT DEFAULT NULL`);
    }
  }
}

function loadPublicCacheRows(db) {
  _publicCache.clear();
  try {
    const rows = db.prepare(`
      SELECT user_id, avatar_url, equipped_ac, equipped_frame, equipped_nameplate, equipped_aura,
             equipped_takeover, equipped_viewport_border, equipped_cursor_trail
      FROM user_cosmetics_profile
    `).all();
    for (const r of rows) {
      if (r && r.user_id) {
        _publicCache.set(String(r.user_id), rowToPublicEntry(r));
      }
    }
  } catch {
    // Table may not exist yet or DB closed mid-reload
  }
}

function getDb() {
  const db = pool.dbInstance;
  if (!db || !db.open) {
    throw makeHttpError(503, 'Cơ sở dữ liệu SQLite chưa sẵn sàng');
  }
  if (_initializedDb !== db) {
    ensureCosmeticsTables(db);
    _initializedDb = db;
    loadPublicCacheRows(db);
  }
  return db;
}

function rowToPublicEntry(row) {
  if (!row) {
    return { avatarUrl: null, equipped: emptyEquipped() };
  }
  return {
    avatarUrl: row.avatar_url || null,
    equipped: {
      ac_effect: row.equipped_ac || null,
      avatar_frame: row.equipped_frame || null,
      nameplate: row.equipped_nameplate || null,
      profile_aura: row.equipped_aura || null,
      screen_takeover: row.equipped_takeover || null,
      viewport_border: row.equipped_viewport_border || null,
      cursor_trail: row.equipped_cursor_trail || null
    }
  };
}

function reloadPublicCache() {
  _publicCache.clear();
  _initializedDb = null;
  const db = pool.dbInstance;
  if (!db || !db.open) return;
  try {
    // Re-ensure all 4 cosmetics tables exist (critical after hot-restoring an older .db backup)
    getDb();
  } catch {
    // Ignore if DB is closed or unavailable
  }
}

function refreshUserPublicCache(db, userId) {
  const uid = String(userId);
  const row = db.prepare(`
    SELECT user_id, avatar_url, equipped_ac, equipped_frame, equipped_nameplate, equipped_aura,
           equipped_takeover, equipped_viewport_border, equipped_cursor_trail
    FROM user_cosmetics_profile
    WHERE user_id = ?
  `).get(uid);
  const entry = rowToPublicEntry(row);
  _publicCache.set(uid, entry);
  return entry;
}

/**
 * O(1) RAM lookup for user/leaderboard/arena/transcript DTO enrichment
 */
function getPublicProfileCosmetics(userId) {
  if (!userId) {
    return { avatarUrl: null, equipped: emptyEquipped() };
  }
  if (_initializedDb !== pool.dbInstance && pool.dbInstance && pool.dbInstance.open) {
    try { getDb(); } catch {}
  }
  const hit = _publicCache.get(String(userId));
  if (!hit) {
    return { avatarUrl: null, equipped: emptyEquipped() };
  }
  return {
    avatarUrl: hit.avatarUrl,
    equipped: { ...hit.equipped }
  };
}

function ensureProfileRow(db, userId) {
  const uid = String(userId);
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO user_cosmetics_profile (user_id, updated_at)
    VALUES (?, ?)
  `).run(uid, nowIso);
  return db.prepare('SELECT * FROM user_cosmetics_profile WHERE user_id = ?').get(uid);
}

const EFFECTIVE_DEFAULT_COSMETICS_CONFIG = Object.freeze({
  ...DEFAULT_COSMETICS_CONFIG,
  globalSpectacleBanners: DEFAULT_COSMETICS_CONFIG.globalSpectacleBanners !== undefined
    ? Boolean(DEFAULT_COSMETICS_CONFIG.globalSpectacleBanners)
    : true
});

function getCosmeticsConfig() {
  const db = getDb();
  try {
    const row = db.prepare("SELECT value FROM settings WHERE key = 'cosmetics_config'").get();
    if (row && row.value) {
      const parsed = JSON.parse(row.value);
      return {
        gachaEnabled: parsed.gachaEnabled !== undefined ? Boolean(parsed.gachaEnabled) : EFFECTIVE_DEFAULT_COSMETICS_CONFIG.gachaEnabled,
        singlePullPoints: Number.isFinite(Number(parsed.singlePullPoints))
          ? Math.max(10, Math.min(5000, Math.round(Number(parsed.singlePullPoints))))
          : EFFECTIVE_DEFAULT_COSMETICS_CONFIG.singlePullPoints,
        tenPullPoints: Number.isFinite(Number(parsed.tenPullPoints))
          ? Math.max(50, Math.min(50000, Math.round(Number(parsed.tenPullPoints))))
          : EFFECTIVE_DEFAULT_COSMETICS_CONFIG.tenPullPoints,
        allowAvatarUpload: parsed.allowAvatarUpload !== undefined
          ? Boolean(parsed.allowAvatarUpload)
          : EFFECTIVE_DEFAULT_COSMETICS_CONFIG.allowAvatarUpload,
        globalSpectacleBanners: parsed.globalSpectacleBanners !== undefined
          ? Boolean(parsed.globalSpectacleBanners)
          : EFFECTIVE_DEFAULT_COSMETICS_CONFIG.globalSpectacleBanners
      };
    }
  } catch {}
  return { ...EFFECTIVE_DEFAULT_COSMETICS_CONFIG };
}

function saveCosmeticsConfig(rawCfg = {}) {
  const db = getDb();
  const current = getCosmeticsConfig();
  const next = {
    gachaEnabled: rawCfg.gachaEnabled !== undefined ? Boolean(rawCfg.gachaEnabled) : current.gachaEnabled,
    singlePullPoints: rawCfg.singlePullPoints !== undefined
      ? Math.max(10, Math.min(5000, Math.round(Number(rawCfg.singlePullPoints) || EFFECTIVE_DEFAULT_COSMETICS_CONFIG.singlePullPoints)))
      : current.singlePullPoints,
    tenPullPoints: rawCfg.tenPullPoints !== undefined
      ? Math.max(50, Math.min(50000, Math.round(Number(rawCfg.tenPullPoints) || EFFECTIVE_DEFAULT_COSMETICS_CONFIG.tenPullPoints)))
      : current.tenPullPoints,
    allowAvatarUpload: rawCfg.allowAvatarUpload !== undefined
      ? Boolean(rawCfg.allowAvatarUpload)
      : current.allowAvatarUpload,
    globalSpectacleBanners: rawCfg.globalSpectacleBanners !== undefined
      ? Boolean(rawCfg.globalSpectacleBanners)
      : current.globalSpectacleBanners
  };

  db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES ('cosmetics_config', ?, ?)
    ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(JSON.stringify(next), new Date().toISOString());

  return next;
}

function rollWeightedRarity(minRankOrder = 1) {
  const eligible = minRankOrder <= 1
    ? RARITY_TIERS
    : RARITY_TIERS.filter(t => t.rankOrder >= minRankOrder);
  const totalW = minRankOrder <= 1
    ? TOTAL_GACHA_WEIGHT
    : eligible.reduce((sum, t) => sum + t.weight, 0);

  const roll = crypto.randomInt(0, totalW);
  let acc = 0;
  for (const tier of eligible) {
    acc += tier.weight;
    if (roll < acc) return tier.id;
  }
  return eligible[eligible.length - 1].id;
}

function readUserPoints(db, userId) {
  const row = db.prepare('SELECT id, points FROM users WHERE id = ?').get(String(userId));
  if (!row) {
    throw makeHttpError(404, 'Không tìm thấy tài khoản người dùng');
  }
  const dbPoints = Number(row.points) || 0;
  if (_syncHooks.getCachedUserPoints) {
    const cached = _syncHooks.getCachedUserPoints(String(userId));
    if (typeof cached === 'number' && Number.isFinite(cached) && cached !== dbPoints) {
      // Keep SQLite synced with RAM if an async achievement write is still in flight
      db.prepare('UPDATE users SET points = ? WHERE id = ?').run(cached, String(userId));
      return cached;
    }
  }
  return dbPoints;
}

function writeUserPoints(db, userId, newPoints) {
  const safePts = Math.max(0, Math.round(Number(newPoints) || 0));
  db.prepare('UPDATE users SET points = ? WHERE id = ?').run(safePts, String(userId));
  if (_syncHooks.syncCachedUserPoints) {
    _syncHooks.syncCachedUserPoints(String(userId), safePts);
  }
  return safePts;
}

function getUnclaimedBadgeIds(db, userId) {
  const rows = db.prepare(`
    SELECT sa.achievement_id AS achievementId
    FROM student_achievements sa
    WHERE sa.user_id = ?
      AND NOT EXISTS (
        SELECT 1 FROM badge_ticket_claims btc
        WHERE btc.user_id = sa.user_id AND btc.achievement_id = sa.achievement_id
      )
  `).all(String(userId));
  return rows.map(r => r.achievementId);
}

function getUserCosmeticsState(userId) {
  const db = getDb();
  const uid = String(userId);
  const profile = ensureProfileRow(db, uid);
  const points = readUserPoints(db, uid);
  const ownedRows = db.prepare('SELECT item_id FROM user_owned_cosmetics WHERE user_id = ? ORDER BY obtained_at DESC').all(uid);
  const ownedItemIds = mergeOwnedWithFreeDefaults(ownedRows.map(r => r.item_id));
  const unclaimedBadgeIds = getUnclaimedBadgeIds(db, uid);
  const historyRows = db.prepare(`
    SELECT id, item_id AS itemId, rarity, is_duplicate AS isDuplicate,
           shards_awarded AS shardsAwarded, triggered_pity AS triggeredPity,
           created_at AS createdAt
    FROM gacha_history
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT 40
  `).all(uid);

  const history = historyRows.map(h => {
    const item = getItem(h.itemId);
    const tier = RARITY_BY_ID[h.rarity] || null;
    return {
      ...h,
      isDuplicate: Boolean(h.isDuplicate),
      itemName: item ? item.name : h.itemId,
      category: item ? item.category : null,
      rarityLabel: tier ? tier.label : h.rarity,
      color: tier ? tier.color : '#808080'
    };
  });

  return {
    points,
    shards: Number(profile.shards) || 0,
    tickets: Number(profile.tickets) || 0,
    unclaimedBadgeCount: unclaimedBadgeIds.length,
    unclaimedBadgeIds,
    ownedItemIds,
    equipped: {
      ac_effect: profile.equipped_ac || null,
      avatar_frame: profile.equipped_frame || null,
      nameplate: profile.equipped_nameplate || null,
      profile_aura: profile.equipped_aura || null,
      screen_takeover: profile.equipped_takeover || null,
      viewport_border: profile.equipped_viewport_border || null,
      cursor_trail: profile.equipped_cursor_trail || null
    },
    avatarUrl: profile.avatar_url || null,
    pity: {
      cm: Number(profile.pity_cm) || 0,
      master: Number(profile.pity_master) || 0,
      gm: Number(profile.pity_gm) || 0,
      lgm: Number(profile.pity_lgm) || 0
    },
    totalPulls: Number(profile.total_pulls) || 0,
    history,
    config: getCosmeticsConfig()
  };
}

/**
 * Atomic SQLite Gacha roll with server-side crypto.randomInt RNG,
 * 4-tier Codeforces Pity (10/25/50/80), 10-pull >= Expert guarantee, and duplicate -> shards
 */
function rollGacha(userId, options = {}) {
  const count = Number(options.count) === 10 ? 10 : (Number(options.count) === 1 ? 1 : 0);
  if (count !== 1 && count !== 10) {
    throw makeHttpError(400, 'Số lượt quay chỉ hỗ trợ 1 hoặc 10');
  }
  const currency = options.currency === 'tickets' ? 'tickets' : (options.currency === 'points' ? 'points' : '');
  if (!currency) {
    throw makeHttpError(400, 'Loại tiền tệ không hợp lệ (chỉ hỗ trợ tickets hoặc points)');
  }

  const db = getDb();
  const config = getCosmeticsConfig();
  if (!config.gachaEnabled) {
    throw makeHttpError(403, 'Hệ thống Gacha hiện đang tạm khóa bởi quản trị viên');
  }

  const uid = String(userId);
  const runTx = db.transaction(() => {
    const profile = ensureProfileRow(db, uid);
    let points = readUserPoints(db, uid);
    let tickets = Number(profile.tickets) || 0;
    let shards = Number(profile.shards) || 0;
    let pityCm = Number(profile.pity_cm) || 0;
    let pityMaster = Number(profile.pity_master) || 0;
    let pityGm = Number(profile.pity_gm) || 0;
    let pityLgm = Number(profile.pity_lgm) || 0;
    let totalPulls = Number(profile.total_pulls) || 0;

    if (currency === 'tickets') {
      if (tickets < count) {
        throw makeHttpError(400, `Bạn cần ${count} Vé Quay để thực hiện, hiện chỉ có ${tickets} Vé Quay`);
      }
      tickets -= count;
    } else {
      const pointCost = count === 10 ? config.tenPullPoints : config.singlePullPoints;
      if (points < pointCost) {
        throw makeHttpError(400, `Bạn cần ${pointCost} Điểm thưởng để quay, hiện chỉ có ${points} Điểm`);
      }
      points = writeUserPoints(db, uid, points - pointCost);
    }

    const ownedRows = db.prepare('SELECT item_id FROM user_owned_cosmetics WHERE user_id = ?').all(uid);
    const ownedSet = new Set(ownedRows.map(r => r.item_id));

    const insertOwned = db.prepare(`
      INSERT OR IGNORE INTO user_owned_cosmetics (user_id, item_id, obtained_via, obtained_at)
      VALUES (?, ?, 'gacha', ?)
    `);
    const insertHistory = db.prepare(`
      INSERT INTO gacha_history (user_id, item_id, rarity, is_duplicate, shards_awarded, triggered_pity, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const results = [];
    let gotExpertOrHigher = false;
    const nowIso = new Date().toISOString();

    for (let i = 0; i < count; i++) {
      pityCm += 1;
      pityMaster += 1;
      pityGm += 1;
      pityLgm += 1;
      totalPulls += 1;

      let rarityId;
      let triggeredPity = null;

      if (pityLgm >= PITY_THRESHOLDS.lgm) {
        rarityId = 'legendary_grandmaster';
        triggeredPity = 'lgm';
      } else if (pityGm >= PITY_THRESHOLDS.gm) {
        rarityId = 'grandmaster';
        triggeredPity = 'gm';
      } else if (pityMaster >= PITY_THRESHOLDS.master) {
        rarityId = 'master';
        triggeredPity = 'master';
      } else if (pityCm >= PITY_THRESHOLDS.cm) {
        rarityId = 'candidate_master';
        triggeredPity = 'cm';
      } else if (count === 10 && i === 9 && !gotExpertOrHigher) {
        rarityId = rollWeightedRarity(4); // >= Expert guarantee on 10-pull
        triggeredPity = 'ten_pull_expert';
      } else {
        rarityId = rollWeightedRarity(1);
      }

      const tier = RARITY_BY_ID[rarityId];
      const poolItems = ITEMS_BY_RARITY[rarityId];
      const item = poolItems[crypto.randomInt(0, poolItems.length)];

      if (tier.rankOrder >= 4) gotExpertOrHigher = true;
      if (tier.rankOrder >= 5) pityCm = 0;
      if (tier.rankOrder >= 6) pityMaster = 0;
      if (tier.rankOrder >= 7) pityGm = 0;
      if (tier.rankOrder >= 8) pityLgm = 0;

      const isDuplicate = ownedSet.has(item.id);
      const shardsAwarded = isDuplicate ? tier.dupShards : 0;
      if (isDuplicate) {
        shards += shardsAwarded;
      } else {
        ownedSet.add(item.id);
        insertOwned.run(uid, item.id, nowIso);
      }

      insertHistory.run(uid, item.id, rarityId, isDuplicate ? 1 : 0, shardsAwarded, triggeredPity, nowIso);

      results.push({
        itemId: item.id,
        item,
        name: item.name,
        category: item.category,
        rarity: rarityId,
        rarityLabel: tier.label,
        ratingBand: tier.ratingBand,
        color: tier.color,
        rankOrder: tier.rankOrder,
        isDuplicate,
        shardsAwarded,
        triggeredPity
      });
    }

    db.prepare(`
      UPDATE user_cosmetics_profile
      SET shards = ?, tickets = ?, pity_cm = ?, pity_master = ?, pity_gm = ?, pity_lgm = ?, total_pulls = ?, updated_at = ?
      WHERE user_id = ?
    `).run(shards, tickets, pityCm, pityMaster, pityGm, pityLgm, totalPulls, nowIso, uid);

    return {
      results,
      points,
      shards,
      tickets,
      pity: {
        cm: pityCm,
        master: pityMaster,
        gm: pityGm,
        lgm: pityLgm
      },
      totalPulls,
      ownedItemIds: mergeOwnedWithFreeDefaults(Array.from(ownedSet))
    };
  });

  return runTx();
}

/**
 * Atomic idempotent Badge -> Gacha Ticket claim (+1 ticket per newly unlocked achievement)
 */
function claimBadgeTickets(userId) {
  const db = getDb();
  const uid = String(userId);

  const runTx = db.transaction(() => {
    const profile = ensureProfileRow(db, uid);
    const unclaimed = getUnclaimedBadgeIds(db, uid);
    let tickets = Number(profile.tickets) || 0;

    if (unclaimed.length > 0) {
      const nowIso = new Date().toISOString();
      const ins = db.prepare(`
        INSERT OR IGNORE INTO badge_ticket_claims (user_id, achievement_id, claimed_at)
        VALUES (?, ?, ?)
      `);
      let actuallyClaimed = 0;
      for (const achId of unclaimed) {
        const info = ins.run(uid, achId, nowIso);
        if (info.changes > 0) actuallyClaimed += 1;
      }
      tickets += actuallyClaimed;
      db.prepare('UPDATE user_cosmetics_profile SET tickets = ?, updated_at = ? WHERE user_id = ?').run(
        tickets,
        nowIso,
        uid
      );
      return {
        claimedCount: actuallyClaimed,
        claimedAchievementIds: unclaimed,
        tickets,
        unclaimedBadgeCount: 0
      };
    }

    return {
      claimedCount: 0,
      claimedAchievementIds: [],
      tickets,
      unclaimedBadgeCount: 0
    };
  });

  return runTx();
}

/**
 * Atomic Shop Purchase (Shards for all 32 items; Points for tiers 1..7, LGM is shards-only)
 */
function buyCosmeticItem(userId, options = {}) {
  const item = getItem(options.itemId);
  if (!item) {
    throw makeHttpError(404, 'Vật phẩm hiệu ứng không tồn tại');
  }
  if (item.isDefaultFree || isDefaultFreeItem(item.id)) {
    throw makeHttpError(400, 'Vật phẩm này đã được mở khóa miễn phí sẵn cho mọi học sinh!');
  }
  const currency = options.currency === 'shards' ? 'shards' : (options.currency === 'points' ? 'points' : '');
  if (!currency) {
    throw makeHttpError(400, 'Loại tiền tệ mua không hợp lệ (chỉ hỗ trợ shards hoặc points)');
  }
  if (currency === 'points' && (item.pointsPrice === null || item.pointsPrice === undefined)) {
    throw makeHttpError(400, 'Vật phẩm Legendary Grandmaster chỉ có thể nhận qua Gacha hoặc đổi bằng Mảnh Rating');
  }

  const db = getDb();
  const uid = String(userId);

  const runTx = db.transaction(() => {
    const profile = ensureProfileRow(db, uid);
    const already = db.prepare('SELECT 1 FROM user_owned_cosmetics WHERE user_id = ? AND item_id = ?').get(uid, item.id);
    if (already) {
      throw makeHttpError(400, 'Bạn đã sở hữu vật phẩm này rồi');
    }

    let points = readUserPoints(db, uid);
    let shards = Number(profile.shards) || 0;
    const nowIso = new Date().toISOString();

    if (currency === 'shards') {
      if (shards < item.shardPrice) {
        throw makeHttpError(400, `Bạn cần ${item.shardPrice} Mảnh Rating để đổi, hiện chỉ có ${shards} Mảnh`);
      }
      shards -= item.shardPrice;
      db.prepare('UPDATE user_cosmetics_profile SET shards = ?, updated_at = ? WHERE user_id = ?').run(shards, nowIso, uid);
    } else {
      if (points < item.pointsPrice) {
        throw makeHttpError(400, `Bạn cần ${item.pointsPrice} Điểm thưởng để mua, hiện chỉ có ${points} Điểm`);
      }
      points = writeUserPoints(db, uid, points - item.pointsPrice);
    }

    db.prepare(`
      INSERT INTO user_owned_cosmetics (user_id, item_id, obtained_via, obtained_at)
      VALUES (?, ?, ?, ?)
    `).run(uid, item.id, currency === 'shards' ? 'shop_shards' : 'shop_points', nowIso);

    const dbOwnedIds = db.prepare('SELECT item_id FROM user_owned_cosmetics WHERE user_id = ?').all(uid).map(r => r.item_id);
    const ownedItemIds = mergeOwnedWithFreeDefaults(dbOwnedIds);

    return {
      item,
      points,
      shards,
      tickets: Number(profile.tickets) || 0,
      ownedItemIds
    };
  });

  return runTx();
}

/**
 * Equip or unequip an owned cosmetic item (strict 403 if unowned and not default-free!)
 */
function equipCosmetic(userId, options = {}) {
  const category = String(options.category || '');
  const column = CATEGORY_TO_COLUMN[category];
  if (!column) {
    throw makeHttpError(400, 'Danh mục trang bị không hợp lệ');
  }

  const db = getDb();
  const uid = String(userId);
  const rawItemId = options.itemId === null || options.itemId === undefined || options.itemId === ''
    ? null
    : String(options.itemId);

  if (rawItemId !== null) {
    const item = getItem(rawItemId);
    if (!item) {
      throw makeHttpError(404, 'Không tìm thấy vật phẩm hiệu ứng');
    }
    if (item.category !== category) {
      throw makeHttpError(400, 'Vật phẩm không thuộc danh mục này');
    }
    if (!item.isDefaultFree && !isDefaultFreeItem(rawItemId)) {
      const owned = db.prepare('SELECT 1 FROM user_owned_cosmetics WHERE user_id = ? AND item_id = ?').get(uid, rawItemId);
      if (!owned) {
        throw makeHttpError(403, 'Bạn chưa sở hữu vật phẩm hiệu ứng này', 'COSMETIC_NOT_OWNED');
      }
    }
  }

  ensureProfileRow(db, uid);
  db.prepare(`UPDATE user_cosmetics_profile SET ${column} = ?, updated_at = ? WHERE user_id = ?`).run(
    rawItemId,
    new Date().toISOString(),
    uid
  );

  return refreshUserPublicCache(db, uid);
}

/**
 * Detect genuine binary image magic bytes (JPEG, PNG, WebP only — rejects SVG/HTML/JS/polyglot text)
 */
function detectSafeImageExt(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'jpg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 &&
    buf[4] === 0x0D && buf[5] === 0x0A && buf[6] === 0x1A && buf[7] === 0x0A
  ) {
    return 'png';
  }
  // WebP: RIFF....WEBP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return 'webp';
  }
  return null;
}

function removeOldUploadedAvatarFile(avatarUrl) {
  if (!avatarUrl || typeof avatarUrl !== 'string') return;
  const match = avatarUrl.match(/^\/api\/avatars\/(av_[a-zA-Z0-9_-]+\.(?:jpg|png|webp))(?:\?.*)?$/);
  if (!match) return;
  const fileName = match[1];
  const resolved = resolveAvatarFilePath(fileName);
  if (resolved && fs.existsSync(resolved.filePath)) {
    try { fs.unlinkSync(resolved.filePath); } catch {}
  }
}

function resolveAvatarFilePath(fileName) {
  if (typeof fileName !== 'string' || !SAFE_AVATAR_FILENAME_RE.test(fileName)) {
    return null;
  }
  const avatarsDir = path.resolve(getAvatarsDir());
  const targetPath = path.resolve(avatarsDir, fileName);
  if (!targetPath.startsWith(avatarsDir + path.sep)) {
    return null;
  }
  const ext = path.extname(fileName).slice(1).toLowerCase();
  return {
    filePath: targetPath,
    mimeType: EXT_TO_MIME[ext] || 'application/octet-stream'
  };
}

/**
 * Save user avatar (allowlisted offline preset OR magic-byte verified JPEG/PNG/WebP <= 512 KB)
 */
function saveUserAvatar(userId, payload = {}, options = {}) {
  const db = getDb();
  const uid = String(userId);
  const isHost = Boolean(options.isHost);
  const profile = ensureProfileRow(db, uid);

  if (payload.type === 'preset') {
    if (!isValidAvatarPreset(payload.presetId)) {
      throw makeHttpError(400, 'Mã ảnh đại diện mẫu (preset) không hợp lệ');
    }
    removeOldUploadedAvatarFile(profile.avatar_url);
    db.prepare('UPDATE user_cosmetics_profile SET avatar_url = ?, updated_at = ? WHERE user_id = ?').run(
      payload.presetId,
      new Date().toISOString(),
      uid
    );
    return refreshUserPublicCache(db, uid);
  }

  if (payload.type === 'upload') {
    const config = getCosmeticsConfig();
    if (!isHost && !config.allowAvatarUpload) {
      throw makeHttpError(403, 'Giáo viên hiện đang tắt chức năng tự tải ảnh đại diện');
    }

    const rawBase64 = String(payload.dataBase64 || '').trim();
    if (!rawBase64) {
      throw makeHttpError(400, 'Thiếu dữ liệu ảnh đại diện');
    }

    // Reject dangerous data URI mime headers immediately
    if (/^data:[^;]*(?:svg|html|javascript|xml)/i.test(rawBase64)) {
      throw makeHttpError(400, 'Định dạng ảnh không được phép (chặn SVG/HTML/Script)');
    }

    const cleanB64 = rawBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').replace(/\s+/g, '');
    if (!cleanB64) {
      throw makeHttpError(400, 'Dữ liệu ảnh base64 rỗng');
    }

    // Quick upper-bound check before allocating huge buffers
    const estBytes = Math.floor((cleanB64.length * 3) / 4);
    if (estBytes > MAX_AVATAR_BYTES + 1024) {
      throw makeHttpError(413, 'Kích thước ảnh đại diện tối đa là 512 KB');
    }

    const buf = Buffer.from(cleanB64, 'base64');
    if (buf.length === 0) {
      throw makeHttpError(400, 'Dữ liệu ảnh không hợp lệ');
    }
    if (buf.length > MAX_AVATAR_BYTES) {
      throw makeHttpError(413, 'Kích thước ảnh đại diện tối đa là 512 KB');
    }

    const ext = detectSafeImageExt(buf);
    if (!ext) {
      throw makeHttpError(400, 'Chỉ chấp nhận file ảnh thật định dạng JPEG, PNG hoặc WebP');
    }

    const avatarsDir = getAvatarsDir();
    fs.mkdirSync(avatarsDir, { recursive: true });

    const safeUidPart = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28) || 'user';
    const fileName = `av_${safeUidPart}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const destPath = path.join(avatarsDir, fileName);
    fs.writeFileSync(destPath, buf);

    removeOldUploadedAvatarFile(profile.avatar_url);

    const publicUrl = `/api/avatars/${fileName}?v=${Date.now()}`;
    db.prepare('UPDATE user_cosmetics_profile SET avatar_url = ?, updated_at = ? WHERE user_id = ?').run(
      publicUrl,
      new Date().toISOString(),
      uid
    );
    return refreshUserPublicCache(db, uid);
  }

  throw makeHttpError(400, 'Loại thao tác avatar không hợp lệ (chỉ hỗ trợ preset hoặc upload)');
}

function clearUserAvatar(userId) {
  const db = getDb();
  const uid = String(userId);
  const profile = ensureProfileRow(db, uid);
  removeOldUploadedAvatarFile(profile.avatar_url);
  db.prepare('UPDATE user_cosmetics_profile SET avatar_url = NULL, updated_at = ? WHERE user_id = ?').run(
    new Date().toISOString(),
    uid
  );
  return refreshUserPublicCache(db, uid);
}

/**
 * Admin: Grant Gacha Tickets to 1 student or an entire class (N:N student_enrollments)
 */
function grantTickets(options = {}) {
  const amount = Math.round(Number(options.amount));
  if (!Number.isFinite(amount) || amount < 1 || amount > 100) {
    throw makeHttpError(400, 'Số lượng Vé Quay tặng phải từ 1 đến 100');
  }

  const db = getDb();
  const targetUserIds = new Set();

  if (options.userId) {
    const u = db.prepare('SELECT id FROM users WHERE id = ?').get(String(options.userId));
    if (!u) throw makeHttpError(404, 'Không tìm thấy học sinh để tặng vé');
    targetUserIds.add(u.id);
  } else if (options.classId) {
    const rows = db.prepare(`
      SELECT DISTINCT u.id
      FROM student_enrollments se
      JOIN users u ON u.id = se.student_id
      WHERE se.class_id = ? AND u.role = 'user'
    `).all(String(options.classId));
    for (const r of rows) targetUserIds.add(r.id);
    if (targetUserIds.size === 0) {
      throw makeHttpError(404, 'Không có học sinh nào trong lớp được chọn');
    }
  } else {
    throw makeHttpError(400, 'Cần chọn userId hoặc classId để tặng Vé Quay');
  }

  const nowIso = new Date().toISOString();
  const grantTx = db.transaction((ids) => {
    const ins = db.prepare('INSERT OR IGNORE INTO user_cosmetics_profile (user_id, updated_at) VALUES (?, ?)');
    const upd = db.prepare('UPDATE user_cosmetics_profile SET tickets = COALESCE(tickets, 0) + ?, updated_at = ? WHERE user_id = ?');
    for (const id of ids) {
      ins.run(id, nowIso);
      upd.run(amount, nowIso, id);
    }
  });

  const idList = Array.from(targetUserIds);
  grantTx(idList);

  return {
    grantedUserIds: idList,
    amount,
    count: idList.length
  };
}

function getAdminOverview() {
  const db = getDb();
  const totalPullsRow = db.prepare('SELECT COUNT(*) AS cnt FROM gacha_history').get();
  const totalOwnedRow = db.prepare('SELECT COUNT(*) AS cnt FROM user_owned_cosmetics').get();

  const rarityRows = db.prepare(`
    SELECT rarity, COUNT(*) AS count
    FROM gacha_history
    GROUP BY rarity
  `).all();
  const rarityBreakdown = {};
  for (const r of rarityRows) rarityBreakdown[r.rarity] = Number(r.count) || 0;

  const recentRows = db.prepare(`
    SELECT gh.id, gh.user_id AS userId, u.username, u.full_name AS fullName,
           gh.item_id AS itemId, gh.rarity, gh.is_duplicate AS isDuplicate,
           gh.shards_awarded AS shardsAwarded, gh.triggered_pity AS triggeredPity,
           gh.created_at AS createdAt
    FROM gacha_history gh
    LEFT JOIN users u ON u.id = gh.user_id
    ORDER BY gh.id DESC
    LIMIT 50
  `).all();

  const recentPulls = recentRows.map(r => {
    const item = getItem(r.itemId);
    const tier = RARITY_BY_ID[r.rarity] || null;
    return {
      ...r,
      isDuplicate: Boolean(r.isDuplicate),
      itemName: item ? item.name : r.itemId,
      category: item ? item.category : null,
      rarityLabel: tier ? tier.label : r.rarity,
      color: tier ? tier.color : '#808080'
    };
  });

  const topCollectors = db.prepare(`
    SELECT u.id AS userId, u.username, u.full_name AS fullName,
           COUNT(uoc.item_id) AS ownedCount,
           COALESCE(ucp.total_pulls, 0) AS totalPulls,
           COALESCE(ucp.shards, 0) AS shards,
           COALESCE(ucp.tickets, 0) AS tickets
    FROM user_owned_cosmetics uoc
    JOIN users u ON u.id = uoc.user_id
    LEFT JOIN user_cosmetics_profile ucp ON ucp.user_id = u.id
    GROUP BY u.id
    ORDER BY ownedCount DESC, totalPulls DESC
    LIMIT 15
  `).all();

  return {
    config: getCosmeticsConfig(),
    totalPulls: totalPullsRow ? Number(totalPullsRow.cnt) : 0,
    totalOwnedItems: totalOwnedRow ? Number(totalOwnedRow.cnt) : 0,
    rarityBreakdown,
    recentPulls,
    topCollectors
  };
}

module.exports = {
  MAX_AVATAR_BYTES,
  SAFE_AVATAR_FILENAME_RE,
  DEFAULT_COSMETICS_CONFIG: EFFECTIVE_DEFAULT_COSMETICS_CONFIG,
  getAvatarsDir,
  setPointsSyncHooks,
  reloadPublicCache,
  getPublicProfileCosmetics,
  getCatalogPayload,
  getCosmeticsConfig,
  saveCosmeticsConfig,
  getUserCosmeticsState,
  rollGacha,
  claimBadgeTickets,
  buyCosmeticItem,
  equipCosmetic,
  saveUserAvatar,
  clearUserAvatar,
  resolveAvatarFilePath,
  detectSafeImageExt,
  grantTickets,
  getAdminOverview
};
