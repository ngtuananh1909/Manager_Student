/**
 * Personal VFX & Custom Studio Configuration, Catalog Metadata, Hooks & Event Bus
 * Pure TypeScript + React hooks, zero external CDN dependencies, strict Exam Focus & Reduced Motion suppression.
 */

import { useCallback, useEffect, useState } from 'react';
import type { CutsceneEventType } from './cutsceneConfig';

export type VfxPresetId = 'off' | 'minimal' | 'standard' | 'overdrive';
export type VfxSpeedId = 'slow' | 'normal' | 'fast';
export type VfxThemePackId = 'auto' | 'cosmic' | 'cute' | 'cyber';

export type TakeoverEffectId =
  | 'tk_eclipse_sever'
  | 'tk_black_hole'
  | 'tk_meteor_nebula'
  | 'tk_constellation_laser'
  | 'tk_kawaii_rain'
  | 'tk_sakura_rainbow'
  | 'tk_pixel_parade'
  | 'tk_prism_shatter'
  | 'tk_golden_code_rain'
  | 'tk_arcane_lightning';

export type ViewportBorderStyleId =
  | 'vb_eclipse_sever'
  | 'vb_void_infinity'
  | 'vb_jade_dragon'
  | 'vb_solar_phoenix'
  | 'vb_thunder_sovereign'
  | 'vb_glacial_seraph'
  | 'vb_blood_moon_rose'
  | 'vb_galaxy_nebula'
  | 'vb_cute_corners'
  | 'vb_streak_aura'
  | 'vb_frost_ice'
  | 'vb_sakura_petals'
  | 'vb_cyber_circuit';

export type AmbientStyleId = 'stars' | 'sakura' | 'snow' | 'cute_float' | 'eclipse_embers';

export type CursorTrailStyleId =
  | 'ct_eclipse_sever'
  | 'ct_stardust'
  | 'ct_cat_paws'
  | 'ct_pastel_rainbow'
  | 'ct_sakura_blossom'
  | 'ct_cyber_plasma'
  | 'ct_celestial_comet';

export type ClickBurstStyleId = 'stars' | 'hearts' | 'ripple' | 'mixed' | 'eclipse_slash';

export type VfxIconKey =
  | 'cat'
  | 'star_smile'
  | 'heart'
  | 'cloud'
  | 'boba'
  | 'cookie'
  | 'crown'
  | 'planet'
  | 'rocket'
  | 'sparkle';

export type CutsceneVideoEndFlashMode = 'whiteout' | 'fade' | 'none';

export interface CustomCutsceneVideoBinding {
  videoUrl: string;
  label: string;
  revealAtMs: number;
  totalDurationMs: number;
  endFlashMode: CutsceneVideoEndFlashMode;
  serverVideoId?: string;
}

export interface ServerCutsceneVideoRecord {
  id: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  acEffectId: string;
  label: string;
  revealAtMs: number;
  totalDurationMs: number;
  endFlashMode: CutsceneVideoEndFlashMode;
  streamUrl: string;
  fileExists?: boolean;
  updatedAt?: string | null;
}

export interface VfxSettings {
  preset: VfxPresetId;
  takeoverEnabled: boolean;
  viewportBorderEnabled: boolean;
  ambientEnabled: boolean;
  cursorTrailEnabled: boolean;
  clickBurstEnabled: boolean;
  editorPowerModeEnabled: boolean;
  soundEnabled: boolean;
  soundVolume: number; // 0 - 100
  density: number; // 20 - 100
  opacity: number; // 15 - 100
  speed: VfxSpeedId;
  themePack: VfxThemePackId;
  takeoverEffect: 'auto' | TakeoverEffectId;
  viewportBorderStyle: 'auto' | ViewportBorderStyleId;
  ambientStyle: AmbientStyleId;
  cursorTrailStyle: 'auto' | CursorTrailStyleId;
  clickBurstStyle: ClickBurstStyleId;
  enabledIcons: Record<VfxIconKey, boolean>;
  customCutsceneVideos: Record<string, CustomCutsceneVideoBinding>;
}

export interface FullscreenTakeoverPayload {
  effectId?: TakeoverEffectId | null;
  reason?: 'ac' | 'streak' | 'rank' | 'gacha' | 'preview';
  title?: string;
  subtitle?: string;
  streakCount?: number;
  durationMs?: number;
  orchestratedByCutscene?: boolean;
  backdropOnly?: boolean;
  rankOrder?: number;
  delayStartMs?: number;
  eventType?: CutsceneEventType;
  isOfficialExam?: boolean;
}

export type VfxCheerIntensity = 'run' | 'submit' | 'ac';

export interface VfxOptionMeta<T extends string = string> {
  id: T;
  label: string;
  group: 'cosmic' | 'cute' | 'cyber';
  description: string;
  isDefaultFree?: boolean;
  accent?: string;
}

export interface VfxPresetMeta {
  id: VfxPresetId;
  label: string;
  tagline: string;
  description: string;
  accent: string;
}

