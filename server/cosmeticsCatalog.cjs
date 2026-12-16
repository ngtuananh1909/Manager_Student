'use strict';

const COSMETIC_CATEGORIES = [
  { id: 'ac_effect', label: 'Hiệu ứng AC 3D', column: 'equipped_ac' },
  { id: 'avatar_frame', label: 'Khung Avatar 3D', column: 'equipped_frame' },
  { id: 'nameplate', label: 'Tên Codeforces', column: 'equipped_nameplate' },
  { id: 'profile_aura', label: 'Hào Quang Hồ Sơ', column: 'equipped_aura' },
  { id: 'screen_takeover', label: 'Phủ Kín Màn Hình', column: 'equipped_takeover' },
  { id: 'viewport_border', label: 'Viền Màn Hình', column: 'equipped_viewport_border' },
  { id: 'cursor_trail', label: 'Vệt Chuột & Click', column: 'equipped_cursor_trail' }
];

const CATEGORY_TO_COLUMN = {
  ac_effect: 'equipped_ac',
  avatar_frame: 'equipped_frame',
  nameplate: 'equipped_nameplate',
  profile_aura: 'equipped_aura',
  screen_takeover: 'equipped_takeover',
  viewport_border: 'equipped_viewport_border',
  cursor_trail: 'equipped_cursor_trail'
};

const RARITY_TIERS = [
  {
    id: 'newbie',
    label: 'Newbie',
    shortLabel: 'NB',
    ratingBand: '<1200',
    color: '#808080',
    accentColor: '#a1a1aa',
    rankOrder: 1,
    weight: 340,
    dropRate: 34.0,
    dupShards: 10,
    shardPrice: 50,
    pointsPrice: 80
  },
  {
    id: 'pupil',
    label: 'Pupil',
    shortLabel: 'PU',
    ratingBand: '1200+',
    color: '#22c55e',
    accentColor: '#4ade80',
    rankOrder: 2,
    weight: 260,
    dropRate: 26.0,
    dupShards: 20,
    shardPrice: 100,
    pointsPrice: 150
  },
  {
    id: 'specialist',
    label: 'Specialist',
    shortLabel: 'SP',
    ratingBand: '1400+',
    color: '#03A89E',
    accentColor: '#2dd4bf',
    rankOrder: 3,
    weight: 170,
    dropRate: 17.0,
    dupShards: 35,
    shardPrice: 180,
    pointsPrice: 260
  },
  {
    id: 'expert',
    label: 'Expert',
    shortLabel: 'EX',
    ratingBand: '1600+',
    color: '#3b82f6',
    accentColor: '#60a5fa',
    rankOrder: 4,
    weight: 110,
    dropRate: 11.0,
    dupShards: 60,
    shardPrice: 300,
    pointsPrice: 420
  },
  {
    id: 'candidate_master',
    label: 'Candidate Master',
    shortLabel: 'CM',
    ratingBand: '1900+',
    color: '#c026d3',
    accentColor: '#e879f9',
    rankOrder: 5,
    weight: 65,
    dropRate: 6.5,
    dupShards: 110,
    shardPrice: 520,
    pointsPrice: 700
  },
  {
    id: 'master',
    label: 'Master',
    shortLabel: 'MS',
    ratingBand: '2100+',
    color: '#FF8C00',
    accentColor: '#fbbf24',
    rankOrder: 6,
    weight: 35,
    dropRate: 3.5,
    dupShards: 200,
    shardPrice: 900,
    pointsPrice: 1200
  },
  {
    id: 'grandmaster',
    label: 'Grandmaster',
    shortLabel: 'GM',
    ratingBand: '2400+',
    color: '#EF4444',
    accentColor: '#f87171',
    rankOrder: 7,
    weight: 15,
    dropRate: 1.5,
    dupShards: 380,
    shardPrice: 1500,
    pointsPrice: 2000
  },
  {
    id: 'legendary_grandmaster',
    label: 'Legendary Grandmaster',
    shortLabel: 'LGM',
    ratingBand: '3000+',
    color: '#DC2626',
    accentColor: '#111827',
    rankOrder: 8,
    weight: 5,
    dropRate: 0.5,
    dupShards: 750,
    shardPrice: 2400,
    pointsPrice: null
  }
];

const RARITY_BY_ID = Object.freeze(
  RARITY_TIERS.reduce((acc, tier) => {
    acc[tier.id] = tier;
    return acc;
  }, {})
);

const TOTAL_GACHA_WEIGHT = RARITY_TIERS.reduce((sum, t) => sum + t.weight, 0);

