import React from 'react';

import rank1NewbieUrl from '../../assets/emblems-3d/rank-1-newbie.png';
import rank2PupilUrl from '../../assets/emblems-3d/rank-2-pupil.png';
import rank3SpecialistUrl from '../../assets/emblems-3d/rank-3-specialist.png';
import rank4ExpertUrl from '../../assets/emblems-3d/rank-4-expert.png';
import rank5CmUrl from '../../assets/emblems-3d/rank-5-cm.png';
import rank6MasterUrl from '../../assets/emblems-3d/rank-6-master.png';
import rank7GmUrl from '../../assets/emblems-3d/rank-7-gm.png';
import rank8LgmUrl from '../../assets/emblems-3d/rank-8-lgm.png';
import eventFirstBloodUrl from '../../assets/emblems-3d/event-first-blood.png';
import eventStreakUrl from '../../assets/emblems-3d/event-streak.png';
import eventCheckpointUrl from '../../assets/emblems-3d/event-checkpoint.png';
import eventArenaWinUrl from '../../assets/emblems-3d/event-arena-win.png';

export type EmblemId =
  | 'rank-1-newbie'
  | 'rank-2-pupil'
  | 'rank-3-specialist'
  | 'rank-4-expert'
  | 'rank-5-cm'
  | 'rank-6-master'
  | 'rank-7-gm'
  | 'rank-8-lgm'
  | 'event-first-blood'
  | 'event-streak'
  | 'event-checkpoint'
  | 'event-arena-win';

export type CutsceneEventType = 'ac' | 'checkpoint' | 'theory' | 'arena_win' | 'preview' | 'gacha';

export interface EmblemEventFlags {
  isFirstBlood?: boolean;
  comboStreak?: number;
}

const RANK_EMBLEM_IDS: readonly EmblemId[] = [
  'rank-1-newbie',
  'rank-2-pupil',
  'rank-3-specialist',
  'rank-4-expert',
  'rank-5-cm',
  'rank-6-master',
  'rank-7-gm',
  'rank-8-lgm'
] as const;

export const EMBLEM_3D_URLS: Record<EmblemId, string> = {
  'rank-1-newbie': rank1NewbieUrl,
  'rank-2-pupil': rank2PupilUrl,
  'rank-3-specialist': rank3SpecialistUrl,
  'rank-4-expert': rank4ExpertUrl,
  'rank-5-cm': rank5CmUrl,
  'rank-6-master': rank6MasterUrl,
  'rank-7-gm': rank7GmUrl,
  'rank-8-lgm': rank8LgmUrl,
  'event-first-blood': eventFirstBloodUrl,
  'event-streak': eventStreakUrl,
  'event-checkpoint': eventCheckpointUrl,
  'event-arena-win': eventArenaWinUrl
};

const EMBLEM_ALT_LABELS: Record<EmblemId, string> = {
  'rank-1-newbie': 'Newbie Crest',
  'rank-2-pupil': 'Pupil Emblem',
  'rank-3-specialist': 'Specialist Relic',
  'rank-4-expert': 'Expert Aegis',
  'rank-5-cm': 'Candidate Master Astrolabe',
  'rank-6-master': 'Master Phoenix Crest',
  'rank-7-gm': 'Grandmaster Warlord Crest',
  'rank-8-lgm': 'Legendary Grandmaster Singularity Crest',
  'event-first-blood': 'First Blood Vanguard Emblem',
  'event-streak': 'Combo Streak Emblem',
  'event-checkpoint': 'Roadmap Checkpoint Trophy',
  'event-arena-win': 'Arena Victory Sovereign Crown'
};

export function getEmblemIdForEvent(
  rankOrder: number,
  eventType?: CutsceneEventType,
  flags?: EmblemEventFlags
): EmblemId {
  if (eventType === 'arena_win') {
    return 'event-arena-win';
  }
  if (eventType === 'checkpoint') {
    return 'event-checkpoint';
  }
  if (eventType !== 'gacha' && eventType !== 'theory') {
    if (flags?.isFirstBlood) {
      return 'event-first-blood';
    }
    if ((flags?.comboStreak ?? 0) >= 3) {
      return 'event-streak';
    }
  }

  const clampedRank = Math.max(1, Math.min(8, Math.round(Number(rankOrder) || 1)));
  return RANK_EMBLEM_IDS[clampedRank - 1];
}

export function getEmblem3DUrl(
  rankOrder: number,
  eventType?: CutsceneEventType,
  flags?: EmblemEventFlags
): string {
  const id = getEmblemIdForEvent(rankOrder, eventType, flags);
  return EMBLEM_3D_URLS[id];
}

export interface Emblem3DImgProps {
  rankOrder: number;
  eventType?: CutsceneEventType;
  flags?: { isFirstBlood?: boolean; comboStreak?: number };
  size?: number;
  alt?: string;
  className?: string;
  style?: React.CSSProperties;
}

export const Emblem3DImg: React.FC<Emblem3DImgProps> = ({
  rankOrder,
  eventType,
  flags,
  size = 64,
  alt,
  className,
  style
}) => {
  const emblemId = getEmblemIdForEvent(rankOrder, eventType, flags);
  const src = EMBLEM_3D_URLS[emblemId];
  const resolvedAlt = alt ?? EMBLEM_ALT_LABELS[emblemId];

  return React.createElement('img', {
    src,
    width: size,
    height: size,
    alt: resolvedAlt,
    className,
    draggable: false,
    decoding: 'async',
    'data-emblem-id': emblemId,
    style: {
      width: size,
      height: size,
      objectFit: 'contain',
      display: 'block',
      userSelect: 'none',
      pointerEvents: 'none',
      ...style
    }
  });
};