export interface VfxIconMeta {
  id: VfxIconKey;
  label: string;
  group: 'cute' | 'cosmic';
  description: string;
}

export const VFX_STORAGE_KEY = 'ccj_vfx_studio_settings_v1';
export const VFX_SETTINGS_CHANGE_EVENT = 'ccj-vfx-settings-change';
export const VFX_TAKEOVER_EVENT = 'ccj-vfx-takeover';
export const VFX_CHEER_EVENT = 'ccj-vfx-cheer';
export const VFX_STREAK_EVENT = 'ccj-vfx-streak';
export const VFX_OPEN_STUDIO_EVENT = 'ccj-vfx-open-studio';

export const VFX_SPEED_MULTIPLIER: Record<VfxSpeedId, number> = {
  slow: 0.7,
  normal: 1,
  fast: 1.35
};

export const VFX_PRESET_META: VfxPresetMeta[] = [
  {
    id: 'off',
    label: 'Tắt hoàn toàn',
    tagline: '0% Hiệu ứng · Tập trung tuyệt đối',
    description: 'Tắt toàn bộ hiệu ứng phủ màn hình, viền, hạt nền, vệt chuột và âm thanh.',
    accent: '#64748b'
  },
  {
    id: 'minimal',
    label: 'Nhẹ nhàng',
    tagline: 'Chỉ giữ AC Takeover + Click nhỏ',
    description: 'Gọn gàng tối đa khi học: chỉ bùng nổ lúc AC và hiệu ứng click nhẹ.',
    accent: '#0ea5e9'
  },
  {
    id: 'standard',
    label: 'Tiêu chuẩn',
    tagline: 'Cân bằng đẹp mắt & siêu mượt',
    description: 'Bật Takeover, Viền 4 góc, Nền bay nhẹ, Vệt chuột và Click Burst (< 2% CPU).',
    accent: '#8b5cf6'
  },
  {
    id: 'overdrive',
    label: 'Bùng nổ Max',
    tagline: 'Full 7 lớp + Editor Power Mode',
    description: 'Bật toàn bộ 7 hiệu ứng kèm tia sáng gõ code Power Mode và mật độ hạt tối đa!',
    accent: '#f43f5e'
  }
];

export const TAKEOVER_EFFECT_META: VfxOptionMeta<TakeoverEffectId>[] = [
  {
    id: 'tk_eclipse_sever',
    label: 'Nhật Thực Trảm Không',
    group: 'cosmic',
    description: 'Nhát trảm kinh tuyến đỏ–hoàng kim xẻ đôi vòng nhật thực đối chiều cùng mảnh gương không gian.',
    isDefaultFree: true,
    accent: '#ff1e42'
  },
  {
    id: 'tk_kawaii_rain',
    label: 'Kawaii Sticker Rain',
    group: 'cute',
    description: 'Mưa sticker mèo, sao cười, trà sữa, bánh quy rơi vật lý nảy đáy cực dễ thương!',
    isDefaultFree: true,
    accent: '#f472b6'
  },
  {
    id: 'tk_sakura_rainbow',
    label: 'Sakura & Rainbow Cloud',
    group: 'cute',
    description: 'Lốc cánh hoa anh đào hai bên mép kèm cầu vồng pastel 7 sắc và mây bay bồng bềnh.',
    isDefaultFree: true,
    accent: '#fb7185'
  },
  {
    id: 'tk_meteor_nebula',
    label: 'Meteor Shower & Nebula',
    group: 'cosmic',
    description: 'Tinh vân đa sắc bung nở kèm mưa sao băng chéo rực sáng khắp bầu trời.',
    isDefaultFree: true,
    accent: '#38bdf8'
  },
  {
    id: 'tk_pixel_parade',
    label: 'Pixel Parade',
    group: 'cute',
    description: 'Đoàn mèo pixel, slime và sao pixel diễu hành cuối màn hình bắn tim rực rỡ.',
    accent: '#a855f7'
  },
  {
    id: 'tk_constellation_laser',
    label: 'Constellation Laser',
    group: 'cosmic',
    description: 'Tia laser nối các vì sao vẽ nên chòm sao chữ ACCEPTED rực sáng giữa không gian.',
    accent: '#22d3ee'
  },
  {
    id: 'tk_golden_code_rain',
    label: 'Golden Code Rain',
    group: 'cyber',
    description: 'Mưa ký tự vàng kim AC, 100%, O(1), 0ms kiểu Matrix công nghệ cao.',
    accent: '#f59e0b'
  },
  {
    id: 'tk_prism_shatter',
    label: 'Prism Shatter',
    group: 'cyber',
    description: 'Sóng xung kích tâm màn hình bung hàng chục mảnh pha lê lăng kính 7 sắc.',
    accent: '#c084fc'
  },
  {
    id: 'tk_arcane_lightning',
    label: 'Arcane Lightning',
    group: 'cyber',
    description: 'Tia sét phép thuật chạy dọc 4 viền màn hình rồi hội tụ thành huy hiệu năng lượng.',
    accent: '#6366f1'
  },
  {
    id: 'tk_black_hole',
    label: 'Black Hole Singularity',
    group: 'cosmic',
    description: 'Hố đen xoáy hút các vì sao rồi bùng nổ siêu tân tinh (Supernova) chấn động!',
    accent: '#ec4899'
  }
];