// 20 Bespoke Multi-Color Artistic Palettes across 8 Craftsmanship Tiers
// (2/tier for Tiers 1-4, 3/tier for Tiers 5-8 -> x4 categories = 80 items total)
const PALETTES = Object.freeze({
  silver_spark: Object.freeze({ primary: '#94a3b8', secondary: '#e2e8f0', accent: '#cbd5e1', glow: '#94a3b8', style: 'silver_spark' }),
  pastel_cloud: Object.freeze({ primary: '#7dd3fc', secondary: '#fef3c7', accent: '#bae6fd', glow: '#38bdf8', style: 'pastel_cloud' }),

  emerald_leaf: Object.freeze({ primary: '#22c55e', secondary: '#86efac', accent: '#4ade80', glow: '#22c55e', style: 'emerald_leaf' }),
  sakura_mint: Object.freeze({ primary: '#34d399', secondary: '#f9a8d4', accent: '#6ee7b7', glow: '#f472b6', style: 'sakura_mint' }),

  cyan_crystal: Object.freeze({ primary: '#06b6d4', secondary: '#67e8f9', accent: '#2dd4bf', glow: '#06b6d4', style: 'cyan_crystal' }),
  lavender_mist: Object.freeze({ primary: '#a78bfa', secondary: '#e2e8f0', accent: '#c4b5fd', glow: '#8b5cf6', style: 'lavender_mist' }),

  sapphire_shield: Object.freeze({ primary: '#3b82f6', secondary: '#93c5fd', accent: '#60a5fa', glow: '#2563eb', style: 'sapphire_shield' }),
  amber_forge: Object.freeze({ primary: '#f59e0b', secondary: '#b45309', accent: '#fcd34d', glow: '#d97706', style: 'amber_forge' }),

  violet_eclipse: Object.freeze({ primary: '#c026d3', secondary: '#4c1d95', accent: '#e879f9', glow: '#a855f7', style: 'violet_eclipse' }),
  midnight_aurora: Object.freeze({ primary: '#14b8a6', secondary: '#4338ca', accent: '#5eead4', glow: '#2dd4bf', style: 'midnight_aurora' }),
  coral_sunset: Object.freeze({ primary: '#fb7185', secondary: '#f59e0b', accent: '#fda4af', glow: '#f43f5e', style: 'coral_sunset' }),

  golden_phoenix: Object.freeze({ primary: '#ff8c00', secondary: '#fbbf24', accent: '#fde047', glow: '#f59e0b', style: 'golden_phoenix' }),
  emerald_lotus: Object.freeze({ primary: '#10b981', secondary: '#fbbf24', accent: '#6ee7b7', glow: '#059669', style: 'emerald_lotus' }),
  neon_synthwave: Object.freeze({ primary: '#ec4899', secondary: '#06b6d4', accent: '#f472b6', glow: '#22d3ee', style: 'neon_synthwave' }),

  crimson_warp: Object.freeze({ primary: '#ef4444', secondary: '#991b1b', accent: '#fca5a5', glow: '#dc2626', style: 'crimson_warp' }),
  abyssal_frost: Object.freeze({ primary: '#38bdf8', secondary: '#e2e8f0', accent: '#bae6fd', glow: '#0ea5e9', style: 'abyssal_frost' }),
  solaris_gold: Object.freeze({ primary: '#eab308', secondary: '#fef9c3', accent: '#fde047', glow: '#facc15', style: 'solaris_gold' }),

  lgm_singularity: Object.freeze({ primary: '#dc2626', secondary: '#09090b', accent: '#f87171', glow: '#ef4444', style: 'lgm_singularity' }),
  celestial_prism: Object.freeze({ primary: '#a855f7', secondary: '#38bdf8', accent: '#fde047', glow: '#ec4899', style: 'celestial_prism' }),
  sakura_dragon: Object.freeze({ primary: '#f43f5e', secondary: '#f9a8d4', accent: '#fbbf24', glow: '#fb7185', style: 'sakura_dragon' }),
  event_horizon_crownfall: Object.freeze({ primary: '#06131f', secondary: '#0b2635', accent: '#f6d98b', glow: '#79e7e2', style: 'event_horizon_crownfall' }),
  eclipse_sever: Object.freeze({ primary: '#ff1e42', secondary: '#12040a', accent: '#ffd166', glow: '#ff3b5c', style: 'eclipse_sever' }),
  void_infinity: Object.freeze({ primary: '#7c3aed', secondary: '#090414', accent: '#38bdf8', glow: '#e879f9', style: 'void_infinity' }),
  jade_dragon: Object.freeze({ primary: '#10b981', secondary: '#064e3b', accent: '#fbbf24', glow: '#34d399', style: 'jade_dragon' }),
  solar_phoenix: Object.freeze({ primary: '#f97316', secondary: '#450a0a', accent: '#fde047', glow: '#fb923c', style: 'solar_phoenix' }),
  thunder_sovereign: Object.freeze({ primary: '#8b5cf6', secondary: '#1e1b4b', accent: '#22d3ee', glow: '#a78bfa', style: 'thunder_sovereign' }),
  glacial_seraph: Object.freeze({ primary: '#0ea5e9', secondary: '#0f172a', accent: '#e0f2fe', glow: '#7dd3fc', style: 'glacial_seraph' }),
  blood_moon_rose: Object.freeze({ primary: '#be123c', secondary: '#1f040c', accent: '#fbbf24', glow: '#fb7185', style: 'blood_moon_rose' })
});

