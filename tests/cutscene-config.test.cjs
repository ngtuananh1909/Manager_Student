const assert = require('node:assert/strict');
const fs = require('node:fs');
const nodeModule = require('node:module');
const path = require('node:path');
const vm = require('node:vm');
const { describe, it } = require('node:test');

function loadCutsceneConfig() {
  if (typeof nodeModule.registerHooks === 'function') {
    nodeModule.registerHooks({
      load(url, context, nextLoad) {
        if (url.endsWith('.ts')) {
          return nextLoad(url, { ...context, format: 'module-typescript' });
        }
        return nextLoad(url, context);
      }
    });
    return require('../src/components/VfxStudio/cutsceneConfig.ts');
  }

  const ts = require('typescript');
  const filePath = path.resolve(__dirname, '../src/components/VfxStudio/cutsceneConfig.ts');
  const source = fs.readFileSync(filePath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    fileName: filePath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      strict: true
    }
  });
  const mod = { exports: {} };
  const context = vm.createContext({
    module: mod,
    exports: mod.exports,
    require,
    __filename: filePath,
    __dirname: path.dirname(filePath),
    console
  });
  vm.runInContext(transpiled.outputText, context, { filename: filePath });
  return mod.exports;
}

const cutscene = loadCutsceneConfig();

const EMOJI_OR_DECOR_RE = /[\p{Extended_Pictographic}✦✧✿★☆⚡✨🔥💥👑🌟🏆💎🎯✓✔]/u;
const BANNED_SLOP_RE = /\b(?:GODLIKE|RAMPAGE|ON\s+FIRE|UNSTOPPABLE|DOMINATING|LEGENDARY\s+DROP)\b/i;