export const VIEWPORT_BORDER_META: VfxOptionMeta<ViewportBorderStyleId>[] = [
  {
    id: 'vb_eclipse_sever',
    label: 'Viền Nhật Thực Trảm Không',
    group: 'cosmic',
    description: 'Viền plasma nhật hoa đỏ–hoàng kim dọc 4 cạnh kèm 4 ấn kiếm tinh tú ở góc màn hình.',
    isDefaultFree: true,
    accent: '#ff1e42'
  },
  {
    id: 'vb_void_infinity',
    label: 'Viền Hư Không Vô Cực',
    group: 'cosmic',
    description: 'Khung viền tử sắc–lam điện năng lượng hư không kèm 4 ấn Vô Cực điêu khắc ở 4 góc.',
    isDefaultFree: true,
    accent: '#a855f7'
  },
  {
    id: 'vb_jade_dragon',
    label: 'Viền Bạch Long Ngọc Bích',
    group: 'cosmic',
    description: 'Long mạch ngọc bích–hoàng kim chạy dọc 4 cạnh cùng họa tiết vân mây cổ điển.',
    isDefaultFree: true,
    accent: '#10b981'
  },
  {
    id: 'vb_solar_phoenix',
    label: 'Viền Phượng Hoàng Thánh Hỏa',
    group: 'cosmic',
    description: 'Đôi cánh lông vũ phượng hoàng rực lửa vàng kim ôm 4 góc màn hình cùng dải ánh dương.',
    isDefaultFree: true,
    accent: '#f97316'
  },
  {
    id: 'vb_thunder_sovereign',
    label: 'Viền Lôi Thần Tinh Vực',
    group: 'cyber',
    description: 'Tia lôi điện tím–lam sắc bén bao quanh khung code kèm 4 lôi ấn phát sáng ở góc.',
    isDefaultFree: true,
    accent: '#8b5cf6'
  },
  {
    id: 'vb_glacial_seraph',
    label: 'Viền Thiên Nga Băng Tuyết',
    group: 'cosmic',
    description: 'Cánh pha lê băng tinh ánh kim cương cực quang chạm khắc tinh tế quanh 4 góc màn hình.',
    isDefaultFree: true,
    accent: '#38bdf8'
  },
  {
    id: 'vb_blood_moon_rose',
    label: 'Viền Hoa Hồng Huyết Nguyệt',
    group: 'cute',
    description: 'Viền huyết nguyệt đỏ nhung dát vàng cổ điển điểm 4 đóa hồng gai sang trọng ở 4 góc.',
    isDefaultFree: true,
    accent: '#e11d48'
  },
  {
    id: 'vb_cute_corners',
    label: 'Cute Corner Stickers',
    group: 'cute',
    description: '4 góc màn hình có sticker mèo, sao cười, trà sữa, bánh quy nhún nhảy cổ vũ khi nộp bài!',
    isDefaultFree: true,
    accent: '#f472b6'
  },
  {
    id: 'vb_sakura_petals',
    label: 'Sakura Petals Edge',
    group: 'cute',
    description: 'Viền hồng anh đào dịu nhẹ kèm cụm hoa đào nở ở 4 góc màn hình.',
    isDefaultFree: true,
    accent: '#fb7185'
  },
  {
    id: 'vb_frost_ice',
    label: 'Frost Ice Frame',
    group: 'cosmic',
    description: 'Khung băng tinh thể ánh xanh lấp lánh dọc 4 cạnh màn hình.',
    accent: '#38bdf8'
  },
  {
    id: 'vb_streak_aura',
    label: 'Streak Combo Aura',
    group: 'cyber',
    description: 'Hào quang viền tự đổi màu theo chuỗi AC liên tiếp (x3 Lam → x5 Vàng → x10+ Đỏ Cầu Vồng).',
    accent: '#f59e0b'
  },
  {
    id: 'vb_cyber_circuit',
    label: 'Cyber Neon Circuit',
    group: 'cyber',
    description: 'Đường mạch điện tử neon sắc nét chạy xung nhịp dọc 4 mép viewport.',
    accent: '#06b6d4'
  },
  {
    id: 'vb_galaxy_nebula',
    label: 'Galaxy Nebula Edge',
    group: 'cosmic',
    description: 'Dải cực quang vũ trụ và tinh vân tím-lam chuyển động mượt dọc viền màn hình.',
    accent: '#8b5cf6'
  }
];

