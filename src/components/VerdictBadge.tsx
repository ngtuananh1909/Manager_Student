import React from 'react';
import { Verdict } from '../types';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Hourglass,
  RefreshCw,
  Wrench,
  XCircle,
} from 'lucide-react';

interface Props {
  status: Verdict;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  animate?: boolean;
}

const SIZE_STYLES: Record<'sm' | 'md' | 'lg', { icon: number; fontSize: string; padding: string; gap: string }> = {
  sm: { icon: 12, fontSize: '11px', padding: '2px 6px', gap: '4px' },
  md: { icon: 14, fontSize: '12px', padding: '2px 8px', gap: '5px' },
  lg: { icon: 16, fontSize: '13px', padding: '4px 10px', gap: '6px' },
};

export const VerdictBadge: React.FC<Props> = ({
  status,
  size = 'md',
  showLabel = true,
  animate = false,
}) => {
  const sizeCfg = SIZE_STYLES[size];

  const getVerdictConfig = () => {
    switch (status) {
      case 'AC':
        return {
          label: 'AC · Đúng',
          title: 'Accepted (AC) — Đạt tất cả test',
          className: 'badge-ac',
          icon: <CheckCircle2 size={sizeCfg.icon} aria-hidden="true" />,
        };
      case 'WA':
        return {
          label: 'WA · Sai kết quả',
          title: 'Wrong Answer (WA) — Kết quả không khớp',
          className: 'badge-wa',
          icon: <XCircle size={sizeCfg.icon} aria-hidden="true" />,
        };
      case 'TLE':
        return {
          label: 'TLE · Quá thời gian',
          title: 'Time Limit Exceeded (TLE) — Vượt giới hạn thời gian',
          className: 'badge-tle',
          icon: <Clock size={sizeCfg.icon} aria-hidden="true" />,
        };
      case 'MLE':
        return {
          label: 'MLE · Quá bộ nhớ',
          title: 'Memory Limit Exceeded (MLE) — Vượt giới hạn bộ nhớ',
          className: 'badge-mle',
          icon: <Cpu size={sizeCfg.icon} aria-hidden="true" />,
        };
      case 'RE':
        return {
          label: 'RE · Lỗi thực thi',
          title: 'Runtime Error (RE) — Lỗi khi chạy chương trình',
          className: 'badge-re',
          icon: <AlertTriangle size={sizeCfg.icon} aria-hidden="true" />,
        };
      case 'CE':
        return {
          label: 'CE · Lỗi biên dịch',
          title: 'Compile Error (CE) — Không thể biên dịch C++',
          className: 'badge-ce',
          icon: <Wrench size={sizeCfg.icon} aria-hidden="true" />,
        };
      case 'COMPILING':
        return {
          label: 'COMPILING · Biên dịch...',
          title: 'Đang biên dịch mã nguồn',
          className: 'badge-judging',
          icon: <RefreshCw size={sizeCfg.icon} className="animate-spin" aria-hidden="true" />,
        };
      case 'JUDGING':
        return {
          label: 'JUDGING · Đang chấm...',
          title: 'Đang chấm bài trên hệ thống',
          className: 'badge-judging',
          icon: <RefreshCw size={sizeCfg.icon} className="animate-spin" aria-hidden="true" />,
        };
      case 'QUEUED':
        return {
          label: 'QUEUED · Đang chờ',
          title: 'Đang chờ trong hàng đợi chấm',
          className: 'badge-queued',
          icon: <Hourglass size={sizeCfg.icon} aria-hidden="true" />,
        };
      default:
        return {
          label: 'QUEUED · Đang chờ',
          title: 'Đang chờ trong hàng đợi chấm',
          className: 'badge-ce',
          icon: <AlertCircle size={sizeCfg.icon} aria-hidden="true" />,
        };
    }
  };

  const config = getVerdictConfig();
  const feedbackClass = animate
    ? status === 'AC'
      ? ' verdict-feedback-ac'
      : status === 'WA' || status === 'CE' || status === 'RE'
        ? ' verdict-feedback-fail'
        : ''
    : '';

  return (
    <span
      className={`badge ${config.className}${feedbackClass}`}
      title={config.title}
      aria-label={config.title}
      style={{
        fontVariantNumeric: 'tabular-nums',
        fontSize: sizeCfg.fontSize,
        padding: sizeCfg.padding,
        gap: sizeCfg.gap,
      }}
    >
      {config.icon}
      {showLabel && <span>{config.label}</span>}
    </span>
  );
};
