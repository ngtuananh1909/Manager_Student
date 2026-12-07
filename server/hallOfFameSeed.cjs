'use strict';
// Built-in Hall of Fame honors that ship with the app (so they survive reinstalls / moving the app to
// another machine). A seed is matched to a student account by normalized name, is PUBLIC by default and
// can still be switched off by the student (explicit setting always wins).

const strip = (v) =>
  String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const HCMC_YOUNG_INFORMATICS = 'Ho Chi Minh City Young Informatics Contest';

const SEEDS = [
  {
    id: 'phat-ta',
    // matches full name / username "Phat Ta" (accent-, case- and order-insensitive)
    match: (entry) => {
      const tokens = new Set([...strip(entry.fullName).split(' '), ...strip(entry.username).split(' ')]);
      return tokens.has('phat') && tokens.has('ta');
    },
    motto: 'Code every day, solve every week.',
    honors: [
      { year: 2026, tier: 'bronze', title: 'Bronze Medal', event: 'ICPC Vietnam Southern Provincial Programming Contest' },
      { year: 2026, tier: 'silver', title: 'Second Prize', event: 'Southern Regional Young Informatics Contest' },
      { year: 2026, tier: 'bronze', title: 'Third Prize', event: HCMC_YOUNG_INFORMATICS },
      { year: 2026, tier: 'special', title: 'Potential Award', event: 'UMT TechGen Programming Competition' },
      { year: 2026, tier: 'bronze', title: 'Third Prize', event: 'UMT Collegiate Informatics Olympiad' },
      { year: 2026, tier: 'gold', title: 'Champion', event: 'ICPC UMT' },
      { year: 2026, tier: 'special', title: 'Finalist', event: HCMC_YOUNG_INFORMATICS },
      { year: 2025, tier: 'gold', title: 'First Prize', event: 'Ho Chi Minh City April Olympic Contest in Informatics (Grade 11)' },
      { year: 2025, tier: 'bronze', title: 'Third Prize', event: 'District-level Young Informatics Contest' },
      { year: 2025, tier: 'special', title: 'Finalist', event: HCMC_YOUNG_INFORMATICS },
      { year: 2024, tier: 'special', title: 'Finalist', event: HCMC_YOUNG_INFORMATICS },
    ],
  },
];

const TIER_WEIGHT = { gold: 4, silver: 3, bronze: 2, special: 1 };

function findSeed(entry) {
  if (!entry) return null;
  for (const seed of SEEDS) {
    try {
      if (seed.match(entry)) return seed;
    } catch {}
  }
  return null;
}

function sortHonors(list) {
  return [...list].sort(
    (a, b) => b.year - a.year || (TIER_WEIGHT[b.tier] || 0) - (TIER_WEIGHT[a.tier] || 0)
  );
}

module.exports = { SEEDS, findSeed, sortHonors, strip };