describe('cutsceneConfig unified Cutscene Director', () => {
  it('defines all 8 rank profiles with expected base durations and phase invariants', () => {
    const expectedDurations = {
      1: 1600,
      2: 2000,
      3: 2450,
      4: 3050,
      5: 3450,
      6: 3850,
      7: 4300,
      8: 4800
    };

    let prevDuration = 0;
    for (let rank = 1; rank <= 8; rank++) {
      const profile = cutscene.CUTSCENE_RANK_PROFILES[rank];
      assert.ok(profile, `Missing profile for rank ${rank}`);
      assert.equal(profile.rankOrder, rank);
      assert.equal(profile.baseDurationMs, expectedDurations[rank]);
      assert.ok(profile.baseDurationMs > prevDuration, `Rank ${rank} duration must increase`);
      prevDuration = profile.baseDurationMs;

      assert.ok(profile.anticipationEndMs > 0);
      assert.ok(profile.rankBreakEndMs >= profile.anticipationEndMs);
      assert.ok(profile.impactEndMs >= profile.rankBreakEndMs);
      assert.ok(profile.impactEndMs < profile.baseDurationMs - profile.exitMs);
      assert.match(profile.primaryHex, /^#[0-9a-f]{6}$/i);
      assert.match(profile.secondaryHex, /^#[0-9a-f]{6}$/i);
      assert.match(profile.accentHex, /^#[0-9a-f]{6}$/i);
    }
  });

  it('enforces Expert+ (rankOrder >= 4) >= 3000ms floor even under fast speed settings', () => {
    for (let rank = 1; rank <= 8; rank++) {
      const normal = cutscene.resolveCutsceneTiming({ rankOrder: rank });
      assert.equal(normal.totalDurationMs, cutscene.CUTSCENE_RANK_PROFILES[rank].baseDurationMs);
      assert.equal(normal.reduced, false);

      const slow = cutscene.resolveCutsceneTiming({ rankOrder: rank, vfxSpeed: 'slow' });
      assert.equal(slow.totalDurationMs, Math.round(cutscene.CUTSCENE_RANK_PROFILES[rank].baseDurationMs * 1.2));

      const cinematic = cutscene.resolveCutsceneTiming({ rankOrder: rank, themeSpeed: 'cinematic' });
      assert.equal(
        cinematic.totalDurationMs,
        Math.round(cutscene.CUTSCENE_RANK_PROFILES[rank].baseDurationMs * 1.2)
      );

      const fastVfx = cutscene.resolveCutsceneTiming({ rankOrder: rank, vfxSpeed: 'fast' });
      const fastBoth = cutscene.resolveCutsceneTiming({
        rankOrder: rank,
        vfxSpeed: 'fast',
        themeSpeed: 'fast'
      });

      if (rank >= 4) {
        assert.ok(
          fastVfx.totalDurationMs >= 3000,
          `Rank ${rank} fast vfxSpeed must be >= 3000ms, got ${fastVfx.totalDurationMs}`
        );
        assert.ok(
          fastBoth.totalDurationMs >= 3000,
          `Rank ${rank} double-fast must be >= 3000ms, got ${fastBoth.totalDurationMs}`
        );
      } else {
        assert.ok(fastVfx.totalDurationMs < normal.totalDurationMs);
      }
    }
  });

  it('applies theory=1600ms and reducedMotion=1400ms overrides', () => {
    const theoryExpert = cutscene.resolveCutsceneTiming({
      rankOrder: 7,
      vfxSpeed: 'slow',
      eventType: 'theory'
    });
    assert.equal(theoryExpert.totalDurationMs, 1600);
    assert.equal(theoryExpert.hasRankBreak, false);
    assert.equal(theoryExpert.hasImpactFrame, false);
    assert.equal(theoryExpert.reduced, false);

    const reduced = cutscene.resolveCutsceneTiming({
      rankOrder: 8,
      vfxSpeed: 'slow',
      themeSpeed: 'cinematic',
      reducedMotion: true
    });
    assert.equal(reduced.totalDurationMs, 1400);
    assert.equal(reduced.reduced, true);
    assert.equal(reduced.letterboxHeight, '0px');
    assert.equal(reduced.hasRankBreak, false);
    assert.equal(reduced.hasImpactFrame, false);
  });

  it('enables rankBreak strictly on GM (7) and LGM (8) and impactFrame on Expert+ (4..8)', () => {
    for (let rank = 1; rank <= 8; rank++) {
      const timing = cutscene.resolveCutsceneTiming({ rankOrder: rank });
      if (rank >= 7) {
        assert.equal(timing.hasRankBreak, true, `Rank ${rank} should have rankBreak`);
        assert.ok(timing.rankBreakEndMs > timing.anticipationEndMs);
      } else {
        assert.equal(timing.hasRankBreak, false, `Rank ${rank} should not have rankBreak`);
        assert.equal(timing.rankBreakEndMs, timing.anticipationEndMs);
      }
      assert.equal(timing.hasImpactFrame, rank >= 4);
    }
  });

  it('resolves effective rankOrder and theme intensity escalations accurately', () => {
    assert.equal(cutscene.resolveCutsceneRankFromThemeIntensity('light'), 2);
    assert.equal(cutscene.resolveCutsceneRankFromThemeIntensity('medium'), 4);
    assert.equal(cutscene.resolveCutsceneRankFromThemeIntensity('burst'), 6);

    assert.equal(cutscene.resolveEffectiveRankOrder({ acRankOrder: 2, isFirstBlood: true }), 6);
    assert.equal(cutscene.resolveEffectiveRankOrder({ acRankOrder: 1, comboStreak: 5 }), 5);
    assert.equal(cutscene.resolveEffectiveRankOrder({ acRankOrder: 2, eventType: 'checkpoint' }), 6);
    assert.equal(cutscene.resolveEffectiveRankOrder({ acRankOrder: 3, eventType: 'arena_win' }), 6);
    assert.equal(cutscene.resolveEffectiveRankOrder({ acRankOrder: 8, eventType: 'theory' }), 1);
    assert.equal(cutscene.resolveEffectiveRankOrder({ acRankOrder: 8, isFirstBlood: true }), 8);
  });

  it('resolves all 24 CutsceneSceneTheme environments including Eclipse Sever and the full Anime pack', () => {
    const expectedThemes = [
      cutscene.resolveCutsceneSceneTheme(1),
      cutscene.resolveCutsceneSceneTheme(2),
      cutscene.resolveCutsceneSceneTheme(3),
      cutscene.resolveCutsceneSceneTheme(4),
      cutscene.resolveCutsceneSceneTheme(5),
      cutscene.resolveCutsceneSceneTheme(6),
      cutscene.resolveCutsceneSceneTheme(7),
      cutscene.resolveCutsceneSceneTheme(8),
      cutscene.resolveCutsceneSceneTheme(8, 'ac_lgm_sakura_dragon'),
      cutscene.resolveCutsceneSceneTheme(8, 'ac_lgm_event_horizon_crownfall'),
      cutscene.resolveCutsceneSceneTheme(6, 'ac_master_neon_synthwave'),
      cutscene.resolveCutsceneSceneTheme(8, 'ac_anime_eclipse_sever'),
      cutscene.resolveCutsceneSceneTheme(8, 'ac_anime_gojo_purple'),
      cutscene.resolveCutsceneSceneTheme(3, 'ac_anime_frieren_zoltraak'),
      cutscene.resolveCutsceneSceneTheme(4, 'ac_anime_bluelock_egoist'),
      cutscene.resolveCutsceneSceneTheme(4, 'ac_anime_edgerunners_sandevistan'),
      cutscene.resolveCutsceneSceneTheme(5, 'ac_anime_sololeveling_arise'),
      cutscene.resolveCutsceneSceneTheme(6, 'ac_anime_demonslayer_hinokami'),
      cutscene.resolveCutsceneSceneTheme(7, 'ac_anime_sukuna_shrine'),
      cutscene.resolveCutsceneSceneTheme(3, 'ac_anime_naruto_rasenshuriken'),
      cutscene.resolveCutsceneSceneTheme(5, 'ac_anime_aot_paths'),
      cutscene.resolveCutsceneSceneTheme(6, 'ac_anime_onepiece_gear5'),
      cutscene.resolveCutsceneSceneTheme(7, 'ac_anime_bleach_tensa'),
      cutscene.resolveCutsceneSceneTheme(8, 'ac_anime_eva_horizon')
    ];

    assert.deepEqual(expectedThemes, [
      'studio_dawn',
      'emerald_glade',
      'aqua_prism',
      'cobalt_sanctum',
      'amethyst_eclipse',
      'solar_citadel',
      'crimson_vault',
      'astral_singularity',
      'sakura_shrine',
      'chronostasis_zero_hour',
      'cyber_metropolis',
      'anime_eclipse_sever',
      'gojo_hollow_purple',
      'anime_frieren',
      'anime_bluelock',
      'anime_sandevistan',
      'anime_sololeveling',
      'anime_demonslayer',
      'anime_sukuna',
      'anime_naruto',
      'anime_aot',
      'anime_onepiece',
      'anime_bleach',
      'anime_eva'
    ]);

    // Ensure Candidate Master 'ac_cm_eclipse' still resolves cleanly to 'amethyst_eclipse'
    assert.equal(cutscene.resolveCutsceneSceneTheme(5, 'ac_cm_eclipse'), 'amethyst_eclipse');
    assert.equal(cutscene.resolveCutsceneSceneTheme(8, 'tk_eclipse_sever'), 'anime_eclipse_sever');
  });

  it('enforces apex 4-act timing >= 5600ms for anime_eclipse_sever while honoring theory and reducedMotion', () => {
    const normal = cutscene.resolveCutsceneTiming({
      rankOrder: 8,
      sceneTheme: 'anime_eclipse_sever'
    });
    assert.equal(normal.totalDurationMs, 5800);
    assert.equal(normal.anticipationEndMs, 2900);
    assert.equal(normal.rankBreakEndMs, 3944);
    assert.ok(normal.impactEndMs > normal.rankBreakEndMs);
    assert.equal(normal.letterboxHeight, '74px');
    assert.equal(normal.reduced, false);

    const fastBoth = cutscene.resolveCutsceneTiming({
      rankOrder: 8,
      vfxSpeed: 'fast',
      themeSpeed: 'fast',
      acEffectId: 'ac_anime_eclipse_sever'
    });
    assert.ok(
      fastBoth.totalDurationMs >= 5600,
      `Expected Eclipse Sever fast timing >= 5600ms, got ${fastBoth.totalDurationMs}`
    );

    const cinematic = cutscene.resolveCutsceneTiming({
      rankOrder: 8,
      themeSpeed: 'cinematic',
      sceneTheme: 'anime_eclipse_sever'
    });
    assert.equal(cinematic.totalDurationMs, 6960);

    const theory = cutscene.resolveCutsceneTiming({
      rankOrder: 8,
      eventType: 'theory',
      sceneTheme: 'anime_eclipse_sever'
    });
    assert.equal(theory.totalDurationMs, 1600);

    const reduced = cutscene.resolveCutsceneTiming({
      rankOrder: 8,
      reducedMotion: true,
      sceneTheme: 'anime_eclipse_sever'
    });
    assert.equal(reduced.totalDurationMs, 1400);
    assert.equal(reduced.reduced, true);
    assert.equal(reduced.letterboxHeight, '0px');

    const eyebrow = cutscene.formatCutsceneEyebrow(8, 'NHẬT THỰC TRẢM KHÔNG');
    assert.ok(!EMOJI_OR_DECOR_RE.test(eyebrow));
    assert.ok(!BANNED_SLOP_RE.test(eyebrow));
  });

  it('strips AI slop and emojis cleanly without mangling real Vietnamese/English titles', () => {
    assert.equal(cutscene.stripSlopText(null), '');
    assert.equal(cutscene.stripSlopText('🔥 TRIPLE+ AC · 3x ON FIRE!'), 'TRIPLE+ AC · 3x');
    assert.equal(cutscene.stripSlopText('👑 GODLIKE · 8x STREAK!'), '8x STREAK!');
    assert.equal(cutscene.stripSlopText('💥 RAMPAGE · 5x STREAK!'), '5x STREAK!');
    assert.equal(cutscene.stripSlopText('★ ARENA CHAMPION ★'), 'ARENA CHAMPION');
    assert.equal(
      cutscene.stripSlopText('✨ Quy hoạch động trên cây · +100%'),
      'Quy hoạch động trên cây · +100%'
    );
    assert.equal(cutscene.stripSlopText('Legendary Grandmaster'), 'Legendary Grandmaster');

    for (let rank = 1; rank <= 8; rank++) {
      const eyebrow = cutscene.formatCutsceneEyebrow(rank, '★ SOLARIS IMPERIAL GOLD ⚡');
      assert.ok(!EMOJI_OR_DECOR_RE.test(eyebrow), `Eyebrow has emoji/glyph: ${eyebrow}`);
      assert.ok(!BANNED_SLOP_RE.test(eyebrow), `Eyebrow has slop: ${eyebrow}`);
    }

    assert.equal(cutscene.formatCutsceneEventRibbon({ isFirstBlood: true }), 'FIRST BLOOD');
    assert.equal(cutscene.formatCutsceneEventRibbon({ comboStreak: 6 }), 'CHUỖI 6 AC');
    assert.equal(cutscene.formatCutsceneEventRibbon({ eventType: 'checkpoint' }), 'MỞ KHÓA CHẶNG');
    assert.equal(cutscene.formatCutsceneEventRibbon({ eventType: 'arena_win' }), 'THẮNG ĐẤU TRƯỜNG');
    assert.equal(cutscene.formatCutsceneEventRibbon({ eventType: 'ac', comboStreak: 1 }), null);

    const ribbons = [
      cutscene.formatCutsceneEventRibbon({ isFirstBlood: true }),
      cutscene.formatCutsceneEventRibbon({ comboStreak: 8 }),
      cutscene.formatCutsceneEventRibbon({ eventType: 'checkpoint' }),
      cutscene.formatCutsceneEventRibbon({ eventType: 'arena_win' })
    ];
    for (const r of ribbons) {
      assert.ok(r && !EMOJI_OR_DECOR_RE.test(r) && !BANNED_SLOP_RE.test(r));
    }
  });

  it('dispatches CUTSCENE_ABORT_EVENT cleanly when window is available', () => {
    let receivedEventType = null;
    const prevWindow = global.window;
    const prevCustomEvent = global.CustomEvent;
    global.CustomEvent = class MockCustomEvent {
      constructor(type) {
        this.type = type;
      }
    };
    global.window = {
      dispatchEvent(ev) {
        receivedEventType = ev.type;
        return true;
      }
    };
    try {
      cutscene.dispatchCutsceneAbort();
      assert.equal(receivedEventType, cutscene.CUTSCENE_ABORT_EVENT);
      assert.equal(cutscene.CUTSCENE_ABORT_EVENT, 'chaucao-cutscene-abort');
    } finally {
      global.window = prevWindow;
      global.CustomEvent = prevCustomEvent;
    }
  });
});
