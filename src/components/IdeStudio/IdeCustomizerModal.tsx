import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  X,
  Check,
  RotateCcw,
  ShieldCheck,
  Palette,
  Layout,
  Sliders,
  Code2,
  Minus,
  Plus,
  Sidebar,
  PanelBottom,
  WrapText,
  Map as MapIcon,
  Wrench,
} from 'lucide-react';
import { useTheme, isReducedMotionActive } from '../../context/ThemeContext';
import {
  IdeSkinId,
  IdeLayoutMode,
  IdeWorkspaceViewMode,
  IdeColorSchemeId,
  IdeQuickActionsConfig,
  IdeStudioSettings,
  IDE_SKIN_PRESETS,
  IDE_LAYOUT_OPTIONS,
  IDE_COLOR_SCHEME_OPTIONS,
} from './ideStudioConfig';

gsap.registerPlugin(useGSAP);

export interface IdeCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: IdeStudioSettings;
  onChange: (next: IdeStudioSettings) => void;
  onSelectSkin: (skin: IdeSkinId) => void;
  onResetDefaults: () => void;
  editorFontSize: number;
  onChangeFontSize: (delta: number) => void;
  wordWrap: 'on' | 'off';
  onToggleWordWrap: () => void;
  showMinimap: boolean;
  onToggleMinimap: () => void;
}

const QUICK_ACTION_TOGGLES: ReadonlyArray<{
  key: keyof IdeQuickActionsConfig;
  label: string;
  hint: string;
}> = [
  { key: 'cpTemplate', label: 'Mẫu CP', hint: 'Chèn nhanh khung code C++17 / Fast I/O' },
  { key: 'freopen', label: '+ freopen', hint: 'Bật/tắt tự động chèn freopen tệp .INP/.OUT' },
  { key: 'stressTest', label: 'Sinh Test', hint: 'Mở bàn làm việc Stress Test (gen + brute)' },
  { key: 'stressGuide', label: 'Hướng dẫn Sinh Test', hint: 'Cẩm nang 7 mẫu gen.cpp chuẩn HSG/OI' },
  { key: 'externalIde', label: 'IDE Ngoài', hint: 'Đồng bộ tệp với VS Code / Sublime bên ngoài' },
];

function LayoutWireframe({ mode, active }: { mode: IdeLayoutMode; active: boolean }) {
  const accent = active ? 'var(--primary)' : 'var(--border-medium)';
  const blockBg = active ? 'var(--primary-subtle)' : 'var(--bg-app)';
  if (mode === 'split-bottom') {
    return (
      <div
        aria-hidden="true"
        style={{
          width: '100%',
          height: '58px',
          borderRadius: '8px',
          border: `1px solid ${accent}`,
          background: 'var(--bg-surface)',
          padding: '5px',
          display: 'grid',
          gridTemplateColumns: '0.32fr 1.68fr',
          gap: '4px',
        }}
      >
        <div style={{ borderRadius: '4px', background: 'var(--bg-surface-elevated)', border: `1px solid ${accent}` }} />
        <div style={{ display: 'grid', gridTemplateRows: '1.55fr 0.95fr', gap: '4px' }}>
          <div style={{ borderRadius: '4px', background: blockBg, border: `1px solid ${accent}` }} />
          <div style={{ borderRadius: '4px', background: 'var(--bg-surface-elevated)', border: `1px dashed ${accent}` }} />
        </div>
      </div>
    );
  }
  if (mode === 'sublime-3col') {
    return (
      <div
        aria-hidden="true"
        style={{
          width: '100%',
          height: '58px',
          borderRadius: '8px',
          border: `1px solid ${accent}`,
          background: 'var(--bg-surface)',
          padding: '5px',
          display: 'grid',
          gridTemplateColumns: '0.35fr 1.45fr 1fr',
          gap: '4px',
        }}
      >
        <div style={{ borderRadius: '4px', background: 'var(--bg-surface-elevated)', border: `1px solid ${accent}` }} />
        <div style={{ borderRadius: '4px', background: blockBg, border: `1px solid ${accent}` }} />
        <div style={{ display: 'grid', gridTemplateRows: '1fr 1fr', gap: '4px' }}>
          <div style={{ borderRadius: '4px', background: 'var(--bg-surface-elevated)', border: `1px solid ${accent}` }} />
          <div style={{ borderRadius: '4px', background: 'var(--bg-surface-elevated)', border: `1px dashed ${accent}` }} />
        </div>
      </div>
    );
  }
  return (
    <div
      aria-hidden="true"
      style={{
        width: '100%',
        height: '58px',
        borderRadius: '8px',
        border: `1px solid ${accent}`,
        background: 'var(--bg-surface)',
        padding: '5px',
        display: 'grid',
        gridTemplateRows: '2fr 0.55fr',
        gap: '4px',
      }}
    >
      <div style={{ borderRadius: '4px', background: blockBg, border: `1px solid ${accent}` }} />
      <div style={{ borderRadius: '4px', background: 'var(--bg-surface-elevated)', border: `1px dashed ${accent}` }} />
    </div>
  );
}