export const AMBIENT_STYLE_META: VfxOptionMeta<AmbientStyleId>[] = [
  {
    id: 'eclipse_embers',
    label: 'Tàn Lửa Nhật Thực',
    group: 'cosmic',
    description: 'Tàn lửa đỏ–hoàng kim lơ lửng chậm cùng cổ tự tinh tú trôi mờ trên nền.',
    isDefaultFree: true,
    accent: '#ffd166'
  },
  {
    id: 'stars',
    label: 'Sao lấp lánh',
    group: 'cosmic',
    description: 'Các vì sao nhỏ và bụi tinh vân trôi chậm nhẹ nhàng trên nền.',
    isDefaultFree: true,
    accent: '#38bdf8'
  },
  {
    id: 'sakura',
    label: 'Hoa anh đào rơi',
    group: 'cute',
    description: 'Cánh hoa anh đào pastel chao nghiêng nhẹ theo gió.',
    isDefaultFree: true,
    accent: '#f472b6'
  },
  {
    id: 'snow',
    label: 'Tuyết rơi mùa đông',
    group: 'cosmic',
    description: 'Bông tuyết mịn rơi chậm đều tạo cảm giác thư thái.',
    isDefaultFree: true,
    accent: '#bae6fd'
  },
  {
    id: 'cute_float',
    label: 'Sticker cute bay nổi',
    group: 'cute',
    description: 'Các icon dễ thương bạn chọn bay lơ lửng nhẹ quanh màn hình.',
    isDefaultFree: true,
    accent: '#fb923c'
  }
];

export const CURSOR_TRAIL_META: VfxOptionMeta<CursorTrailStyleId>[] = [
  {
    id: 'ct_eclipse_sever',
    label: 'Kiếm Khí Nhật Thực',
    group: 'cyber',
    description: 'Dải kiếm khí đỏ–hoàng kim sắc lẹm kéo theo tia trăng khuyết và tàn mực theo con trỏ.',
    isDefaultFree: true,
    accent: '#ff1e42'
  },
  {
    id: 'ct_stardust',
    label: 'Stardust Trail',
    group: 'cosmic',
    description: 'Vệt bụi sao lấp lánh rơi nhẹ theo mỗi chuyển động chuột.',
    isDefaultFree: true,
    accent: '#38bdf8'
  },
  {
    id: 'ct_cat_paws',
    label: 'Cat Paw Prints',
    group: 'cute',
    description: 'Dấu chân mèo hồng nhỏ nhắn in nhẹ theo con trỏ chuột.',
    isDefaultFree: true,
    accent: '#f472b6'
  },
  {
    id: 'ct_pastel_rainbow',
    label: 'Pastel Rainbow Ribbon',
    group: 'cute',
    description: 'Dải hạt cầu vồng pastel 7 sắc mềm mại lướt theo chuột.',
    accent: '#fb7185'
  },
  {
    id: 'ct_sakura_blossom',
    label: 'Sakura Blossom Trail',
    group: 'cute',
    description: 'Cánh hoa anh đào xoay nhẹ tản ra sau con trỏ.',
    accent: '#f9a8d4'
  },
  {
    id: 'ct_cyber_plasma',
    label: 'Plasma Arc Trail',
    group: 'cyber',
    description: 'Tia plasma điện tử neon xanh-tím rực sáng cực ngầu.',
    accent: '#06b6d4'
  },
  {
    id: 'ct_celestial_comet',
    label: 'Celestial Comet',
    group: 'cosmic',
    description: 'Đuôi sao chổi vàng kim lấp lánh đẳng cấp Đại Kiện Tướng.',
    accent: '#f59e0b'
  }
];

export const CLICK_BURST_META: VfxOptionMeta<ClickBurstStyleId>[] = [
  {
    id: 'eclipse_slash',
    label: 'Nhát Chém Trảm Không',
    group: 'cyber',
    description: 'Nhát trảm chữ X đỏ–hoàng kim sắc lẹm kèm sóng chấn động nhật thực mỗi lần click.',
    isDefaultFree: true,
    accent: '#ff1e42'
  },
  {
    id: 'mixed',
    label: 'Hỗn hợp Sao & Tim',
    group: 'cute',
    description: 'Bung sao nhỏ, trái tim và tia sáng pastel tại mỗi cú nhấp chuột.',
    isDefaultFree: true,
    accent: '#ec4899'
  },
  {
    id: 'stars',
    label: 'Tia sao lấp lánh',
    group: 'cosmic',
    description: 'Vòng tia sao 4 cánh nhỏ gọn bung sáng khi click.',
    isDefaultFree: true,
    accent: '#38bdf8'
  },
  {
    id: 'hearts',
    label: 'Trái tim pastel',
    group: 'cute',
    description: 'Các trái tim hồng nhỏ bật lên từ vị trí nhấn chuột.',
    isDefaultFree: true,
    accent: '#fb7185'
  },
  {
    id: 'ripple',
    label: 'Sóng gợn năng lượng',
    group: 'cyber',
    description: 'Vòng sóng tròn sắc nét lan tỏa siêu nhẹ.',
    isDefaultFree: true,
    accent: '#6366f1'
  }
];

