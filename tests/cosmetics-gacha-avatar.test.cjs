'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sj-cosmetics-test-'));
process.env.SCHOOLJUDGE_DATA_DIR = tmpDir;
process.env.SCHOOLJUDGE_DB_PATH = path.join(tmpDir, 'cosmetics.db');
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

const pool = require('../server/database/pool.cjs');
const db = require('../server/database/index.cjs');
const auth = require('../server/auth.cjs');
const catalog = require('../server/cosmeticsCatalog.cjs');
const cosmeticsStore = require('../server/database/cosmeticsStore.cjs');

// Minimal valid binary headers (>= 12 bytes) for JPEG, PNG, and WebP
const VALID_JPEG_B64 = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0xFF, 0xD9]).toString('base64');
const VALID_PNG_B64 = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52]).toString('base64');
const VALID_WEBP_B64 = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
  Buffer.from([0x00, 0x00, 0x00, 0x00])
]).toString('base64');

describe('Codeforces 8-Tier Gacha, Effects Shop, Pity, Avatar Security & DTO Enrichment (WU-1H)', () => {
  let cls1;
  let cls2;
  let student1;
  let student2;
  let hostUser;
  let contest;

  before(async () => {
    await db.waitForReady();
    cls1 = db.createClass({ id: 'cls-cf-10a1', name: '10A1', grade: 10, teacher: 'GV CF' });
    cls2 = db.createClass({ id: 'cls-cf-hsg', name: 'Đội Tuyển HSG', grade: 10, teacher: 'GV CF' });

    const dummyHash = '$2a$10$abcdefghijklmnopqrstuv1234567890123456789012345678901';
    hostUser = db.createUser({
      id: 'usr-cf-host',
      username: 'cf_host',
      passwordHash: dummyHash,
      fullName: 'Giáo Viên CF',
      role: 'host',
      classId: cls1.id,
      classes: [cls1.id],
      points: 5000
    });
    student1 = db.createUser({
      id: 'usr-cf-s1',
      username: 'tourist_vn',
      passwordHash: dummyHash,
      fullName: 'Nguyễn Minh Quân',
      role: 'user',
      classId: cls1.id,
      classes: [cls1.id, cls2.id],
      points: 2000
    });
    student2 = db.createUser({
      id: 'usr-cf-s2',
      username: 'benq_vn',
      passwordHash: dummyHash,
      fullName: 'Trần Gia Huy',
      role: 'user',
      classId: cls2.id,
      classes: [cls2.id],
      points: 100
    });

    const prob = db.createProblem({
      id: 'prob-cf-1',
      code: 'CF_SUM',
      title: 'Tổng Hai Số CF',
      points: 100
    });
    contest = db.createContest({
      id: 'cnt-cf-1',
      title: 'Codeforces Round #1000',
      scopeType: 'ALL',
      problemIds: [prob.id]
    });
    const sub = db.createSubmission({
      userId: student1.id,
      problemId: prob.id,
      contestId: contest.id,
      code: 'int main(){}',
      status: 'AC',
      score: 100,
      passedTests: 1,
      totalTests: 1
    });
    db.updateSubmission(sub.id, { status: 'AC', score: 100, passedTests: 1, totalTests: 1 });
    await db._writeChain;
  });

  after(async () => {
    await db.close();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  });

  it('1. 8-tier Codeforces catalog has exact 101 items across 7 categories (80 legacy IDs intact + 21 VFX slots), weights=1000, 12 presets & LGM shards-only', () => {
    assert.equal(catalog.RARITY_TIERS.length, 8);
    assert.equal(catalog.TOTAL_GACHA_WEIGHT, 1000);
    assert.equal(catalog.COSMETIC_CATEGORIES.length, 7);
    assert.equal(catalog.COSMETIC_ITEMS.length, 101);
    assert.equal(catalog.DEFAULT_FREE_ITEM_IDS.length, 7);
    assert.equal(catalog.AVATAR_PRESETS.length, 12);

    // Every Gacha pool tier must strictly exclude isDefaultFree items (94 gacha items total)
    let gachaPoolCount = 0;
    for (const tier of catalog.RARITY_TIERS) {
      const poolItems = catalog.ITEMS_BY_RARITY[tier.id];
      assert.ok(Array.isArray(poolItems) && poolItems.length > 0, `Expected non-empty pool for ${tier.id}`);
      for (const it of poolItems) {
        assert.equal(it.isDefaultFree, false, `Free starter ${it.id} must not be in Gacha pool`);
        assert.equal(catalog.isDefaultFreeItem(it.id), false);
      }
      gachaPoolCount += poolItems.length;
    }
    assert.equal(gachaPoolCount, 94);

    const lgmTier = catalog.getRarity('legendary_grandmaster');
    assert.equal(lgmTier.weight, 5);
    assert.equal(lgmTier.dupShards, 750);
    assert.equal(lgmTier.shardPrice, 2400);
    assert.equal(lgmTier.pointsPrice, null);

    const expectedLegacyIds = [
      'ac_newbie_spark', 'ac_pupil_leaf', 'ac_specialist_crystal', 'ac_expert_shield',
      'ac_cm_eclipse', 'ac_master_phoenix', 'ac_gm_crimson_warp', 'ac_lgm_singularity',
      'frame_newbie', 'frame_pupil', 'frame_specialist', 'frame_expert',
      'frame_cm', 'frame_master', 'frame_gm', 'frame_lgm',
      'name_newbie', 'name_pupil', 'name_specialist', 'name_expert',
      'name_cm', 'name_master', 'name_gm', 'name_lgm',
      'aura_newbie', 'aura_pupil', 'aura_specialist', 'aura_expert',
      'aura_cm', 'aura_master', 'aura_gm', 'aura_lgm'
    ];
    for (const id of expectedLegacyIds) {
      assert.ok(catalog.getItem(id), `Expected legacy cosmetic item ${id} to exist`);
    }

    const legacyCategoryCount = catalog.COSMETIC_ITEMS.filter(
      it => ['ac_effect', 'avatar_frame', 'nameplate', 'profile_aura'].includes(it.category)
    ).length;
    assert.equal(legacyCategoryCount, 80);

    const expectedNewIds = [
      'tk_kawaii_rain', 'tk_sakura_rainbow', 'tk_meteor_nebula', 'tk_pixel_parade',
      'tk_constellation_laser', 'tk_golden_code_rain', 'tk_prism_shatter', 'tk_arcane_lightning', 'tk_black_hole',
      'vb_cute_corners', 'vb_sakura_petals', 'vb_frost_ice', 'vb_streak_aura', 'vb_cyber_circuit', 'vb_galaxy_nebula',
      'ct_stardust', 'ct_cat_paws', 'ct_pastel_rainbow', 'ct_sakura_blossom', 'ct_cyber_plasma', 'ct_celestial_comet'
    ];
    for (const id of expectedNewIds) {
      assert.ok(catalog.getItem(id), `Expected new VFX cosmetic item ${id} to exist`);
    }

    const expectedFreeIds = [
      'tk_kawaii_rain', 'tk_sakura_rainbow', 'tk_meteor_nebula',
      'vb_cute_corners', 'vb_sakura_petals',
      'ct_stardust', 'ct_cat_paws'
    ];
    assert.deepEqual([...catalog.DEFAULT_FREE_ITEM_IDS].sort(), [...expectedFreeIds].sort());
    for (const fid of expectedFreeIds) {
      const it = catalog.getItem(fid);
      assert.equal(it.isDefaultFree, true);
      assert.equal(it.shardPrice, 0);
      assert.equal(it.pointsPrice, 0);
      assert.equal(catalog.isDefaultFreeItem(fid), true);
    }

    // Verify frontend src/types/cosmetics.ts declares every exact item ID from backend catalog
    const tsSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'types', 'cosmetics.ts'), 'utf8');
    for (const item of catalog.COSMETIC_ITEMS) {
      assert.ok(tsSource.includes(`id: '${item.id}'`), `src/types/cosmetics.ts missing item id '${item.id}'`);
    }

    assert.deepEqual(catalog.PITY_THRESHOLDS, { cm: 10, master: 25, gm: 50, lgm: 80 });
  });

  it('2. Idempotent badge -> ticket claim grants +1 ticket per newly unlocked achievement', async () => {
    db.awardAchievement(student1.id, 'ACH_BEG_01');
    db.awardAchievement(student1.id, 'ACH_BEG_02');
    db.awardAchievement(student1.id, 'ACH_BEG_03');
    await db._writeChain;

    const beforeState = cosmeticsStore.getUserCosmeticsState(student1.id);
    assert.equal(beforeState.unclaimedBadgeCount, 3);

    const claim1 = cosmeticsStore.claimBadgeTickets(student1.id);
    assert.equal(claim1.claimedCount, 3);
    assert.equal(claim1.tickets, 3);
    assert.equal(claim1.unclaimedBadgeCount, 0);

    // Second claim is strictly idempotent (0 duplicate tickets!)
    const claim2 = cosmeticsStore.claimBadgeTickets(student1.id);
    assert.equal(claim2.claimedCount, 0);
    assert.equal(claim2.tickets, 3);

    // Award 1 more achievement -> claims exactly +1 ticket
    db.awardAchievement(student1.id, 'ACH_BEG_04');
    await db._writeChain;
    const claim3 = cosmeticsStore.claimBadgeTickets(student1.id);
    assert.equal(claim3.claimedCount, 1);
    assert.equal(claim3.tickets, 4);
  });

  it('3. Atomic Gacha x1/x10 rolls: insufficient funds 400, 10-pull >= Expert guarantee, duplicate -> shards, gachaEnabled guard', () => {
    // Insufficient tickets for x10 (has 4) -> 400 and balance unchanged
    assert.throws(
      () => cosmeticsStore.rollGacha(student1.id, { count: 10, currency: 'tickets' }),
      (err) => err.status === 400
    );
    assert.equal(cosmeticsStore.getUserCosmeticsState(student1.id).tickets, 4);

    // Insufficient points for student2 (has 100 < 540) -> 400
    assert.throws(
      () => cosmeticsStore.rollGacha(student2.id, { count: 10, currency: 'points' }),
      (err) => err.status === 400
    );

    // Perform x10 pull with points on student1 -> deducts 540 atomically & syncs pgAdapter cache
    const ptsBefore = db.getUserById(student1.id).points;
    const roll10 = cosmeticsStore.rollGacha(student1.id, { count: 10, currency: 'points' });
    assert.equal(roll10.results.length, 10);
    assert.equal(roll10.points, ptsBefore - 540);
    assert.equal(db.getUserById(student1.id).points, ptsBefore - 540);
    assert.ok(
      roll10.results.some(r => r.rankOrder >= 4),
      '10-pull must guarantee at least 1 item >= Expert (rankOrder >= 4)'
    );

    // Perform x1 pull with ticket -> deducts 1 ticket (4 -> 3)
    const roll1 = cosmeticsStore.rollGacha(student1.id, { count: 1, currency: 'tickets' });
    assert.equal(roll1.results.length, 1);
    assert.equal(roll1.tickets, 3);

    // Duplicate conversion check: give student1 all 4 newbie items & force a known duplicate via direct check or many pulls
    const state = cosmeticsStore.getUserCosmeticsState(student1.id);
    assert.ok(state.totalPulls === 11);
    assert.equal(state.history.length, 11);

    // Disable Gacha via Admin config -> 403
    cosmeticsStore.saveCosmeticsConfig({ gachaEnabled: false });
    assert.throws(
      () => cosmeticsStore.rollGacha(student1.id, { count: 1, currency: 'tickets' }),
      (err) => err.status === 403
    );
    cosmeticsStore.saveCosmeticsConfig({ gachaEnabled: true });
  });

  it('4. Exact Pity thresholds at 10 (CM), 25 (Master), 50 (GM), 80 (LGM) & duplicate -> dupShards', () => {
    const sqlite = pool.dbInstance;

    // Grant plenty of tickets to student2
    cosmeticsStore.grantTickets({ userId: student2.id, amount: 10 });

    // Pity 10 -> Candidate Master
    sqlite.prepare('UPDATE user_cosmetics_profile SET pity_cm = 9, pity_master = 9, pity_gm = 9, pity_lgm = 9 WHERE user_id = ?').run(student2.id);
    const rCm = cosmeticsStore.rollGacha(student2.id, { count: 1, currency: 'tickets' });
    assert.equal(rCm.results[0].rarity, 'candidate_master');
    assert.equal(rCm.results[0].triggeredPity, 'cm');
    assert.equal(rCm.pity.cm, 0);

    // Pity 25 -> Master
    sqlite.prepare('UPDATE user_cosmetics_profile SET pity_cm = 4, pity_master = 24, pity_gm = 24, pity_lgm = 24 WHERE user_id = ?').run(student2.id);
    const rMs = cosmeticsStore.rollGacha(student2.id, { count: 1, currency: 'tickets' });
    assert.equal(rMs.results[0].rarity, 'master');
    assert.equal(rMs.results[0].triggeredPity, 'master');
    assert.equal(rMs.pity.master, 0);
    assert.equal(rMs.pity.cm, 0);

    // Pity 50 -> Grandmaster
    sqlite.prepare('UPDATE user_cosmetics_profile SET pity_cm = 4, pity_master = 4, pity_gm = 49, pity_lgm = 49 WHERE user_id = ?').run(student2.id);
    const rGm = cosmeticsStore.rollGacha(student2.id, { count: 1, currency: 'tickets' });
    assert.equal(rGm.results[0].rarity, 'grandmaster');
    assert.equal(rGm.results[0].triggeredPity, 'gm');
    assert.equal(rGm.pity.gm, 0);

    // Pity 80 -> Legendary Grandmaster + test duplicate conversion -> +750 shards!
    const nowIso = new Date().toISOString();
    const insOwned = sqlite.prepare('INSERT OR IGNORE INTO user_owned_cosmetics (user_id, item_id, obtained_via, obtained_at) VALUES (?, ?, ?, ?)');
    for (const lgmItem of catalog.ITEMS_BY_RARITY.legendary_grandmaster) {
      insOwned.run(student2.id, lgmItem.id, 'test_seed', nowIso);
    }
    const shardsBefore = cosmeticsStore.getUserCosmeticsState(student2.id).shards;
    sqlite.prepare('UPDATE user_cosmetics_profile SET pity_cm = 5, pity_master = 5, pity_gm = 5, pity_lgm = 79 WHERE user_id = ?').run(student2.id);
    const rLgm = cosmeticsStore.rollGacha(student2.id, { count: 1, currency: 'tickets' });
    assert.equal(rLgm.results[0].rarity, 'legendary_grandmaster');
    assert.equal(rLgm.results[0].triggeredPity, 'lgm');
    assert.equal(rLgm.results[0].isDuplicate, true);
    assert.equal(rLgm.results[0].shardsAwarded, 750);
    assert.equal(rLgm.shards, shardsBefore + 750);
    assert.deepEqual(rLgm.pity, { cm: 0, master: 0, gm: 0, lgm: 0 });
  });

  it('5. Effects Shop (LGM shards-only rule), Equip 403 unowned guard & O(1) DTO enrichment everywhere', async () => {
    const sqlite = pool.dbInstance;

    // LGM cannot be bought with points -> 400
    assert.throws(
      () => cosmeticsStore.buyCosmeticItem(student1.id, { itemId: 'name_lgm', currency: 'points' }),
      (err) => err.status === 400
    );

    // Unowned equip -> strictly 403!
    assert.throws(
      () => cosmeticsStore.equipCosmetic(student1.id, { category: 'nameplate', itemId: 'name_lgm' }),
      (err) => err.status === 403
    );

    // Seed 2500 shards -> buy name_lgm with shards!
    sqlite.prepare('UPDATE user_cosmetics_profile SET shards = 2500 WHERE user_id = ?').run(student1.id);
    const buyLgm = cosmeticsStore.buyCosmeticItem(student1.id, { itemId: 'name_lgm', currency: 'shards' });
    assert.equal(buyLgm.shards, 100);
    assert.ok(buyLgm.ownedItemIds.includes('name_lgm'));

    // Re-buying owned item -> 400
    assert.throws(
      () => cosmeticsStore.buyCosmeticItem(student1.id, { itemId: 'name_lgm', currency: 'shards' }),
      (err) => err.status === 400
    );

    // Buy a tier 1..7 item with points (or pick an unowned tier-2 item)
    const unownedPupil = catalog.ITEMS_BY_RARITY.pupil.find(it => !buyLgm.ownedItemIds.includes(it.id));
    if (unownedPupil) {
      const ptsPre = db.getUserById(student1.id).points;
      const buyPts = cosmeticsStore.buyCosmeticItem(student1.id, { itemId: unownedPupil.id, currency: 'points' });
      assert.equal(buyPts.points, ptsPre - 150);
    }

    // Wrong category equip -> 400
    assert.throws(
      () => cosmeticsStore.equipCosmetic(student1.id, { category: 'avatar_frame', itemId: 'name_lgm' }),
      (err) => err.status === 400
    );

    // Equip owned name_lgm + preset avatar -> verify DTO enrichment across ALL endpoints/methods
    cosmeticsStore.equipCosmetic(student1.id, { category: 'nameplate', itemId: 'name_lgm' });
    cosmeticsStore.saveUserAvatar(student1.id, { type: 'preset', presetId: 'preset:lgm_crown' });
    db.bumpCacheVersion('users');

    const pub = db.getUserCosmeticsPublic(student1.id);
    assert.equal(pub.avatarUrl, 'preset:lgm_crown');
    assert.equal(pub.equippedCosmetics.nameplate, 'name_lgm');

    const uById = db.getUserById(student1.id);
    assert.equal(uById.avatarUrl, 'preset:lgm_crown');
    assert.equal(uById.equippedCosmetics.nameplate, 'name_lgm');

    const safe = auth.safeUser(uById);
    assert.equal(safe.avatarUrl, 'preset:lgm_crown');
    assert.equal(safe.equippedCosmetics.nameplate, 'name_lgm');

    const ratingLb = db.getRatingLeaderboard();
    const s1Rating = ratingLb.find(r => r.userId === student1.id);
    assert.equal(s1Rating.avatarUrl, 'preset:lgm_crown');
    assert.equal(s1Rating.equippedCosmetics.nameplate, 'name_lgm');

    const contestLb = db.getContestLeaderboard(contest.id);
    const s1Contest = contestLb.find(r => r.userId === student1.id);
    assert.equal(s1Contest.avatarUrl, 'preset:lgm_crown');
    assert.equal(s1Contest.equippedCosmetics.nameplate, 'name_lgm');

    const globalLb = await db.getLeaderboard();
    const s1Global = globalLb.find(r => (r.userId || r.id) === student1.id);
    assert.equal(s1Global.avatarUrl, 'preset:lgm_crown');
    assert.equal(s1Global.equippedCosmetics.nameplate, 'name_lgm');
  });

  it('6. Avatar upload security: JPEG/PNG/WebP magic-byte pass vs SVG/HTML/oversize/traversal reject & allowAvatarUpload guard', () => {
    // Invalid preset -> 400
    assert.throws(
      () => cosmeticsStore.saveUserAvatar(student1.id, { type: 'preset', presetId: 'preset:malicious' }),
      (err) => err.status === 400
    );

    // SVG disguised as PNG -> 400
    const svgB64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>', 'utf8').toString('base64');
    assert.throws(
      () => cosmeticsStore.saveUserAvatar(student1.id, { type: 'upload', dataBase64: svgB64, mimeType: 'image/png' }),
      (err) => err.status === 400
    );

    // HTML disguised as JPEG -> 400
    const htmlB64 = Buffer.from('<html><script>alert(1)</script></html>', 'utf8').toString('base64');
    assert.throws(
      () => cosmeticsStore.saveUserAvatar(student1.id, { type: 'upload', dataBase64: htmlB64, mimeType: 'image/jpeg' }),
      (err) => err.status === 400
    );

    // Oversize (> 512 KB) -> 413
    const bigBuf = Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), Buffer.alloc(520 * 1024)]);
    assert.throws(
      () => cosmeticsStore.saveUserAvatar(student1.id, { type: 'upload', dataBase64: bigBuf.toString('base64') }),
      (err) => err.status === 413
    );

    // Valid JPEG, PNG, and WebP pass & clean up old uploaded files
    const upJpg = cosmeticsStore.saveUserAvatar(student1.id, { type: 'upload', dataBase64: `data:image/jpeg;base64,${VALID_JPEG_B64}` });
    assert.match(upJpg.avatarUrl, /^\/api\/avatars\/av_[a-zA-Z0-9_-]+\.jpg\?v=\d+$/);
    const jpgName = upJpg.avatarUrl.replace('/api/avatars/', '').split('?')[0];
    const jpgResolved = cosmeticsStore.resolveAvatarFilePath(jpgName);
    assert.ok(jpgResolved && fs.existsSync(jpgResolved.filePath));
    assert.equal(jpgResolved.mimeType, 'image/jpeg');

    const upPng = cosmeticsStore.saveUserAvatar(student1.id, { type: 'upload', dataBase64: VALID_PNG_B64 });
    assert.match(upPng.avatarUrl, /\.png\?v=\d+$/);
    // Previous JPEG file must be cleaned up automatically
    assert.equal(fs.existsSync(jpgResolved.filePath), false);

    const upWebp = cosmeticsStore.saveUserAvatar(student1.id, { type: 'upload', dataBase64: VALID_WEBP_B64 });
    assert.match(upWebp.avatarUrl, /\.webp\?v=\d+$/);
    const webpName = upWebp.avatarUrl.replace('/api/avatars/', '').split('?')[0];
    const webpResolved = cosmeticsStore.resolveAvatarFilePath(webpName);
    assert.ok(webpResolved && fs.existsSync(webpResolved.filePath));
    assert.equal(webpResolved.mimeType, 'image/webp');

    // Path traversal & invalid extension rejection
    assert.equal(cosmeticsStore.resolveAvatarFilePath('../cosmetics.db'), null);
    assert.equal(cosmeticsStore.resolveAvatarFilePath('av_evil.svg'), null);
    assert.equal(cosmeticsStore.resolveAvatarFilePath('av_sub/file.png'), null);

    // allowAvatarUpload = false blocks students (403) while allowing host
    cosmeticsStore.saveCosmeticsConfig({ allowAvatarUpload: false });
    assert.throws(
      () => cosmeticsStore.saveUserAvatar(student1.id, { type: 'upload', dataBase64: VALID_PNG_B64 }, { isHost: false }),
      (err) => err.status === 403
    );
    const hostUp = cosmeticsStore.saveUserAvatar(hostUser.id, { type: 'upload', dataBase64: VALID_PNG_B64 }, { isHost: true });
    assert.match(hostUp.avatarUrl, /\.png\?v=\d+$/);
    cosmeticsStore.saveCosmeticsConfig({ allowAvatarUpload: true });

    // clearUserAvatar removes file from disk and clears avatarUrl
    const cleared = cosmeticsStore.clearUserAvatar(student1.id);
    assert.equal(cleared.avatarUrl, null);
    assert.equal(fs.existsSync(webpResolved.filePath), false);
    assert.equal(db.getUserCosmeticsPublic(student1.id).avatarUrl, null);
  });

  it('7. Admin ticket grant (single & N:N class) and Admin Overview analytics', () => {
    const t1Before = cosmeticsStore.getUserCosmeticsState(student1.id).tickets;
    const t2Before = cosmeticsStore.getUserCosmeticsState(student2.id).tickets;

    // Class cls2 contains BOTH student1 (N:N enrolled in cls1 + cls2!) and student2 (cls2)
    const classGrant = cosmeticsStore.grantTickets({ classId: cls2.id, amount: 5 });
    assert.equal(classGrant.count, 2);
    assert.ok(classGrant.grantedUserIds.includes(student1.id));
    assert.ok(classGrant.grantedUserIds.includes(student2.id));
    assert.equal(cosmeticsStore.getUserCosmeticsState(student1.id).tickets, t1Before + 5);
    assert.equal(cosmeticsStore.getUserCosmeticsState(student2.id).tickets, t2Before + 5);

    // Overview stats
    const overview = cosmeticsStore.getAdminOverview();
    assert.ok(overview.totalPulls >= 15);
    assert.ok(overview.totalOwnedItems >= 4);
    assert.ok(Array.isArray(overview.recentPulls) && overview.recentPulls.length > 0);
    assert.ok(Array.isArray(overview.topCollectors) && overview.topCollectors.length > 0);
    assert.equal(typeof overview.config.gachaEnabled, 'boolean');
  });

  it('8. Round 17 VFX Slots: 7 free starters auto-owned & equippable without points, rare purchase/equip/unequip, Gacha excludes free items, and legacy SQLite table auto-upgrades', async () => {
    const sqlite = pool.dbInstance;
    const dummyHash = '$2a$10$abcdefghijklmnopqrstuv1234567890123456789012345678901';
    const freshStudent = db.createUser({
      id: 'usr-cf-vfx-fresh',
      username: 'vfx_fresh_kid',
      passwordHash: dummyHash,
      fullName: 'Lê Minh VFX',
      role: 'user',
      classId: cls1.id,
      classes: [cls1.id],
      points: 0
    });
    await db._writeChain;

    // 1. Fresh student with 0 points automatically owns all 7 free starter items
    const initState = cosmeticsStore.getUserCosmeticsState(freshStudent.id);
    for (const fid of catalog.DEFAULT_FREE_ITEM_IDS) {
      assert.ok(initState.ownedItemIds.includes(fid), `Fresh student should auto-own free starter ${fid}`);
    }

    // 2. Equipping free starters succeeds immediately with 0 points & persists to public cache
    cosmeticsStore.equipCosmetic(freshStudent.id, { category: 'screen_takeover', itemId: 'tk_kawaii_rain' });
    cosmeticsStore.equipCosmetic(freshStudent.id, { category: 'viewport_border', itemId: 'vb_cute_corners' });
    cosmeticsStore.equipCosmetic(freshStudent.id, { category: 'cursor_trail', itemId: 'ct_cat_paws' });
    const pubFree = cosmeticsStore.getPublicProfileCosmetics(freshStudent.id);
    assert.equal(pubFree.equipped.screen_takeover, 'tk_kawaii_rain');
    assert.equal(pubFree.equipped.viewport_border, 'vb_cute_corners');
    assert.equal(pubFree.equipped.cursor_trail, 'ct_cat_paws');

    // 3. Buying a free starter is cleanly rejected (400)
    assert.throws(
      () => cosmeticsStore.buyCosmeticItem(freshStudent.id, { itemId: 'tk_kawaii_rain', currency: 'points' }),
      (err) => err.status === 400 && err.message.includes('miễn phí')
    );

    // 4. Unowned rare VFX items strictly return 403 on equip
    assert.throws(
      () => cosmeticsStore.equipCosmetic(freshStudent.id, { category: 'screen_takeover', itemId: 'tk_black_hole' }),
      (err) => err.status === 403
    );
    assert.throws(
      () => cosmeticsStore.equipCosmetic(freshStudent.id, { category: 'viewport_border', itemId: 'vb_frost_ice' }),
      (err) => err.status === 403
    );
    assert.throws(
      () => cosmeticsStore.equipCosmetic(freshStudent.id, { category: 'cursor_trail', itemId: 'ct_pastel_rainbow' }),
      (err) => err.status === 403
    );

    // 5. LGM takeover tk_black_hole is shards-only (points -> 400), while specialist VFX items can be bought with points/shards
    assert.throws(
      () => cosmeticsStore.buyCosmeticItem(freshStudent.id, { itemId: 'tk_black_hole', currency: 'points' }),
      (err) => err.status === 400
    );

    db.updateUser(freshStudent.id, { points: 1500 });
    await db._writeChain;
    sqlite.prepare('UPDATE user_cosmetics_profile SET shards = 3000 WHERE user_id = ?').run(freshStudent.id);

    const boughtBorder = cosmeticsStore.buyCosmeticItem(freshStudent.id, { itemId: 'vb_frost_ice', currency: 'points' });
    assert.ok(boughtBorder.ownedItemIds.includes('vb_frost_ice'));
    assert.ok(boughtBorder.ownedItemIds.includes('tk_kawaii_rain'));

    const boughtTrail = cosmeticsStore.buyCosmeticItem(freshStudent.id, { itemId: 'ct_pastel_rainbow', currency: 'points' });
    assert.ok(boughtTrail.ownedItemIds.includes('ct_pastel_rainbow'));

    const boughtLgmTk = cosmeticsStore.buyCosmeticItem(freshStudent.id, { itemId: 'tk_black_hole', currency: 'shards' });
    assert.ok(boughtLgmTk.ownedItemIds.includes('tk_black_hole'));
    assert.equal(boughtLgmTk.shards, 600);

    // Equip rare items + unequip one cleanly
    cosmeticsStore.equipCosmetic(freshStudent.id, { category: 'screen_takeover', itemId: 'tk_black_hole' });
    cosmeticsStore.equipCosmetic(freshStudent.id, { category: 'viewport_border', itemId: 'vb_frost_ice' });
    cosmeticsStore.equipCosmetic(freshStudent.id, { category: 'cursor_trail', itemId: 'ct_pastel_rainbow' });
    let stateAfterEquip = cosmeticsStore.getUserCosmeticsState(freshStudent.id);
    assert.equal(stateAfterEquip.equipped.screen_takeover, 'tk_black_hole');
    assert.equal(stateAfterEquip.equipped.viewport_border, 'vb_frost_ice');
    assert.equal(stateAfterEquip.equipped.cursor_trail, 'ct_pastel_rainbow');

    cosmeticsStore.equipCosmetic(freshStudent.id, { category: 'cursor_trail', itemId: null });
    stateAfterEquip = cosmeticsStore.getUserCosmeticsState(freshStudent.id);
    assert.equal(stateAfterEquip.equipped.cursor_trail, null);

    // 6. Gacha rolls never drop any isDefaultFree item
    cosmeticsStore.grantTickets({ userId: freshStudent.id, amount: 20 });
    const g1 = cosmeticsStore.rollGacha(freshStudent.id, { count: 10, currency: 'tickets' });
    const g2 = cosmeticsStore.rollGacha(freshStudent.id, { count: 10, currency: 'tickets' });
    for (const r of [...g1.results, ...g2.results]) {
      assert.equal(catalog.isDefaultFreeItem(r.itemId), false, `Gacha must never drop free item ${r.itemId}`);
    }

    // 7. Legacy SQLite table without the 3 new VFX columns auto-upgrades idempotently via ALTER TABLE
    sqlite.exec(`
      CREATE TABLE user_cosmetics_profile_legacy (
        user_id TEXT PRIMARY KEY,
        avatar_url TEXT DEFAULT NULL,
        shards INTEGER DEFAULT 0,
        tickets INTEGER DEFAULT 0,
        equipped_ac TEXT DEFAULT NULL,
        equipped_frame TEXT DEFAULT NULL,
        equipped_nameplate TEXT DEFAULT NULL,
        equipped_aura TEXT DEFAULT NULL,
        pity_cm INTEGER DEFAULT 0,
        pity_master INTEGER DEFAULT 0,
        pity_gm INTEGER DEFAULT 0,
        pity_lgm INTEGER DEFAULT 0,
        total_pulls INTEGER DEFAULT 0,
        updated_at TEXT DEFAULT (datetime('now'))
      );
      INSERT INTO user_cosmetics_profile_legacy (
        user_id, avatar_url, shards, tickets, equipped_ac, equipped_frame, equipped_nameplate, equipped_aura,
        pity_cm, pity_master, pity_gm, pity_lgm, total_pulls, updated_at
      )
      SELECT
        user_id, avatar_url, shards, tickets, equipped_ac, equipped_frame, equipped_nameplate, equipped_aura,
        pity_cm, pity_master, pity_gm, pity_lgm, total_pulls, updated_at
      FROM user_cosmetics_profile;
      DROP TABLE user_cosmetics_profile;
      ALTER TABLE user_cosmetics_profile_legacy RENAME TO user_cosmetics_profile;
    `);

    const colsBefore = sqlite.prepare('PRAGMA table_info(user_cosmetics_profile)').all().map(c => c.name);
    assert.equal(colsBefore.includes('equipped_takeover'), false);

    cosmeticsStore.reloadPublicCache();
    const colsAfter = sqlite.prepare('PRAGMA table_info(user_cosmetics_profile)').all().map(c => c.name);
    assert.ok(colsAfter.includes('equipped_takeover'));
    assert.ok(colsAfter.includes('equipped_viewport_border'));
    assert.ok(colsAfter.includes('equipped_cursor_trail'));

    // Re-equipping after legacy upgrade persists cleanly
    cosmeticsStore.equipCosmetic(freshStudent.id, { category: 'screen_takeover', itemId: 'tk_black_hole' });
    assert.equal(cosmeticsStore.getPublicProfileCosmetics(freshStudent.id).equipped.screen_takeover, 'tk_black_hole');
  });
});
