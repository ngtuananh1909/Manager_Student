import React from 'react';
import { Moon, Sun, Sparkles, Palette, SlidersHorizontal } from 'lucide-react';
import { AppTheme, useTheme } from '../context/ThemeContext';

interface ThemeSwitcherProps {
  variant?: 'segmented' | 'compact' | 'sidebar';
  expanded?: boolean;
  className?: string;
  showStudioTrigger?: boolean;
}

const THEME_OPTIONS: ReadonlyArray<{
  id: AppTheme;
  label: string;
  shortLabel: string;
  title: string;
}> = [
  {
    id: 'dark',
    label: 'Tối',
    shortLabel: 'Tối',
    title: 'Giao diện Tối (Dark Mode)',
  },
  {
    id: 'light',
    label: 'Sáng',
    shortLabel: 'Sáng',
    title: 'Giao diện Sáng (Light Mode)',
  },
  {
    id: 'cozy',
    label: 'Pastel Bento',
    shortLabel: 'Pastel',
    title: 'Giao diện Cozy Pastel Bento & Sticker',
  },
  {
    id: 'custom',
    label: 'Custom',
    shortLabel: 'Custom',
    title: 'Giao diện Tùy Chỉnh (Custom Theme)',
  },
];

function renderThemeIcon(id: AppTheme, size = 14) {
  if (id === 'dark') return <Moon size={size} className="theme-opt-icon icon-dark" />;
  if (id === 'light') return <Sun size={size} className="theme-opt-icon icon-light" />;
  if (id === 'cozy') return <Sparkles size={size} className="theme-opt-icon icon-cozy" />;
  return <Palette size={size} className="theme-opt-icon icon-custom" />;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  variant = 'segmented',
  expanded = true,
  className = '',
  showStudioTrigger,
}) => {
  const shouldShowStudio = showStudioTrigger ?? (variant !== 'segmented');
  const { theme, setTheme, cycleTheme, openThemeStudio, isCustomThemeAllowed } = useTheme();

  const lockedTooltip = 'Giáo viên đang tạm khóa Custom Theme cho học sinh';

  if (variant === 'sidebar' && !expanded) {
    const currentOpt = THEME_OPTIONS.find((o) => o.id === theme) || THEME_OPTIONS[0];
    const nextIndex = (THEME_OPTIONS.findIndex((o) => o.id === theme) + 1) % THEME_OPTIONS.length;
    const nextOpt = THEME_OPTIONS[nextIndex];

    return (
      <>
        <button
          type="button"
          onClick={(e) => cycleTheme({ clientX: e.clientX, clientY: e.clientY })}
          className={`rail-item theme-rail-cycle-btn theme-state-${theme} ${className}`.trim()}
          title={`Đang dùng: ${currentOpt.title} — Bấm để chuyển sang ${nextOpt.label}`}
          aria-label={`Đổi giao diện (hiện tại: ${currentOpt.label})`}
        >
          {renderThemeIcon(theme, 17)}
        </button>
        {shouldShowStudio && (
          <button
            type="button"
            onClick={() => openThemeStudio('personal')}
            className="rail-item"
            title={isCustomThemeAllowed ? 'Mở Custom Theme Studio' : lockedTooltip}
            aria-label="Mở Custom Theme Studio"
          >
            <SlidersHorizontal size={16} />
          </button>
        )}
      </>
    );
  }

  if (variant === 'sidebar' && expanded) {
    return (
      <div className={`theme-switcher-wrap-sidebar ${className}`.trim()}>
        <div
          className="theme-switcher theme-switcher-sidebar theme-switcher-4col"
          role="radiogroup"
          aria-label="Chọn giao diện"
        >
          {THEME_OPTIONS.map((opt) => {
            const isActive = theme === opt.id;
            const isLocked = opt.id === 'custom' && !isCustomThemeAllowed;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={isActive}
                disabled={isLocked}
                title={isLocked ? lockedTooltip : opt.title}
                onClick={(e) => {
                  if (isLocked) return;
                  setTheme(opt.id, { clientX: e.clientX, clientY: e.clientY });
                }}
                className={`theme-switcher-btn theme-opt-${opt.id} ${isActive ? 'active' : ''}`}
              >
                {renderThemeIcon(opt.id, 12)}
                <span>{opt.shortLabel}</span>
              </button>
            );
          })}
        </div>
        {shouldShowStudio && (
          <button
            type="button"
            className="theme-studio-trigger-btn sidebar-full"
            onClick={() => openThemeStudio('personal')}
            title={isCustomThemeAllowed ? 'Mở Custom Theme Studio để tùy chỉnh màu sắc' : lockedTooltip}
          >
            <Palette size={13} />
            <span>Tùy chỉnh giao diện</span>
          </button>
        )}
      </div>
    );
  }

  const isCompact = variant === 'compact';

  return (
    <div className={`theme-switcher-wrap ${className}`.trim()}>
      <div
        className={`theme-switcher ${isCompact ? 'theme-switcher-compact' : 'theme-switcher-segmented'}`}
        role="radiogroup"
        aria-label="Chọn chủ đề giao diện"
      >
        {THEME_OPTIONS.map((opt) => {
          const isActive = theme === opt.id;
          const isLocked = opt.id === 'custom' && !isCustomThemeAllowed;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={isActive}
              disabled={isLocked}
              title={isLocked ? lockedTooltip : opt.title}
              aria-label={isLocked ? lockedTooltip : opt.title}
              onClick={(e) => {
                if (isLocked) return;
                setTheme(opt.id, { clientX: e.clientX, clientY: e.clientY });
              }}
              className={`theme-switcher-btn theme-opt-${opt.id} ${isActive ? 'active' : ''}`}
            >
              {renderThemeIcon(opt.id, isCompact ? 13 : 14)}
              <span className="theme-switcher-label">
                {isCompact ? opt.shortLabel : opt.label}
              </span>
            </button>
          );
        })}
      </div>

      {shouldShowStudio && (
        <button
          type="button"
          className="theme-studio-trigger-btn"
          onClick={() => openThemeStudio('personal')}
          title={isCustomThemeAllowed ? 'Mở Custom Theme Studio' : lockedTooltip}
          aria-label="Tùy chỉnh Custom Theme"
        >
          <Palette size={13} />
          <span>Tùy chỉnh</span>
        </button>
      )}
    </div>
  );
};

export default ThemeSwitcher;