export const VFX_ICON_META: VfxIconMeta[] = [
  { id: 'cat', label: 'Mèo Cute', group: 'cute', description: 'Bé mèo tai hồng má phúng phính' },
  { id: 'star_smile', label: 'Sao Cười', group: 'cute', description: 'Ngôi sao vàng mặt cười tinh nghịch' },
  { id: 'heart', label: 'Trái Tim', group: 'cute', description: 'Trái tim pastel bóng bẩy' },
  { id: 'cloud', label: 'Mây Bồng Bềnh', group: 'cute', description: 'Đám mây trắng mỉm cười' },
  { id: 'boba', label: 'Trà Sữa Trân Châu', group: 'cute', description: 'Ly trà sữa trân châu ngọt ngào' },
  { id: 'cookie', label: 'Bánh Quy Socola', group: 'cute', description: 'Bánh quy giòn chip socola' },
  { id: 'crown', label: 'Vương Miện Vàng', group: 'cute', description: 'Vương miện quán quân đính ngọc' },
  { id: 'planet', label: 'Hành Tinh Vành Đai', group: 'cosmic', description: 'Hành tinh tím xanh có vành sao Thổ' },
  { id: 'rocket', label: 'Tên Lửa Vũ Trụ', group: 'cosmic', description: 'Tên lửa tăng tốc vươn tới AC' },
  { id: 'sparkle', label: 'Tia Sao 4 Cánh', group: 'cosmic', description: 'Ánh sao pha lê lấp lánh' }
];

export const DEFAULT_ENABLED_ICONS: Record<VfxIconKey, boolean> = {
  cat: true,
  star_smile: true,
  heart: true,
  cloud: true,
  boba: true,
  cookie: true,
  crown: true,
  planet: true,
  rocket: true,
  sparkle: true
};

export const DEFAULT_VFX_SETTINGS: VfxSettings = {
  preset: 'standard',
  takeoverEnabled: true,
  viewportBorderEnabled: true,
  ambientEnabled: true,
  cursorTrailEnabled: true,
  clickBurstEnabled: true,
  editorPowerModeEnabled: false,
  soundEnabled: true,
  soundVolume: 45,
  density: 65,
  opacity: 80,
  speed: 'normal',
  themePack: 'auto',
  takeoverEffect: 'auto',
  viewportBorderStyle: 'auto',
  ambientStyle: 'stars',
  cursorTrailStyle: 'auto',
  clickBurstStyle: 'mixed',
  enabledIcons: { ...DEFAULT_ENABLED_ICONS },
  customCutsceneVideos: {}
};

const VALID_PRESETS = new Set<VfxPresetId>(['off', 'minimal', 'standard', 'overdrive']);
const VALID_SPEEDS = new Set<VfxSpeedId>(['slow', 'normal', 'fast']);
const VALID_THEME_PACKS = new Set<VfxThemePackId>(['auto', 'cosmic', 'cute', 'cyber']);
const VALID_TAKEOVER_IDS = new Set<TakeoverEffectId>(TAKEOVER_EFFECT_META.map((m) => m.id));
const VALID_BORDER_IDS = new Set<ViewportBorderStyleId>(VIEWPORT_BORDER_META.map((m) => m.id));
const VALID_AMBIENT_IDS = new Set<AmbientStyleId>(AMBIENT_STYLE_META.map((m) => m.id));
const VALID_TRAIL_IDS = new Set<CursorTrailStyleId>(CURSOR_TRAIL_META.map((m) => m.id));
const VALID_BURST_IDS = new Set<ClickBurstStyleId>(CLICK_BURST_META.map((m) => m.id));
const VALID_ICON_KEYS: VfxIconKey[] = VFX_ICON_META.map((m) => m.id);

export const COSMETIC_TO_TAKEOVER: Readonly<Record<string, TakeoverEffectId>> = {
  tk_eclipse_sever: 'tk_eclipse_sever',
  eclipse_sever: 'tk_eclipse_sever',
  tk_black_hole: 'tk_black_hole',
  tk_meteor_nebula: 'tk_meteor_nebula',
  tk_constellation_laser: 'tk_constellation_laser',
  tk_kawaii_rain: 'tk_kawaii_rain',
  tk_sakura_rainbow: 'tk_sakura_rainbow',
  tk_pixel_parade: 'tk_pixel_parade',
  tk_prism_shatter: 'tk_prism_shatter',
  tk_golden_code_rain: 'tk_golden_code_rain',
  tk_arcane_lightning: 'tk_arcane_lightning'
};

export const COSMETIC_TO_BORDER: Readonly<Record<string, ViewportBorderStyleId>> = {
  vb_eclipse_sever: 'vb_eclipse_sever',
  eclipse_sever: 'vb_eclipse_sever',
  vb_void_infinity: 'vb_void_infinity',
  void_infinity: 'vb_void_infinity',
  vb_jade_dragon: 'vb_jade_dragon',
  jade_dragon: 'vb_jade_dragon',
  vb_solar_phoenix: 'vb_solar_phoenix',
  solar_phoenix: 'vb_solar_phoenix',
  vb_thunder_sovereign: 'vb_thunder_sovereign',
  thunder_sovereign: 'vb_thunder_sovereign',
  vb_glacial_seraph: 'vb_glacial_seraph',
  glacial_seraph: 'vb_glacial_seraph',
  vb_blood_moon_rose: 'vb_blood_moon_rose',
  blood_moon_rose: 'vb_blood_moon_rose',
  vb_galaxy_nebula: 'vb_galaxy_nebula',
  vb_cute_corners: 'vb_cute_corners',
  vb_streak_aura: 'vb_streak_aura',
  vb_frost_ice: 'vb_frost_ice',
  vb_sakura_petals: 'vb_sakura_petals',
  vb_cyber_circuit: 'vb_cyber_circuit'
};