const RAW_ITEMS = [
  // ── 1. AC 3D Effects (20 items across 8 tiers) ─────────────────────────────
  { id: 'ac_newbie_spark', category: 'ac_effect', rarity: 'newbie', name: 'Newbie Spark 3D', description: 'Tia sáng bạc khởi đầu khi đạt AC đầu tiên.', previewMode: 'medal3d', palette: PALETTES.silver_spark },
  { id: 'ac_newbie_pastel_cloud', category: 'ac_effect', rarity: 'newbie', name: 'Pastel Cloud Burst', description: 'Đám mây xanh trời–kem dịu mắt bung nở nhẹ nhàng khi AC.', previewMode: 'medal3d', palette: PALETTES.pastel_cloud },

  { id: 'ac_pupil_leaf', category: 'ac_effect', rarity: 'pupil', name: 'Pupil Emerald Leaf', description: 'Lá ngọc lục bảo bung nở nhẹ nhàng khi AC.', previewMode: 'medal3d', palette: PALETTES.emerald_leaf },
  { id: 'ac_pupil_sakura_mint', category: 'ac_effect', rarity: 'pupil', name: 'Sakura Mint Petals', description: 'Cánh hoa anh đào hồng phấn hòa cùng làn gió bạc hà khi giải bài.', previewMode: 'holoCard3d', palette: PALETTES.sakura_mint },

  { id: 'ac_specialist_crystal', category: 'ac_effect', rarity: 'specialist', name: 'Specialist Cyan Crystal', description: 'Tinh thể lam ngọc xoay 3D rực rỡ khi giải bài.', previewMode: 'cubeBurst3d', palette: PALETTES.cyan_crystal },
  { id: 'ac_specialist_lavender_mist', category: 'ac_effect', rarity: 'specialist', name: 'Lavender Mist Prism', description: 'Lăng kính oải hương ánh bạc xoay 3D tinh tế.', previewMode: 'cubeBurst3d', palette: PALETTES.lavender_mist },

  { id: 'ac_expert_shield', category: 'ac_effect', rarity: 'expert', name: 'Expert Cobalt Shield', description: 'Khiên ánh xanh Expert xoay 3D uy lực.', previewMode: 'holoCard3d', palette: PALETTES.sapphire_shield },
  { id: 'ac_expert_amber_forge', category: 'ac_effect', rarity: 'expert', name: 'Amber Forge Strike', description: 'Tia lửa hổ phách–đồng cổ rực cháy đậm chất lò rèn thuật toán.', previewMode: 'cyberStrike3d', palette: PALETTES.amber_forge },

  { id: 'ac_cm_eclipse', category: 'ac_effect', rarity: 'candidate_master', name: 'Candidate Master Eclipse', description: 'Nhật thực tím huyền ảo kèm vòng sáng 3D.', previewMode: 'warpPortal3d', palette: PALETTES.violet_eclipse },
  { id: 'ac_cm_midnight_aurora', category: 'ac_effect', rarity: 'candidate_master', name: 'Midnight Aurora Wave', description: 'Cực quang ngọc lam–chàm đêm cuốn vòng 3D ngoạn mục.', previewMode: 'warpPortal3d', palette: PALETTES.midnight_aurora },
  { id: 'ac_cm_coral_sunset', category: 'ac_effect', rarity: 'candidate_master', name: 'Coral Sunset Flare', description: 'Ánh hoàng hôn san hô–vàng hồng bung tỏa rực rỡ.', previewMode: 'supernova3d', palette: PALETTES.coral_sunset },

  { id: 'ac_master_phoenix', category: 'ac_effect', rarity: 'master', name: 'Master Solar Phoenix', description: 'Hào quang cam vàng rực cháy khi AC.', previewMode: 'supernova3d', palette: PALETTES.golden_phoenix },
  { id: 'ac_master_emerald_lotus', category: 'ac_effect', rarity: 'master', name: 'Emerald Lotus Bloom', description: 'Đóa sen ngọc bích viền vàng kim nở rộ cùng sóng xung kích 3D.', previewMode: 'supernova3d', palette: PALETTES.emerald_lotus },
  { id: 'ac_master_neon_synthwave', category: 'ac_effect', rarity: 'master', name: 'Neon Synthwave Overdrive', description: 'Lưới laser hồng neon–cyan 80s kèm sấm chớp Cyber.', previewMode: 'cyberStrike3d', palette: PALETTES.neon_synthwave },

  { id: 'ac_gm_crimson_warp', category: 'ac_effect', rarity: 'grandmaster', name: 'Grandmaster Crimson Warp', description: 'Cổng không gian đỏ thẫm 3D đẳng cấp GM.', previewMode: 'warpPortal3d', palette: PALETTES.crimson_warp },
  { id: 'ac_gm_abyssal_frost', category: 'ac_effect', rarity: 'grandmaster', name: 'Abyssal Frost Nova', description: 'Bão băng bạch kim–xanh băng tinh khiết nổ tung toàn màn hình.', previewMode: 'cyberStrike3d', palette: PALETTES.abyssal_frost },
  { id: 'ac_gm_solaris_gold', category: 'ac_effect', rarity: 'grandmaster', name: 'Solaris Imperial Gold', description: 'Vương quang hoàng kim–ngà voi rực chói như mặt trời.', previewMode: 'supernova3d', palette: PALETTES.solaris_gold },

  { id: 'ac_lgm_singularity', category: 'ac_effect', rarity: 'legendary_grandmaster', name: 'LGM Singularity 3D', description: 'Hố đen Đen–Đỏ huyền thoại độc quyền bậc LGM.', previewMode: 'supernova3d', palette: PALETTES.lgm_singularity },
  { id: 'ac_lgm_celestial_prism', category: 'ac_effect', rarity: 'legendary_grandmaster', name: 'LGM Celestial Prism Nova', description: 'Siêu tân tinh cầu vồng kim cương 3D đa sắc đỉnh cao bậc LGM.', previewMode: 'supernova3d', palette: PALETTES.celestial_prism },
  { id: 'ac_lgm_sakura_dragon', category: 'ac_effect', rarity: 'legendary_grandmaster', name: 'LGM Sakura Cyber Dragon', description: 'Lôi long anh đào vàng hồng–đỏ thẫm giáng sấm 3D huyền thoại.', previewMode: 'cyberStrike3d', palette: PALETTES.sakura_dragon },
  { id: 'ac_lgm_event_horizon_crownfall', category: 'ac_effect', rarity: 'legendary_grandmaster', name: 'Chronostasis: Zero Hour', description: 'Một thành phố bị khóa giữa một nhịp đồng hồ; thời gian tua ngược rồi xé mở thành dấu AC huyền thoại.', previewMode: 'warpPortal3d', palette: PALETTES.event_horizon_crownfall },
  { id: 'ac_anime_eclipse_sever', category: 'ac_effect', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Nhật Thực Trảm Không — Eclipse Sever', description: 'Nhật thực đỏ-hoàng kim ngưng đọng mưa rơi, bị nhát trảm kinh tuyến xẻ đôi thực tại rồi mở ra biển gương sao hiện chữ AC.', previewMode: 'supernova3d', palette: PALETTES.eclipse_sever },
  { id: 'ac_anime_gojo_purple', category: 'ac_effect', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Hollow Purple: Unlimited', description: 'Bầu trời xoay tròn hội tụ Thương & Hách bùng nổ trắng xóa rồi mở ra biểu tượng AC.', previewMode: 'supernova3d', palette: PALETTES.celestial_prism },
  { id: 'ac_anime_frieren_zoltraak', category: 'ac_effect', rarity: 'specialist', name: 'Zoltraak: Starlight Finale', description: 'Ma pháp trận lục giác đa tầng bùng tia Zoltraak trắng xóa rồi mở ra đêm sao AC.', previewMode: 'cubeBurst3d', palette: PALETTES.cyan_crystal },
  { id: 'ac_anime_bluelock_egoist', category: 'ac_effect', rarity: 'expert', name: 'Egoist Overdrive', description: 'Sân vận động ánh sáng xanh hội tụ xung kích trắng xóa khai mở trạng thái AC.', previewMode: 'cyberStrike3d', palette: PALETTES.sapphire_shield },
  { id: 'ac_anime_edgerunners_sandevistan', category: 'ac_effect', rarity: 'expert', name: 'Sandevistan: Afterimage', description: 'Phố đêm neon bứt tốc phân ảnh đa sắc chớp sáng mở khóa màn hình AC.', previewMode: 'cyberStrike3d', palette: PALETTES.neon_synthwave },
  { id: 'ac_anime_sololeveling_arise', category: 'ac_effect', rarity: 'candidate_master', name: 'Shadow Monarch: ARISE', description: 'Thánh đường obsidian bùng ngọn lửa tím-lam xóa trắng không gian hiện chữ AC.', previewMode: 'warpPortal3d', palette: PALETTES.violet_eclipse },
  { id: 'ac_anime_demonslayer_hinokami', category: 'ac_effect', rarity: 'master', name: 'Hinokami Kagura: Sun Halo', description: 'Đêm trăng cổng đền quấn rồng nước-lửa nét cọ mực ufotable chém sáng bừng chữ AC.', previewMode: 'supernova3d', palette: PALETTES.golden_phoenix },
  { id: 'ac_anime_sukuna_shrine', category: 'ac_effect', rarity: 'grandmaster', name: 'Malevolent Shrine: Dismantle', description: 'Đền thờ trăng đỏ với loạt nhát trảm Hắc Thiểm bùng lóa rồi lắng đọng hiện AC.', previewMode: 'cyberStrike3d', palette: PALETTES.crimson_warp },
  { id: 'ac_anime_naruto_rasenshuriken', category: 'ac_effect', rarity: 'specialist', name: 'Rasenshuriken: Azure Gale', description: 'Thung lũng Tận Cùng dưới trăng khuyết, hai luồng phong độn lam ngọc hội tụ trắng xóa mở ra chữ AC.', previewMode: 'supernova3d', palette: PALETTES.cyan_crystal },
  { id: 'ac_anime_aot_paths', category: 'ac_effect', rarity: 'candidate_master', name: 'Coordinate: Astral Paths', description: 'Sa mạc tinh vân với cột sáng Con Đường hoàng kim xoắn tụ trắng xóa rồi mở ra biểu tượng AC.', previewMode: 'supernova3d', palette: PALETTES.solaris_gold },
  { id: 'ac_anime_onepiece_gear5', category: 'ac_effect', rarity: 'master', name: 'Sun God: Dawn Drums', description: 'Biển đêm mây trắng ánh trăng bình minh bùng tỏa nhịp trống tự do rồi lắng đọng hiện chữ AC.', previewMode: 'supernova3d', palette: PALETTES.coral_sunset },
  { id: 'ac_anime_bleach_tensa', category: 'ac_effect', rarity: 'grandmaster', name: 'Getsuga: Lunar Eclipse', description: 'Nhật thực đỏ bạc trên mặt gương đêm cùng nhát trảm Nguyệt Nha gọn sắc mở ra biểu tượng AC.', previewMode: 'cyberStrike3d', palette: PALETTES.crimson_warp },
  { id: 'ac_anime_eva_horizon', category: 'ac_effect', rarity: 'legendary_grandmaster', name: 'Third Impact: Crimson Horizon', description: 'Biển gương đỏ thẫm chân trời vô tận cùng hai vệt sáng hoàng kim hòa tụ trắng xóa hiện AC.', previewMode: 'supernova3d', palette: PALETTES.lgm_singularity },

  // ── 2. Avatar Frames 3D (20 items across 8 tiers) ──────────────────────────
  { id: 'frame_newbie', category: 'avatar_frame', rarity: 'newbie', name: 'Khung Newbie Slate', description: 'Viền bạc tối giản cho lập trình viên mới.', palette: PALETTES.silver_spark },
  { id: 'frame_newbie_pastel_cloud', category: 'avatar_frame', rarity: 'newbie', name: 'Khung Pastel Cloud', description: 'Viền mây trời xanh–kem nhẹ nhàng phong cách Cozy.', palette: PALETTES.pastel_cloud },

  { id: 'frame_pupil', category: 'avatar_frame', rarity: 'pupil', name: 'Khung Pupil Emerald', description: 'Viền lục bảo sáng khỏe khoắn.', palette: PALETTES.emerald_leaf },
  { id: 'frame_pupil_sakura_mint', category: 'avatar_frame', rarity: 'pupil', name: 'Khung Sakura Mint', description: 'Viền bạc hà điểm xuyết sắc hồng hoa anh đào tươi sáng.', palette: PALETTES.sakura_mint },

  { id: 'frame_specialist', category: 'avatar_frame', rarity: 'specialist', name: 'Khung Specialist Cyan', description: 'Khung ngọc lam có tia sáng chuyển động.', palette: PALETTES.cyan_crystal },
  { id: 'frame_specialist_lavender_mist', category: 'avatar_frame', rarity: 'specialist', name: 'Khung Lavender Mist', description: 'Khung tím oải hương ánh bạc thanh lịch.', palette: PALETTES.lavender_mist },

  { id: 'frame_expert', category: 'avatar_frame', rarity: 'expert', name: 'Khung Expert Royal Blue', description: 'Vòng ánh sáng xanh dương cao cấp.', palette: PALETTES.sapphire_shield },
  { id: 'frame_expert_amber_forge', category: 'avatar_frame', rarity: 'expert', name: 'Khung Amber Forge', description: 'Viền hổ phách–đồng cổ rực lửa chiến binh.', palette: PALETTES.amber_forge },

  { id: 'frame_cm', category: 'avatar_frame', rarity: 'candidate_master', name: 'Khung Candidate Master Violet', description: 'Khung tím neon xoay 3D nổi bật trên BXH.', palette: PALETTES.violet_eclipse },
  { id: 'frame_cm_midnight_aurora', category: 'avatar_frame', rarity: 'candidate_master', name: 'Khung Midnight Aurora', description: 'Vòng cực quang ngọc lam–chàm xoay 3D huyền ảo.', palette: PALETTES.midnight_aurora },
  { id: 'frame_cm_coral_sunset', category: 'avatar_frame', rarity: 'candidate_master', name: 'Khung Coral Sunset', description: 'Vòng hoàng hôn san hô–vàng hồng ấm áp sang trọng.', palette: PALETTES.coral_sunset },

  { id: 'frame_master', category: 'avatar_frame', rarity: 'master', name: 'Khung Master Solar Gold', description: 'Vòng vàng cam kim loại ánh dương.', palette: PALETTES.golden_phoenix },
  { id: 'frame_master_emerald_lotus', category: 'avatar_frame', rarity: 'master', name: 'Khung Emerald Lotus', description: 'Vòng ngọc bích khảm vàng kim xoay 3D tinh xảo.', palette: PALETTES.emerald_lotus },
  { id: 'frame_master_neon_synthwave', category: 'avatar_frame', rarity: 'master', name: 'Khung Neon Synthwave', description: 'Vòng đôi hồng neon–cyan phát sáng đậm chất Esports.', palette: PALETTES.neon_synthwave },

  { id: 'frame_gm', category: 'avatar_frame', rarity: 'grandmaster', name: 'Khung Grandmaster Crimson', description: 'Hào quang đỏ rực của bậc Đại Kiện Tướng.', palette: PALETTES.crimson_warp },
  { id: 'frame_gm_abyssal_frost', category: 'avatar_frame', rarity: 'grandmaster', name: 'Khung Abyssal Frost', description: 'Vòng quỹ đạo băng tinh–bạch kim sắc lạnh bậc GM.', palette: PALETTES.abyssal_frost },
  { id: 'frame_gm_solaris_gold', category: 'avatar_frame', rarity: 'grandmaster', name: 'Khung Solaris Imperial Gold', description: 'Vòng hoàng kim–ngà voi tỏa nắng uy nghi bậc GM.', palette: PALETTES.solaris_gold },

  { id: 'frame_lgm', category: 'avatar_frame', rarity: 'legendary_grandmaster', name: 'Khung LGM Black–Red Crown', description: 'Vương miện Đen–Đỏ xoay 3D biểu tượng Legendary Grandmaster.', palette: PALETTES.lgm_singularity },
  { id: 'frame_lgm_celestial_prism', category: 'avatar_frame', rarity: 'legendary_grandmaster', name: 'Khung LGM Celestial Prism', description: 'Vương miện đa sắc cầu vồng kim cương xoay 3D tuyệt đỉnh.', palette: PALETTES.celestial_prism },
  { id: 'frame_lgm_sakura_dragon', category: 'avatar_frame', rarity: 'legendary_grandmaster', name: 'Khung LGM Sakura Dragon', description: 'Vương miện anh đào vàng hồng–lôi long đỏ thẫm độc quyền LGM.', palette: PALETTES.sakura_dragon },
  { id: 'frame_eclipse_sever', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Nhật Thực Trảm Không', description: 'Vòng nhật thực đỏ thẫm–hoàng kim xoay đối chiều bị đường kinh tuyến ánh sáng xẻ đôi quanh khung đại diện.', palette: PALETTES.eclipse_sever },
  { id: 'frame_void_infinity', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Hư Không Vô Cực', description: 'Vòng hư không tử sắc–lam điện xoay 3D kèm biểu tượng Vô Cực lơ lửng đầy uy quyền.', palette: PALETTES.void_infinity },
  { id: 'frame_jade_dragon', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Bạch Long Ngọc Bích', description: 'Vân mây ngọc bích khảm hoàng kim chạm khắc tinh xảo cùng minh châu tỏa sáng.', palette: PALETTES.jade_dragon },
  { id: 'frame_solar_phoenix', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Phượng Hoàng Thánh Hỏa', description: 'Đôi cánh phượng hoàng lửa vàng rực rỡ ôm trọn khung đại diện kèm vương miện thái dương.', palette: PALETTES.solar_phoenix },
  { id: 'frame_thunder_sovereign', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Lôi Thần Tinh Vực', description: 'Vòng sấm sét tử điện–lam quang sắc lạnh kèm lôi ấn xoay 3D quanh khung.', palette: PALETTES.thunder_sovereign },
  { id: 'frame_glacial_seraph', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Thiên Nga Băng Tuyết', description: 'Đôi cánh pha lê băng tuyết 6 tầng ánh cực quang kèm vương miện kim cương tuyết.', palette: PALETTES.glacial_seraph },
  { id: 'frame_blood_moon_rose', category: 'avatar_frame', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Khung Hoa Hồng Huyết Nguyệt', description: 'Họa tiết hoa hồng đỏ nhung quấn gai vàng cổ điển đầy khí chất hoàng tộc.', palette: PALETTES.blood_moon_rose },

  // ── 3. Codeforces Nameplates (20 items across 8 tiers) ─────────────────────
  { id: 'name_newbie', category: 'nameplate', rarity: 'newbie', name: 'Tên Newbie Xám', description: 'Hiển thị tên phong cách Codeforces Newbie.', palette: PALETTES.silver_spark },
  { id: 'name_newbie_pastel_cloud', category: 'nameplate', rarity: 'newbie', name: 'Tên Pastel Cloud', description: 'Tên chuyển sắc xanh trời dịu nhẹ phong cách Cozy.', palette: PALETTES.pastel_cloud },

  { id: 'name_pupil', category: 'nameplate', rarity: 'pupil', name: 'Tên Pupil Xanh Lá', description: 'Hiển thị tên màu xanh lục Pupil chuẩn Codeforces.', palette: PALETTES.emerald_leaf },
  { id: 'name_pupil_sakura_mint', category: 'nameplate', rarity: 'pupil', name: 'Tên Sakura Mint', description: 'Tên chuyển sắc bạc hà–anh đào tươi tắn nổi bật.', palette: PALETTES.sakura_mint },

  { id: 'name_specialist', category: 'nameplate', rarity: 'specialist', name: 'Tên Specialist Ngọc Lam', description: 'Hiển thị tên màu Cyan Specialist sắc nét.', palette: PALETTES.cyan_crystal },
  { id: 'name_specialist_lavender_mist', category: 'nameplate', rarity: 'specialist', name: 'Tên Lavender Mist', description: 'Tên sắc tím oải hương ánh bạc dịu mắt.', palette: PALETTES.lavender_mist },

  { id: 'name_expert', category: 'nameplate', rarity: 'expert', name: 'Tên Expert Xanh Dương', description: 'Hiển thị tên màu xanh dương Expert nổi bật.', palette: PALETTES.sapphire_shield },
  { id: 'name_expert_amber_forge', category: 'nameplate', rarity: 'expert', name: 'Tên Amber Forge', description: 'Tên ánh hổ phách–đồng cổ mạnh mẽ chuẩn cao thủ.', palette: PALETTES.amber_forge },

  { id: 'name_cm', category: 'nameplate', rarity: 'candidate_master', name: 'Tên Candidate Master Tím', description: 'Tên màu tím quý tộc Candidate Master.', palette: PALETTES.violet_eclipse },
  { id: 'name_cm_midnight_aurora', category: 'nameplate', rarity: 'candidate_master', name: 'Tên Midnight Aurora', description: 'Tên cực quang ngọc lam–chàm ánh kim sắc nét.', palette: PALETTES.midnight_aurora },
  { id: 'name_cm_coral_sunset', category: 'nameplate', rarity: 'candidate_master', name: 'Tên Coral Sunset', description: 'Tên hoàng hôn san hô–vàng hồng lấp lánh.', palette: PALETTES.coral_sunset },

  { id: 'name_master', category: 'nameplate', rarity: 'master', name: 'Tên Master Cam Vàng', description: 'Tên cam rực rỡ ánh kim Master.', palette: PALETTES.golden_phoenix },
  { id: 'name_master_emerald_lotus', category: 'nameplate', rarity: 'master', name: 'Tên Emerald Lotus', description: 'Tên ngọc bích dát vàng ánh kim sang trọng.', palette: PALETTES.emerald_lotus },
  { id: 'name_master_neon_synthwave', category: 'nameplate', rarity: 'master', name: 'Tên Neon Synthwave', description: 'Tên hồng neon–cyan phát sáng chuẩn Cyber Esports.', palette: PALETTES.neon_synthwave },

  { id: 'name_gm', category: 'nameplate', rarity: 'grandmaster', name: 'Tên Grandmaster Đỏ Rực', description: 'Tên đỏ rực đầy uy lực của Grandmaster.', palette: PALETTES.crimson_warp },
  { id: 'name_gm_abyssal_frost', category: 'nameplate', rarity: 'grandmaster', name: 'Tên Abyssal Frost', description: 'Tên ánh băng xanh–bạch kim tỏa khí chất lạnh lùng bậc GM.', palette: PALETTES.abyssal_frost },
  { id: 'name_gm_solaris_gold', category: 'nameplate', rarity: 'grandmaster', name: 'Tên Solaris Imperial Gold', description: 'Tên hoàng kim rực chói lướt ánh kim bậc GM.', palette: PALETTES.solaris_gold },

  { id: 'name_lgm', category: 'nameplate', rarity: 'legendary_grandmaster', name: 'Tên LGM Đen–Đỏ Huyền Thoại', description: 'Chữ cái đầu ĐEN + phần còn lại ĐỎ — đặc trưng Legendary Grandmaster!', palette: PALETTES.lgm_singularity },
  { id: 'name_lgm_celestial_prism', category: 'nameplate', rarity: 'legendary_grandmaster', name: 'Tên LGM Celestial Prism', description: 'Tên cầu vồng kim cương đa sắc chuyển động rực rỡ bậc LGM.', palette: PALETTES.celestial_prism },
  { id: 'name_lgm_sakura_dragon', category: 'nameplate', rarity: 'legendary_grandmaster', name: 'Tên LGM Sakura Dragon', description: 'Tên vàng hồng–anh đào ánh lôi long huyền thoại bậc LGM.', palette: PALETTES.sakura_dragon },
  { id: 'name_eclipse_sever', category: 'nameplate', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Biển Tên Trảm Không', description: 'Biển tên hắc diện–đỏ thẫm lướt tia sáng kinh tuyến hoàng kim sắc lạnh bậc LGM.', palette: PALETTES.eclipse_sever },

  // ── 4. Profile Auras (20 items across 8 tiers) ─────────────────────────────
  { id: 'aura_newbie', category: 'profile_aura', rarity: 'newbie', name: 'Hào Quang Newbie Mist', description: 'Vầng sáng sương bạc nhẹ nhàng quanh hồ sơ.', palette: PALETTES.silver_spark },
  { id: 'aura_newbie_pastel_cloud', category: 'profile_aura', rarity: 'newbie', name: 'Hào Quang Pastel Cloud', description: 'Làn mây xanh trời–kem êm dịu quanh thẻ hồ sơ.', palette: PALETTES.pastel_cloud },

  { id: 'aura_pupil', category: 'profile_aura', rarity: 'pupil', name: 'Hào Quang Pupil Meadow', description: 'Sắc xanh mát dịu lan tỏa quanh thẻ học bạ.', palette: PALETTES.emerald_leaf },
  { id: 'aura_pupil_sakura_mint', category: 'profile_aura', rarity: 'pupil', name: 'Hào Quang Sakura Mint', description: 'Ánh bạc hà điểm cánh hoa anh đào mềm mại.', palette: PALETTES.sakura_mint },

  { id: 'aura_specialist', category: 'profile_aura', rarity: 'specialist', name: 'Hào Quang Specialist Prism', description: 'Tia lăng kính ngọc lam xoay nhẹ.', palette: PALETTES.cyan_crystal },
  { id: 'aura_specialist_lavender_mist', category: 'profile_aura', rarity: 'specialist', name: 'Hào Quang Lavender Mist', description: 'Làn sương oải hương ánh bạc bao quanh hồ sơ.', palette: PALETTES.lavender_mist },

  { id: 'aura_expert', category: 'profile_aura', rarity: 'expert', name: 'Hào Quang Expert Pulse', description: 'Nhịp sóng năng lượng xanh dương Expert.', palette: PALETTES.sapphire_shield },
  { id: 'aura_expert_amber_forge', category: 'profile_aura', rarity: 'expert', name: 'Hào Quang Amber Forge', description: 'Nhiệt quang hổ phách–đồng cổ tỏa ấm thẻ cá nhân.', palette: PALETTES.amber_forge },

  { id: 'aura_cm', category: 'profile_aura', rarity: 'candidate_master', name: 'Hào Quang CM Nebula', description: 'Tinh vân tím lấp lánh đẳng cấp CM.', palette: PALETTES.violet_eclipse },
  { id: 'aura_cm_midnight_aurora', category: 'profile_aura', rarity: 'candidate_master', name: 'Hào Quang Midnight Aurora', description: 'Dải cực quang ngọc lam–chàm lướt nhẹ trên hồ sơ.', palette: PALETTES.midnight_aurora },
  { id: 'aura_cm_coral_sunset', category: 'profile_aura', rarity: 'candidate_master', name: 'Hào Quang Coral Sunset', description: 'Vầng sáng hoàng hôn san hô–vàng hồng quyến rũ.', palette: PALETTES.coral_sunset },

  { id: 'aura_master', category: 'profile_aura', rarity: 'master', name: 'Hào Quang Master Corona', description: 'Vầng nhật hoa vàng cam rực sáng.', palette: PALETTES.golden_phoenix },
  { id: 'aura_master_emerald_lotus', category: 'profile_aura', rarity: 'master', name: 'Hào Quang Emerald Lotus', description: 'Làn sáng sen ngọc bích ánh vàng quý phái.', palette: PALETTES.emerald_lotus },
  { id: 'aura_master_neon_synthwave', category: 'profile_aura', rarity: 'master', name: 'Hào Quang Neon Synthwave', description: 'Hào quang hồng neon–cyan phát sáng phong cách tương lai.', palette: PALETTES.neon_synthwave },

  { id: 'aura_gm', category: 'profile_aura', rarity: 'grandmaster', name: 'Hào Quang GM Inferno', description: 'Khí chất đỏ rực của cao thủ Grandmaster.', palette: PALETTES.crimson_warp },
  { id: 'aura_gm_abyssal_frost', category: 'profile_aura', rarity: 'grandmaster', name: 'Hào Quang Abyssal Frost', description: 'Khí băng bạch kim–xanh băng tỏa sáng uy nghiêm bậc GM.', palette: PALETTES.abyssal_frost },
  { id: 'aura_gm_solaris_gold', category: 'profile_aura', rarity: 'grandmaster', name: 'Hào Quang Solaris Gold', description: 'Ánh hào quang hoàng kim–ngà voi rực rỡ bậc GM.', palette: PALETTES.solaris_gold },

  { id: 'aura_lgm', category: 'profile_aura', rarity: 'legendary_grandmaster', name: 'Hào Quang LGM Event Horizon', description: 'Vòng chân trời sự kiện Đen–Đỏ độc tôn LGM.', palette: PALETTES.lgm_singularity },
  { id: 'aura_lgm_celestial_prism', category: 'profile_aura', rarity: 'legendary_grandmaster', name: 'Hào Quang LGM Celestial Prism', description: 'Vầng hào quang cầu vồng kim cương đa chiều độc tôn bậc LGM.', palette: PALETTES.celestial_prism },
  { id: 'aura_lgm_sakura_dragon', category: 'profile_aura', rarity: 'legendary_grandmaster', name: 'Hào Quang LGM Sakura Dragon', description: 'Lôi quang anh đào vàng hồng–đỏ thẫm uy quyền bậc LGM.', palette: PALETTES.sakura_dragon },
  { id: 'aura_eclipse_sever', category: 'profile_aura', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Hào Quang Nhật Thực', description: 'Vầng nhật hoa đỏ–hoàng kim tỏa sáng kèm tàn lửa nhật thực lơ lửng quanh thẻ hồ sơ.', palette: PALETTES.eclipse_sever },

  // ── 5. Fullscreen Takeover VFX (9 items: 3 free starters + 6 Gacha/Shop) ───
  { id: 'tk_kawaii_rain', category: 'screen_takeover', rarity: 'newbie', isDefaultFree: true, name: 'Kawaii Sticker Rain', description: 'Mưa sticker mèo, sao cười và tim dễ thương rơi nảy phủ kín màn hình khi đạt AC.', previewMode: 'takeover2d', palette: PALETTES.pastel_cloud },
  { id: 'tk_sakura_rainbow', category: 'screen_takeover', rarity: 'pupil', isDefaultFree: true, name: 'Sakura & Rainbow Cloud', description: 'Cánh hoa anh đào xoáy nhẹ cùng cầu vồng pastel và mây kawaii bồng bềnh.', previewMode: 'takeover2d', palette: PALETTES.sakura_mint },
  { id: 'tk_meteor_nebula', category: 'screen_takeover', rarity: 'specialist', isDefaultFree: true, name: 'Meteor Shower & Nebula', description: 'Mưa sao băng đa sắc lướt qua nền tinh vân vũ trụ rực rỡ.', previewMode: 'takeover2d', palette: PALETTES.cyan_crystal },
  { id: 'tk_pixel_parade', category: 'screen_takeover', rarity: 'specialist', name: 'Pixel Parade', description: 'Đoàn nhân vật pixel diễu hành cuối màn hình tung pháo tim và confetti.', previewMode: 'takeover2d', palette: PALETTES.lavender_mist },
  { id: 'tk_constellation_laser', category: 'screen_takeover', rarity: 'expert', name: 'Constellation Laser', description: 'Chùm tia laser kết nối chòm sao bầu trời tạo chữ ACCEPTED rực sáng.', previewMode: 'takeover2d', palette: PALETTES.sapphire_shield },
  { id: 'tk_golden_code_rain', category: 'screen_takeover', rarity: 'candidate_master', name: 'Golden Code Rain', description: 'Mưa ký tự mã nguồn hoàng kim AC · 100% · O(1) phủ kín không gian.', previewMode: 'takeover2d', palette: PALETTES.coral_sunset },
  { id: 'tk_prism_shatter', category: 'screen_takeover', rarity: 'master', name: 'Prism Shatter', description: 'Sóng xung kích lăng kính pha lê ngũ sắc vỡ tung lấp lánh toàn màn hình.', previewMode: 'takeover2d', palette: PALETTES.neon_synthwave },
  { id: 'tk_arcane_lightning', category: 'screen_takeover', rarity: 'grandmaster', name: 'Arcane Lightning', description: 'Tia sét ma thuật chạy dọc 4 viền hội tụ thành huy hiệu phát sáng.', previewMode: 'takeover2d', palette: PALETTES.crimson_warp },
  { id: 'tk_black_hole', category: 'screen_takeover', rarity: 'legendary_grandmaster', name: 'Black Hole Singularity', description: 'Hố đen xoáy hút sao băng rồi bùng nổ siêu tân tinh huyền thoại bậc LGM.', previewMode: 'takeover2d', palette: PALETTES.lgm_singularity },
  { id: 'tk_eclipse_sever', category: 'screen_takeover', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Nhật Thực Trảm Không (Takeover)', description: 'Nhát trảm kinh tuyến đỏ–hoàng kim xẻ đôi vòng nhật thực đối chiều cùng mảnh gương không gian toàn màn hình.', previewMode: 'takeover2d', palette: PALETTES.eclipse_sever },

  // ── 6. Viewport Borders (6 items: 2 free starters + 4 Gacha/Shop) ──────────
  { id: 'vb_cute_corners', category: 'viewport_border', rarity: 'newbie', isDefaultFree: true, name: 'Cute Corner Stickers', description: '4 góc sticker dễ thương nhảy cổ vũ mỗi khi chạy thử và nộp bài.', palette: PALETTES.pastel_cloud },
  { id: 'vb_sakura_petals', category: 'viewport_border', rarity: 'pupil', isDefaultFree: true, name: 'Sakura Petals Edge', description: 'Viền hồng pastel mềm mại điểm cánh hoa anh đào ở 4 góc màn hình.', palette: PALETTES.sakura_mint },
  { id: 'vb_frost_ice', category: 'viewport_border', rarity: 'specialist', name: 'Frost Ice Frame', description: 'Khung băng tinh pha lê ánh lam lấp lánh dọc 4 cạnh.', palette: PALETTES.cyan_crystal },
  { id: 'vb_streak_aura', category: 'viewport_border', rarity: 'expert', name: 'Streak Combo Aura', description: 'Hào quang viền tự đổi sắc theo chuỗi AC liên tiếp x3 · x5 · x10+.', palette: PALETTES.amber_forge },
  { id: 'vb_cyber_circuit', category: 'viewport_border', rarity: 'master', name: 'Cyber Neon Circuit', description: 'Mạch điện tử neon sắc nét nhịp xung quanh 4 cạnh phòng code.', palette: PALETTES.neon_synthwave },
  { id: 'vb_galaxy_nebula', category: 'viewport_border', rarity: 'grandmaster', name: 'Galaxy Nebula Edge', description: 'Dải cực quang tinh vân vũ trụ lướt nhẹ quanh khung màn hình.', palette: PALETTES.abyssal_frost },
  { id: 'vb_eclipse_sever', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Nhật Thực Trảm Không', description: 'Viền plasma nhật hoa đỏ–hoàng kim quanh 4 cạnh màn hình kèm 4 ấn kiếm tinh tú ở góc.', palette: PALETTES.eclipse_sever },
  { id: 'vb_void_infinity', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Hư Không Vô Cực', description: 'Khung viền tử sắc–lam điện năng lượng hư không kèm 4 ấn Vô Cực điêu khắc ở 4 góc.', palette: PALETTES.void_infinity },
  { id: 'vb_jade_dragon', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Bạch Long Ngọc Bích', description: 'Đường long mạch ngọc bích–hoàng kim chạy dọc 4 cạnh cùng họa tiết vân mây cổ điển.', palette: PALETTES.jade_dragon },
  { id: 'vb_solar_phoenix', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Phượng Hoàng Thánh Hỏa', description: 'Lông vũ phượng hoàng rực lửa vàng kim ôm 4 góc màn hình cùng dải ánh dương ấm áp.', palette: PALETTES.solar_phoenix },
  { id: 'vb_thunder_sovereign', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Lôi Thần Tinh Vực', description: 'Tia lôi điện tím–lam sắc bén bao quanh khung code kèm 4 lôi ấn phát sáng ở góc.', palette: PALETTES.thunder_sovereign },
  { id: 'vb_glacial_seraph', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Thiên Nga Băng Tuyết', description: 'Cánh pha lê băng tinh ánh kim cương cực quang chạm khắc tinh tế quanh 4 góc màn hình.', palette: PALETTES.glacial_seraph },
  { id: 'vb_blood_moon_rose', category: 'viewport_border', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Viền Hoa Hồng Huyết Nguyệt', description: 'Viền huyết nguyệt đỏ nhung dát vàng cổ điển điểm 4 đóa hồng gai sang trọng ở 4 góc.', palette: PALETTES.blood_moon_rose },

  // ── 7. Cursor Trails & Click Bursts (6 items: 2 free starters + 4 Gacha/Shop)
  { id: 'ct_stardust', category: 'cursor_trail', rarity: 'newbie', isDefaultFree: true, name: 'Stardust Trail', description: 'Vệt bụi sao lấp lánh nhẹ nhàng bám theo con trỏ chuột.', palette: PALETTES.silver_spark },
  { id: 'ct_cat_paws', category: 'cursor_trail', rarity: 'pupil', isDefaultFree: true, name: 'Cat Paw Prints', description: 'Dấu chân mèo pastel dễ thương thoáng hiện theo từng cú rê chuột.', palette: PALETTES.sakura_mint },
  { id: 'ct_pastel_rainbow', category: 'cursor_trail', rarity: 'specialist', name: 'Pastel Rainbow Ribbon', description: 'Dải lụa cầu vồng pastel mượt mà lướt theo con trỏ.', palette: PALETTES.lavender_mist },
  { id: 'ct_sakura_blossom', category: 'cursor_trail', rarity: 'expert', name: 'Sakura Blossom Trail', description: 'Cánh hoa anh đào hồng nhẹ bay theo chuyển động chuột.', palette: PALETTES.sapphire_shield },
  { id: 'ct_cyber_plasma', category: 'cursor_trail', rarity: 'master', name: 'Plasma Arc Trail', description: 'Tia plasma hồng–cyan rực sáng chuẩn Cyber Esports.', palette: PALETTES.neon_synthwave },
  { id: 'ct_celestial_comet', category: 'cursor_trail', rarity: 'grandmaster', name: 'Celestial Comet', description: 'Đuôi sao chổi hoàng kim tỏa bụi tinh tú đẳng cấp GM.', palette: PALETTES.solaris_gold },
  { id: 'ct_eclipse_sever', category: 'cursor_trail', rarity: 'legendary_grandmaster', isDefaultFree: true, name: 'Kiếm Khí Nhật Thực', description: 'Dải kiếm khí đỏ–hoàng kim sắc lẹm kéo theo tia trăng khuyết và tàn mực theo từng nhịp chuột.', palette: PALETTES.eclipse_sever }
];

const COSMETIC_ITEMS = RAW_ITEMS.map(item => {
  const tier = RARITY_BY_ID[item.rarity];
  const isFree = Boolean(item.isDefaultFree);
  return Object.freeze({
    ...item,
    isDefaultFree: isFree,
    rarityLabel: tier.label,
    ratingBand: tier.ratingBand,
    color: tier.color,
    rankOrder: tier.rankOrder,
    dupShards: tier.dupShards,
    shardPrice: isFree ? 0 : tier.shardPrice,
    pointsPrice: isFree ? 0 : tier.pointsPrice
  });
});

const DEFAULT_FREE_ITEM_IDS = Object.freeze(
  COSMETIC_ITEMS.filter(it => it.isDefaultFree).map(it => it.id)
);

const DEFAULT_FREE_ITEM_SET = new Set(DEFAULT_FREE_ITEM_IDS);

function isDefaultFreeItem(itemId) {
  if (!itemId) return false;
  return DEFAULT_FREE_ITEM_SET.has(String(itemId));
}

const ITEM_BY_ID = Object.freeze(
  COSMETIC_ITEMS.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {})
);

// Gacha drop pool strictly excludes isDefaultFree starter items so students never waste pulls on freebies
const ITEMS_BY_RARITY = Object.freeze(
  RARITY_TIERS.reduce((acc, tier) => {
    acc[tier.id] = COSMETIC_ITEMS.filter(it => it.rarity === tier.id && !it.isDefaultFree);
    return acc;
  }, {})
);

const AVATAR_PRESETS = Object.freeze([
  { id: 'preset:coder_cat', name: 'Mèo Lập Trình', tag: 'Cute' },
  { id: 'preset:coder_fox', name: 'Cáo Thuật Toán', tag: 'Cute' },
  { id: 'preset:coder_owl', name: 'Cú Đêm C++', tag: 'Focus' },
  { id: 'preset:coder_panda', name: 'Gấu Trúc AC', tag: 'Cozy' },
  { id: 'preset:coder_shiba', name: 'Shiba Debug', tag: 'Cute' },
  { id: 'preset:coder_bunny', name: 'Thỏ Tốc Độ', tag: 'Cozy' },
  { id: 'preset:pixel_bot', name: 'Robot Pixel', tag: 'Tech' },
  { id: 'preset:astro_kid', name: 'Phi Hành Gia', tag: 'Tech' },
  { id: 'preset:matcha_mochi', name: 'Mochi Matcha', tag: 'Cozy' },
  { id: 'preset:berry_bear', name: 'Gấu Dâu Tây', tag: 'Cozy' },
  { id: 'preset:cyber_knight', name: 'Hiệp Sĩ Cyber', tag: 'Pro' },
  { id: 'preset:lgm_crown', name: 'Vương Miện LGM', tag: 'Legend' }
]);

const AVATAR_PRESET_SET = new Set(AVATAR_PRESETS.map(p => p.id));

const PITY_THRESHOLDS = Object.freeze({
  cm: 10,
  master: 25,
  gm: 50,
  lgm: 80
});

const DEFAULT_COSMETICS_CONFIG = Object.freeze({
  gachaEnabled: true,
  singlePullPoints: 60,
  tenPullPoints: 540,
  allowAvatarUpload: true,
  globalSpectacleBanners: true
});

function getItem(itemId) {
  if (!itemId) return null;
  return ITEM_BY_ID[String(itemId)] || null;
}

function getRarity(rarityId) {
  if (!rarityId) return null;
  return RARITY_BY_ID[String(rarityId)] || null;
}

function isValidAvatarPreset(presetId) {
  return typeof presetId === 'string' && AVATAR_PRESET_SET.has(presetId);
}

function getCatalogPayload() {
  return {
    categories: COSMETIC_CATEGORIES,
    rarities: RARITY_TIERS,
    items: COSMETIC_ITEMS,
    defaultFreeItemIds: DEFAULT_FREE_ITEM_IDS,
    avatarPresets: AVATAR_PRESETS,
    pityThresholds: PITY_THRESHOLDS
  };
}

module.exports = {
  COSMETIC_CATEGORIES,
  CATEGORY_TO_COLUMN,
  RARITY_TIERS,
  RARITY_BY_ID,
  TOTAL_GACHA_WEIGHT,
  PALETTES,
  COSMETIC_ITEMS,
  DEFAULT_FREE_ITEM_IDS,
  DEFAULT_FREE_ITEM_SET,
  ITEM_BY_ID,
  ITEMS_BY_RARITY,
  AVATAR_PRESETS,
  AVATAR_PRESET_SET,
  PITY_THRESHOLDS,
  DEFAULT_COSMETICS_CONFIG,
  getItem,
  getRarity,
  isDefaultFreeItem,
  isValidAvatarPreset,
  getCatalogPayload
};