export const IdeCustomizerModal: React.FC<IdeCustomizerModalProps> = ({
  isOpen,
  onClose,
  settings,
  onChange,
  onSelectSkin,
  onResetDefaults,
  editorFontSize,
  onChangeFontSize,
  wordWrap,
  onToggleWordWrap,
  showMinimap,
  onToggleMinimap,
}) => {
  const { ui3dLevel } = useTheme();
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useGSAP(
    () => {
      if (!isOpen || !panelRef.current) return;
      if (
        ui3dLevel === 'off' ||
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-exam-focus') === 'true'
      ) {
        return;
      }
      gsap.from(panelRef.current, {
        autoAlpha: 0,
        scale: 0.98,
        y: 10,
        duration: 0.24,
        ease: 'power2.out',
        clearProps: 'transform,opacity,visibility',
      });
    },
    { scope: panelRef, dependencies: [isOpen, ui3dLevel] }
  );

  if (!isOpen) return null;

  const updateQuickAction = (key: keyof IdeQuickActionsConfig) => {
    onChange({
      ...settings,
      showQuickActions: {
        ...settings.showQuickActions,
        [key]: !settings.showQuickActions[key],
      },
    });
  };

  const modalNode = (
    <div
      className="ide-customizer-backdrop"
      data-testid="ide-customizer-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Tùy biến giao diện IDE nội bộ"
      onClick={onClose}
    >
      <style>{`
        .ide-customizer-backdrop {
          position: fixed;
          inset: 0;
          z-index: 1420;
          background: rgba(2, 6, 23, 0.72);
          backdrop-filter: blur(8px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
        }
        .ide-customizer-panel {
          width: 100%;
          max-width: 920px;
          max-height: 90vh;
          border-radius: 18px;
          background: var(--bg-surface);
          border: 1.5px solid var(--border-medium);
          box-shadow: 0 28px 72px rgba(0, 0, 0, 0.55);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          color: var(--text-main);
        }
        .ide-customizer-body {
          padding: 20px 24px;
          overflow-y: auto;
          overscroll-behavior: contain;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        .ide-cust-card {
          border-radius: 12px;
          border: 1.5px solid var(--border-subtle);
          background: var(--bg-surface-elevated);
          padding: 12px 14px;
          text-align: left;
          cursor: pointer;
          color: var(--text-main);
          transition: transform 150ms ease-out, border-color 160ms ease, box-shadow 160ms ease;
          -webkit-tap-highlight-color: transparent;
        }
        .ide-cust-card.is-selected {
          border-color: var(--primary);
          box-shadow: 0 0 0 1px var(--primary), 0 8px 22px rgba(99, 102, 241, 0.18);
          background: var(--primary-subtle);
        }
        .ide-cust-card:not(:disabled):active,
        .ide-cust-press:not(:disabled):active {
          transform: scale(0.96);
          transition: transform 150ms ease-out;
        }
        @media (hover: hover) {
          .ide-cust-card:hover {
            border-color: var(--primary);
            transform: translateY(-2px);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .ide-cust-card,
          .ide-cust-card:hover {
            transition: border-color 150ms ease !important;
            transform: none !important;
          }
        }
      `}</style>

      <div ref={panelRef} className="ide-customizer-panel" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div
          style={{
            padding: '15px 22px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'var(--primary-subtle)',
                border: '1px solid var(--border-medium)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--primary)',
              }}
            >
              <Sliders size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900, color: 'var(--text-main)' }}>
                Tùy Biến Pro IDE Studio Nội Bộ
              </h3>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                Chọn phong cách Sublime Text CP, Code::Blocks, Dev-C++ hoặc ChauCao Modern — lưu tự động cho riêng bạn.
              </div>
            </div>
          </div>

          <button
            type="button"
            className="ide-cust-press"
            aria-label="Đóng tùy biến IDE"
            data-testid="ide-customizer-close-btn"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: '1px solid var(--border-subtle)',
              borderRadius: '8px',
              color: 'var(--text-secondary)',
              padding: '6px',
              cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="ide-customizer-body">
          {/* Anti-Cheat Safe Highlight Banner */}
          <div
            data-testid="ide-customizer-anticheat-banner"
            style={{
              padding: '11px 15px',
              borderRadius: '10px',
              background: 'var(--status-ac-bg)',
              border: '1.5px solid var(--status-ac-border)',
              color: 'var(--status-ac-text)',
              fontSize: '0.8rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '9px',
              lineHeight: 1.45,
            }}
          >
            <ShieldCheck size={18} style={{ flexShrink: 0 }} />
            <span>
              🛡️ Tất cả chế độ IDE chạy 100% bên trong ứng dụng — KHÔNG thoát cửa sổ, KHÔNG kích hoạt cảnh báo chống gian lận.
            </span>
          </div>

          {/* 1. 4 Visual Skin Preset Cards */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
              <Code2 size={16} color="var(--primary)" />
              <span style={{ fontSize: '0.86rem', fontWeight: 900, color: 'var(--text-main)' }}>
                1. Chọn Phong Cách IDE (Skin Presets)
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
              {IDE_SKIN_PRESETS.map(preset => {
                const selected = settings.skin === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`ide-skin-card-${preset.id}`}
                    className={`ide-cust-card ${selected ? 'is-selected' : ''}`}
                    onClick={() => onSelectSkin(preset.id)}
                  >
                    {/* Mini Live IDE Color Preview Bar */}
                    <div
                      style={{
                        borderRadius: '8px',
                        overflow: 'hidden',
                        border: '1px solid var(--border-medium)',
                        marginBottom: '10px',
                      }}
                    >
                      <div
                        style={{
                          height: '14px',
                          padding: '0 6px',
                          background: preset.chrome.toolbarBg,
                          borderBottom: `1px solid ${preset.chrome.toolbarBorder}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <div style={{ display: 'flex', gap: '3px' }}>
                          {preset.chrome.previewSwatches.map(hex => (
                            <span
                              key={hex}
                              style={{ width: '5px', height: '5px', borderRadius: '50%', background: hex }}
                            />
                          ))}
                        </div>
                        <span
                          style={{
                            fontSize: '0.55rem',
                            fontWeight: 800,
                            color: preset.chrome.toolbarText,
                            opacity: 0.8,
                          }}
                        >
                          {preset.shortName}
                        </span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '22% 78%', height: '30px' }}>
                        <div
                          style={{
                            background: preset.chrome.sidebarBg,
                            borderRight: `1px solid ${preset.chrome.toolbarBorder}`,
                            padding: '4px 3px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '3px',
                          }}
                        >
                          <div style={{ height: '3px', borderRadius: '2px', background: preset.chrome.accent, opacity: 0.9 }} />
                          <div style={{ height: '3px', borderRadius: '2px', background: preset.chrome.sidebarText, opacity: 0.35 }} />
                        </div>
                        <div
                          style={{
                            background: preset.chrome.editorBg,
                            padding: '5px 7px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                          }}
                        >
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <span style={{ width: '24%', height: '4px', borderRadius: '2px', background: preset.chrome.previewSwatches[0] }} />
                            <span style={{ width: '36%', height: '4px', borderRadius: '2px', background: preset.chrome.previewSwatches[1] }} />
                          </div>
                          <div style={{ display: 'flex', gap: '4px', paddingLeft: '8px' }}>
                            <span style={{ width: '28%', height: '4px', borderRadius: '2px', background: preset.chrome.previewSwatches[2] }} />
                            <span style={{ width: '32%', height: '4px', borderRadius: '2px', background: preset.chrome.previewSwatches[3] }} />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <span style={{ fontSize: '0.84rem', fontWeight: 900, color: 'var(--text-main)' }}>
                        {preset.name}
                      </span>
                      {selected && (
                        <span
                          style={{
                            width: '18px',
                            height: '18px',
                            borderRadius: '50%',
                            background: 'var(--primary)',
                            color: '#ffffff',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <Check size={11} />
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.38 }}>
                      {preset.tagline}
                    </div>
                    <div
                      style={{
                        marginTop: '7px',
                        fontSize: '0.67rem',
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 700,
                        color: 'var(--accent-cyan)',
                      }}
                    >
                      {preset.shortcuts.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. 3 Layout Selector Cards */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
              <Layout size={16} color="var(--accent-cyan)" />
              <span style={{ fontSize: '0.86rem', fontWeight: 900, color: 'var(--text-main)' }}>
                2. Bố Cục Vùng Làm Việc (Workspace Layout)
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
              {IDE_LAYOUT_OPTIONS.map(opt => {
                const active = settings.layout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`ide-layout-${opt.id}`}
                    className={`ide-cust-card ${active ? 'is-selected' : ''}`}
                    onClick={() => onChange({ ...settings, layout: opt.id })}
                  >
                    <LayoutWireframe mode={opt.id} active={active} />
                    <div style={{ fontSize: '0.8rem', fontWeight: 900, marginTop: '8px', color: 'var(--text-main)' }}>
                      {opt.label}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.38 }}>
                      {opt.description}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Default Full-Viewport Startup View Mode */}
            <div
              style={{
                marginTop: '10px',
                padding: '10px 13px',
                borderRadius: '10px',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <div>
                <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  Chế độ mặc định khi vào phòng code (Full-Viewport IDE)
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                  Chuyển nhanh bất kỳ lúc nào bằng Alt+1 (Đọc Đề), Alt+2 (Full IDE), Alt+3 (Chia Đôi), Alt+Q (Xem Nhanh Đề).
                </div>
              </div>
              <div style={{ display: 'inline-flex', gap: '5px', flexWrap: 'wrap' }}>
                {(
                  [
                    { id: 'full-ide', label: '💻 Full IDE (Alt+2)' },
                    { id: 'split', label: '◫ Chia Đôi (Alt+3)' },
                    { id: 'statement', label: '📄 Đọc Đề (Alt+1)' },
                  ] as const
                ).map(vm => {
                  const selectedVm = (settings.defaultViewMode || 'full-ide') === vm.id;
                  return (
                    <button
                      key={vm.id}
                      type="button"
                      data-testid={`ide-default-view-${vm.id}`}
                      className={`btn btn-sm ide-cust-press ${selectedVm ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() =>
                        onChange({
                          ...settings,
                          defaultViewMode: vm.id as IdeWorkspaceViewMode,
                        })
                      }
                      style={{ padding: '4px 10px', fontSize: '0.72rem', fontWeight: 800 }}
                    >
                      {vm.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. Syntax Color Scheme Selector */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
              <Palette size={16} color="var(--accent-purple)" />
              <span style={{ fontSize: '0.86rem', fontWeight: 900, color: 'var(--text-main)' }}>
                3. Bảng Màu Cú Pháp Monaco (Syntax Color Scheme)
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: '8px' }}>
              {IDE_COLOR_SCHEME_OPTIONS.map(scheme => {
                const active = settings.colorScheme === scheme.id;
                return (
                  <button
                    key={scheme.id}
                    type="button"
                    data-testid={`ide-scheme-${scheme.id}`}
                    className={`ide-cust-card ${active ? 'is-selected' : ''}`}
                    onClick={() => onChange({ ...settings, colorScheme: scheme.id as IdeColorSchemeId })}
                    style={{ padding: '9px 11px' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-main)' }}>
                        {scheme.label}
                      </span>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          padding: '3px 5px',
                          borderRadius: '6px',
                          background: scheme.editorBg,
                          border: '1px solid var(--border-medium)',
                          flexShrink: 0,
                        }}
                      >
                        {scheme.swatches.map(hex => (
                          <span key={hex} style={{ width: '6px', height: '6px', borderRadius: '50%', background: hex }} />
                        ))}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '4px', lineHeight: 1.35 }}>
                      {scheme.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Editor & Workspace Feature Toggles + Quick Toolbar Customization */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '14px' }}>
            {/* Left: Editor & Chrome Toggles */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: '12px',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ fontSize: '0.82rem', fontWeight: 900, color: 'var(--text-main)' }}>
                4. Tiện Ích Editor & Khung IDE
              </div>

              {/* Font Size + Tab Size */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Cỡ chữ Code</span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm ide-cust-press"
                    aria-label="Giảm cỡ chữ"
                    onClick={() => onChangeFontSize(-1)}
                    style={{ padding: '4px 8px' }}
                  >
                    <Minus size={13} />
                  </button>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: '0.82rem', minWidth: '38px', textAlign: 'center' }}>
                    {editorFontSize}px
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm ide-cust-press"
                    aria-label="Tăng cỡ chữ"
                    onClick={() => onChangeFontSize(1)}
                    style={{ padding: '4px 8px' }}
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Độ rộng thụt lề (Tab)</span>
                <div style={{ display: 'inline-flex', gap: '4px' }}>
                  {([2, 4] as const).map(sz => (
                    <button
                      key={sz}
                      type="button"
                      className={`btn btn-sm ide-cust-press ${settings.tabSize === sz ? 'btn-primary' : 'btn-outline'}`}
                      data-testid={`ide-tabsize-${sz}`}
                      onClick={() => onChange({ ...settings, tabSize: sz })}
                      style={{ padding: '3px 11px', fontSize: '0.74rem', fontWeight: 800 }}
                    >
                      {sz} spaces
                    </button>
                  ))}
                </div>
              </div>

              {/* Checkboxes */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', paddingTop: '4px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.77rem', fontWeight: 700, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.showSidebar}
                    onChange={() => onChange({ ...settings, showSidebar: !settings.showSidebar })}
                  />
                  <Sidebar size={13} /> Cây file Sidebar
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.77rem', fontWeight: 700, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.showStatusBar}
                    onChange={() => onChange({ ...settings, showStatusBar: !settings.showStatusBar })}
                  />
                  <PanelBottom size={13} /> Thanh trạng thái
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.77rem', fontWeight: 700, cursor: 'pointer' }}>
                  <input type="checkbox" checked={wordWrap === 'on'} onChange={onToggleWordWrap} />
                  <WrapText size={13} /> Word Wrap
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.77rem', fontWeight: 700, cursor: 'pointer' }}>
                  <input type="checkbox" checked={showMinimap} onChange={onToggleMinimap} />
                  <MapIcon size={13} /> Minimap
                </label>

                <label
                  style={{
                    gridColumn: '1 / -1',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                    fontSize: '0.77rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    paddingTop: '2px',
                  }}
                  title="Tắt để gõ code hoàn toàn thủ công, không hiện popup gợi ý hay tự điền snippet"
                >
                  <input
                    type="checkbox"
                    data-testid="ide-toggle-code-completion"
                    checked={settings.codeCompletion !== false}
                    onChange={() =>
                      onChange({ ...settings, codeCompletion: settings.codeCompletion === false })
                    }
                  />
                  <Code2 size={13} /> Gợi ý code tự động (Code Completion)
                </label>
              </div>
            </div>

            {/* Right: Toolbar Quick Actions Visibility */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: '12px',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ fontSize: '0.82rem', fontWeight: 900, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Wrench size={14} color="var(--accent-amber)" /> 5. Nút Hiển Thị Trên Thanh Công Cụ
              </div>
              {QUICK_ACTION_TOGGLES.map(qa => (
                <label
                  key={qa.key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '5px 8px',
                    borderRadius: '8px',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-main)' }}>{qa.label}</div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{qa.hint}</div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid={`ide-qa-toggle-${qa.key}`}
                    checked={settings.showQuickActions[qa.key]}
                    onChange={() => updateQuickAction(qa.key)}
                  />
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '13px 22px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <button
            type="button"
            className="btn btn-outline btn-sm ide-cust-press"
            data-testid="ide-customizer-reset-btn"
            onClick={onResetDefaults}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
          >
            <RotateCcw size={13} /> Khôi phục mặc định
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm ide-cust-press"
            onClick={onClose}
            style={{ padding: '7px 18px', fontWeight: 800 }}
          >
            Áp dụng & Đóng
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalNode;
  return createPortal(modalNode, document.body);
};

export default IdeCustomizerModal;