export const COSMETIC_TO_TRAIL: Readonly<Record<string, CursorTrailStyleId>> = {
  ct_eclipse_sever: 'ct_eclipse_sever',
  eclipse_sever: 'ct_eclipse_sever',
  ct_stardust: 'ct_stardust',
  ct_cat_paws: 'ct_cat_paws',
  ct_pastel_rainbow: 'ct_pastel_rainbow',
  ct_sakura_blossom: 'ct_sakura_blossom',
  ct_cyber_plasma: 'ct_cyber_plasma',
  ct_celestial_comet: 'ct_celestial_comet'
};

export function normalizeTakeoverEffectId(value: unknown): TakeoverEffectId | null {
  if (typeof value !== 'string') return null;
  if (VALID_TAKEOVER_IDS.has(value as TakeoverEffectId)) return value as TakeoverEffectId;
  return COSMETIC_TO_TAKEOVER[value] || null;
}

export function normalizeViewportBorderStyleId(value: unknown): ViewportBorderStyleId | null {
  if (typeof value !== 'string') return null;
  if (VALID_BORDER_IDS.has(value as ViewportBorderStyleId)) return value as ViewportBorderStyleId;
  return COSMETIC_TO_BORDER[value] || null;
}

export function normalizeCursorTrailStyleId(value: unknown): CursorTrailStyleId | null {
  if (typeof value !== 'string') return null;
  if (VALID_TRAIL_IDS.has(value as CursorTrailStyleId)) return value as CursorTrailStyleId;
  return COSMETIC_TO_TRAIL[value] || null;
}

export function isValidTakeoverEffectId(value: unknown): value is TakeoverEffectId {
  return normalizeTakeoverEffectId(value) !== null;
}

export function isValidViewportBorderStyleId(value: unknown): value is ViewportBorderStyleId {
  return normalizeViewportBorderStyleId(value) !== null;
}

export function isValidCursorTrailStyleId(value: unknown): value is CursorTrailStyleId {
  return normalizeCursorTrailStyleId(value) !== null;
}

export function getActiveIconKeys(enabledIcons: Record<VfxIconKey, boolean>): VfxIconKey[] {
  const active = VALID_ICON_KEYS.filter((k) => Boolean(enabledIcons?.[k]));
  return active.length > 0 ? active : ['cat', 'star_smile', 'heart', 'sparkle'];
}

