import React from 'react';
import { Trophy, Lock } from 'lucide-react';

export interface CheckpointTrophy3DProps {
  unlocked: boolean;
  stageIndex: number;
  label?: string;
  size?: 'sm' | 'md';
}

/**
 * Pure GPU CSS 3D slow-rotating Checkpoint Trophy for Roadmap 9-stage journey map.
 * Golden/iridescent depth rings when unlocked; frosted clay silhouette when locked.
 * Automatically pauses rotation under reduced motion, Exam Focus mode, or data-ui-3d="off".
 */
export const CheckpointTrophy3D: React.FC<CheckpointTrophy3DProps> = ({
  unlocked,
  stageIndex,
  label,
  size = 'md',
}) => {
  const iconSize = size === 'sm' ? 16 : 22;
  const titleText = label
    ? `${label} (${unlocked ? 'Đã mở khóa' : 'Chưa mở khóa'})`
    : `Chặng ${stageIndex} (${unlocked ? 'Đã mở khóa' : 'Chưa mở khóa'})`;

  return (
    <div
      className={`trophy3d-wrap size-${size} ${unlocked ? 'is-unlocked' : 'is-locked'}`}
      title={titleText}
      aria-label={titleText}
      data-testid={`checkpoint-trophy-3d-${stageIndex}`}
    >
      <div className="trophy3d-spin">
        <div className="trophy3d-ring" aria-hidden="true" />
        <div className="trophy3d-core">
          {unlocked ? <Trophy size={iconSize} strokeWidth={2.2} /> : <Lock size={iconSize - 2} strokeWidth={2} />}
        </div>
      </div>
      <span className="trophy3d-stage-num">{stageIndex}</span>
    </div>
  );
};

export default CheckpointTrophy3D;