export function applyVfxPreset(current: VfxSettings, preset: VfxPresetId): VfxSettings {
  const base = sanitizeVfxSettings(current);
  if (preset === 'off') {
    return {
      ...base,
      preset: 'off',
      takeoverEnabled: false,
      viewportBorderEnabled: false,
      ambientEnabled: false,
      cursorTrailEnabled: false,
      clickBurstEnabled: false,
      editorPowerModeEnabled: false,
      soundEnabled: false
    };
  }
  if (preset === 'minimal') {
    return {
      ...base,
      preset: 'minimal',
      takeoverEnabled: true,
      viewportBorderEnabled: false,
      ambientEnabled: false,
      cursorTrailEnabled: false,
      clickBurstEnabled: true,
      editorPowerModeEnabled: false,
      soundEnabled: true,
      soundVolume: Math.min(base.soundVolume || 35, 45),
      density: 35,
      opacity: 65,
      speed: 'normal'
    };
  }
  if (preset === 'overdrive') {
    return {
      ...base,
      preset: 'overdrive',
      takeoverEnabled: true,
      viewportBorderEnabled: true,
      ambientEnabled: true,
      cursorTrailEnabled: true,
      clickBurstEnabled: true,
      editorPowerModeEnabled: true,
      soundEnabled: true,
      soundVolume: Math.max(base.soundVolume || 60, 55),
      density: 95,
      opacity: 95,
      speed: 'fast'
    };
  }
  return {
    ...base,
    preset: 'standard',
    takeoverEnabled: true,
    viewportBorderEnabled: true,
    ambientEnabled: true,
    cursorTrailEnabled: true,
    clickBurstEnabled: true,
    editorPowerModeEnabled: false,
    soundEnabled: true,
    soundVolume: 45,
    density: 65,
    opacity: 80,
    speed: 'normal'
  };
}

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeVfxSettings(raw: unknown): VfxSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawIcons =
    obj.enabledIcons && typeof obj.enabledIcons === 'object'
      ? (obj.enabledIcons as Record<string, unknown>)
      : {};

  const enabledIcons = { ...DEFAULT_ENABLED_ICONS };
  for (const key of VALID_ICON_KEYS) {
    if (typeof rawIcons[key] === 'boolean') {
      enabledIcons[key] = rawIcons[key] as boolean;
    }
  }

  const customCutsceneVideos: Record<string, CustomCutsceneVideoBinding> = {};
  const rawVideos =
    obj.customCutsceneVideos && typeof obj.customCutsceneVideos === 'object'
      ? (obj.customCutsceneVideos as Record<string, unknown>)
      : {};
  for (const [k, v] of Object.entries(rawVideos)) {
    if (!v || typeof v !== 'object') continue;
    const item = v as Record<string, unknown>;
    const videoUrl = typeof item.videoUrl === 'string' ? item.videoUrl.trim() : '';
    if (!videoUrl) continue;
    const totalDurationMs = clampInt(item.totalDurationMs, 5200, 2000, 20000);
    const revealAtMs = clampInt(item.revealAtMs, Math.round(totalDurationMs * 0.56), 300, totalDurationMs - 600);
    const endFlashMode: CutsceneVideoEndFlashMode =
      item.endFlashMode === 'fade' || item.endFlashMode === 'none' || item.endFlashMode === 'whiteout'
        ? item.endFlashMode
        : 'whiteout';
    customCutsceneVideos[k] = {
      videoUrl,
      label: typeof item.label === 'string' && item.label.trim() ? item.label.trim().slice(0, 80) : 'Custom Video',
      revealAtMs,
      totalDurationMs,
      endFlashMode,
      ...(typeof item.serverVideoId === 'string' && item.serverVideoId.trim()
        ? { serverVideoId: item.serverVideoId.trim() }
        : {}),
    };
  }

  return {
    preset: VALID_PRESETS.has(obj.preset as VfxPresetId)
      ? (obj.preset as VfxPresetId)
      : DEFAULT_VFX_SETTINGS.preset,
    takeoverEnabled:
      typeof obj.takeoverEnabled === 'boolean' ? obj.takeoverEnabled : DEFAULT_VFX_SETTINGS.takeoverEnabled,
    viewportBorderEnabled:
      typeof obj.viewportBorderEnabled === 'boolean'
        ? obj.viewportBorderEnabled
        : DEFAULT_VFX_SETTINGS.viewportBorderEnabled,
    ambientEnabled:
      typeof obj.ambientEnabled === 'boolean' ? obj.ambientEnabled : DEFAULT_VFX_SETTINGS.ambientEnabled,
    cursorTrailEnabled:
      typeof obj.cursorTrailEnabled === 'boolean'
        ? obj.cursorTrailEnabled
        : DEFAULT_VFX_SETTINGS.cursorTrailEnabled,
    clickBurstEnabled:
      typeof obj.clickBurstEnabled === 'boolean'
        ? obj.clickBurstEnabled
        : DEFAULT_VFX_SETTINGS.clickBurstEnabled,
    editorPowerModeEnabled:
      typeof obj.editorPowerModeEnabled === 'boolean'
        ? obj.editorPowerModeEnabled
        : DEFAULT_VFX_SETTINGS.editorPowerModeEnabled,
    soundEnabled:
      typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : DEFAULT_VFX_SETTINGS.soundEnabled,
    soundVolume: clampInt(obj.soundVolume, DEFAULT_VFX_SETTINGS.soundVolume, 0, 100),
    density: clampInt(obj.density, DEFAULT_VFX_SETTINGS.density, 20, 100),
    opacity: clampInt(obj.opacity, DEFAULT_VFX_SETTINGS.opacity, 15, 100),
    speed: VALID_SPEEDS.has(obj.speed as VfxSpeedId) ? (obj.speed as VfxSpeedId) : DEFAULT_VFX_SETTINGS.speed,
    themePack: VALID_THEME_PACKS.has(obj.themePack as VfxThemePackId)
      ? (obj.themePack as VfxThemePackId)
      : DEFAULT_VFX_SETTINGS.themePack,
    takeoverEffect:
      obj.takeoverEffect === 'auto'
        ? 'auto'
        : normalizeTakeoverEffectId(obj.takeoverEffect) ?? DEFAULT_VFX_SETTINGS.takeoverEffect,
    viewportBorderStyle:
      obj.viewportBorderStyle === 'auto'
        ? 'auto'
        : normalizeViewportBorderStyleId(obj.viewportBorderStyle) ?? DEFAULT_VFX_SETTINGS.viewportBorderStyle,
    ambientStyle: VALID_AMBIENT_IDS.has(obj.ambientStyle as AmbientStyleId)
      ? (obj.ambientStyle as AmbientStyleId)
      : DEFAULT_VFX_SETTINGS.ambientStyle,
    cursorTrailStyle:
      obj.cursorTrailStyle === 'auto'
        ? 'auto'
        : normalizeCursorTrailStyleId(obj.cursorTrailStyle) ?? DEFAULT_VFX_SETTINGS.cursorTrailStyle,
    clickBurstStyle: VALID_BURST_IDS.has(obj.clickBurstStyle as ClickBurstStyleId)
      ? (obj.clickBurstStyle as ClickBurstStyleId)
      : DEFAULT_VFX_SETTINGS.clickBurstStyle,
    enabledIcons,
    customCutsceneVideos
  };
}

export function loadVfxSettings(): VfxSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_VFX_SETTINGS, enabledIcons: { ...DEFAULT_ENABLED_ICONS }, customCutsceneVideos: {} };
  }
  try {
    const raw = window.localStorage.getItem(VFX_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_VFX_SETTINGS, enabledIcons: { ...DEFAULT_ENABLED_ICONS }, customCutsceneVideos: {} };
    }
    return sanitizeVfxSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_VFX_SETTINGS, enabledIcons: { ...DEFAULT_ENABLED_ICONS }, customCutsceneVideos: {} };
  }
}

export const readVfxSettings = loadVfxSettings;

export function saveVfxSettings(next: VfxSettings): VfxSettings {
  const clean = sanitizeVfxSettings(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(VFX_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore quota/private mode errors
    }
    window.dispatchEvent(new CustomEvent<VfxSettings>(VFX_SETTINGS_CHANGE_EVENT, { detail: clean }));
  }
  return clean;
}

export function useVfxSettings() {
  const [settings, setSettings] = useState<VfxSettings>(() => loadVfxSettings());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSettingsChange = (ev: Event) => {
      const detail = (ev as CustomEvent<VfxSettings>).detail;
      if (detail) {
        setSettings(sanitizeVfxSettings(detail));
      } else {
        setSettings(loadVfxSettings());
      }
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === VFX_STORAGE_KEY) {
        setSettings(loadVfxSettings());
      }
    };
    window.addEventListener(VFX_SETTINGS_CHANGE_EVENT, onSettingsChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(VFX_SETTINGS_CHANGE_EVENT, onSettingsChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const updateSettings = useCallback(
    (updater: Partial<VfxSettings> | ((prev: VfxSettings) => VfxSettings)) => {
      setSettings((prev) => {
        const nextRaw = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
        return saveVfxSettings(nextRaw);
      });
    },
    []
  );

  const applyPreset = useCallback((preset: VfxPresetId) => {
    setSettings((prev) => saveVfxSettings(applyVfxPreset(prev, preset)));
  }, []);

  const resetSettings = useCallback(() => {
    const fresh = {
      ...DEFAULT_VFX_SETTINGS,
      enabledIcons: { ...DEFAULT_ENABLED_ICONS },
      customCutsceneVideos: {},
    };
    setSettings(saveVfxSettings(fresh));
  }, []);

  return {
    settings,
    updateSettings,
    applyPreset,
    resetSettings
  };
}

// ─── Exam Focus & Reduced Motion Suppression Guard ──────────────────────────

export function isVfxSuppressedByExamOrMotion(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const root = document.documentElement;
  if (root.getAttribute('data-exam-focus') === 'true') return true;
  if (root.getAttribute('data-reduced-motion') === 'true') return true;
  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return true;
    }
  } catch {
    // ignore matchMedia fallback
  }
  return false;
}

export function useVfxSuppressed(): boolean {
  const [suppressed, setSuppressed] = useState<boolean>(() => isVfxSuppressedByExamOrMotion());

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const sync = () => setSuppressed(isVfxSuppressedByExamOrMotion());
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-exam-focus', 'data-reduced-motion']
    });

    let mq: MediaQueryList | null = null;
    try {
      mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', sync);
      }
    } catch {
      mq = null;
    }

    return () => {
      observer.disconnect();
      if (mq && typeof mq.removeEventListener === 'function') {
        mq.removeEventListener('change', sync);
      }
    };
  }, []);

  return suppressed;
}

// ─── Global VFX Event Dispatchers ───────────────────────────────────────────

export function triggerFullscreenTakeover(payload: FullscreenTakeoverPayload = {}): void {
  if (typeof window === 'undefined') return;
  if (isVfxSuppressedByExamOrMotion()) return;
  window.dispatchEvent(new CustomEvent<FullscreenTakeoverPayload>(VFX_TAKEOVER_EVENT, { detail: payload }));
}

export function triggerVfxCheer(intensity: VfxCheerIntensity = 'run'): void {
  if (typeof window === 'undefined') return;
  if (isVfxSuppressedByExamOrMotion()) return;
  window.dispatchEvent(
    new CustomEvent<{ intensity: VfxCheerIntensity }>(VFX_CHEER_EVENT, { detail: { intensity } })
  );
}

export function openVfxStudioModal(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(VFX_OPEN_STUDIO_EVENT));
}

export function updateVfxStreakCount(streak: number): void {
  if (typeof window === 'undefined') return;
  const safeStreak = Math.max(0, Math.floor(Number(streak) || 0));
  window.dispatchEvent(
    new CustomEvent<{ streak: number }>(VFX_STREAK_EVENT, { detail: { streak: safeStreak } })
  );
}
