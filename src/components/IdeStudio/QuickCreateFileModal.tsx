import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, FilePlus2, Plus, X } from 'lucide-react';
import '../../styles/ide-studio.css';

export interface QuickCreateFileModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingFileNames: string[];
  allowedExtensions: readonly string[];
  defaultExtension?: string;
  projectLabel?: string;
  onCreateFile: (fileName: string) => { error?: string } | void;
}

const SAFE_FILENAME_RE = /^[A-Za-z0-9._-]+$/;

const QUICK_BLANK_PRESETS: ReadonlyArray<{ stem: string; ext: string; hint: string }> = [
  { stem: 'gen', ext: '.cpp', hint: 'File sinh test trắng' },
  { stem: 'brute', ext: '.cpp', hint: 'File code trâu trắng' },
  { stem: 'helper', ext: '.h', hint: 'Header C++ trắng' },
  { stem: 'test', ext: '.inp', hint: 'Dữ liệu vào (.inp)' },
  { stem: 'out', ext: '.out', hint: 'Kết quả ra (.out)' },
  { stem: 'notes', ext: '.md', hint: 'Ghi chú thuật toán (.md)' },
];

function normalizeExt(ext: string): string {
  const clean = ext.trim().toLowerCase();
  return clean.startsWith('.') ? clean : `.${clean}`;
}

function getSmartUniqueFileName(
  stem: string,
  ext: string,
  existingLowerSet: Set<string>
): string {
  const base = `${stem}${ext}`;
  if (!existingLowerSet.has(base.toLowerCase())) return base;
  for (let i = 2; i <= 99; i++) {
    const candidate = `${stem}${i}${ext}`;
    if (!existingLowerSet.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `${stem}_${Date.now().toString(36).slice(-3)}${ext}`;
}

export const QuickCreateFileModal: React.FC<QuickCreateFileModalProps> = ({
  isOpen,
  onClose,
  existingFileNames,
  allowedExtensions,
  defaultExtension = '.cpp',
  projectLabel,
  onCreateFile,
}) => {
  const normalizedAllowed = useMemo(() => {
    const list = allowedExtensions.map(normalizeExt);
    return Array.from(new Set(list));
  }, [allowedExtensions]);

  const initialExt = useMemo(() => {
    const def = normalizeExt(defaultExtension);
    if (normalizedAllowed.includes(def)) return def;
    return normalizedAllowed[0] || '.cpp';
  }, [defaultExtension, normalizedAllowed]);

  const [rawInput, setRawInput] = useState('');
  const [selectedExt, setSelectedExt] = useState<string>(initialExt);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Reset & auto-focus whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setRawInput('');
    setSelectedExt(initialExt);
    setSubmitError(null);
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [isOpen, initialExt]);

  // Escape key close
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  const existingLowerSet = useMemo(
    () => new Set(existingFileNames.map((n) => n.trim().toLowerCase())),
    [existingFileNames]
  );

  // Detect if the user explicitly typed a known extension (e.g. helper.h or data.inp)
  const explicitTypedExt = useMemo(() => {
    const trimmed = rawInput.trim().toLowerCase();
    const dot = trimmed.lastIndexOf('.');
    if (dot <= 0) return null;
    const ext = trimmed.slice(dot);
    return normalizedAllowed.includes(ext) ? ext : null;
  }, [rawInput, normalizedAllowed]);

  const activeChipExt = explicitTypedExt || selectedExt;

  // Compute resolved filename + instant validation feedback
  const resolution = useMemo(() => {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return {
        resolvedName: '',
        valid: false,
        error: null as string | null,
      };
    }

    if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..') || trimmed.includes(':')) {
      return {
        resolvedName: trimmed,
        valid: false,
        error: 'Tên tệp không được chứa đường dẫn hoặc ký tự đặc biệt (/, \\, :, ..).',
      };
    }

    if (trimmed.startsWith('.')) {
      return {
        resolvedName: trimmed,
        valid: false,
        error: 'Tên tệp không được bắt đầu bằng dấu chấm.',
      };
    }

    // If user typed a dot + unknown extension, flag clearly instead of silently appending .cpp
    const dot = trimmed.lastIndexOf('.');
    let finalName = trimmed;
    if (dot > 0) {
      const typedExt = trimmed.slice(dot).toLowerCase();
      if (!normalizedAllowed.includes(typedExt)) {
        return {
          resolvedName: trimmed,
          valid: false,
          error: `Đuôi "${typedExt}" không nằm trong danh sách cho phép (${normalizedAllowed.join(', ')}).`,
        };
      }
      finalName = `${trimmed.slice(0, dot)}${typedExt}`;
    } else {
      finalName = `${trimmed}${selectedExt}`;
    }

    if (finalName.length > 64) {
      return {
        resolvedName: finalName,
        valid: false,
        error: 'Tên tệp tối đa 64 ký tự.',
      };
    }

    if (!SAFE_FILENAME_RE.test(finalName)) {
      return {
        resolvedName: finalName,
        valid: false,
        error: 'Chỉ dùng chữ cái không dấu, số, gạch dưới (_), gạch ngang (-) hoặc dấu chấm.',
      };
    }

    if (existingLowerSet.has(finalName.toLowerCase())) {
      return {
        resolvedName: finalName,
        valid: false,
        error: `Tệp "${finalName}" đã tồn tại — hãy chọn tên khác.`,
      };
    }

    return {
      resolvedName: finalName,
      valid: true,
      error: null as string | null,
    };
  }, [rawInput, selectedExt, normalizedAllowed, existingLowerSet]);

  const quickPresets = useMemo(() => {
    return QUICK_BLANK_PRESETS.filter((p) => normalizedAllowed.includes(p.ext)).map((p) => ({
      ...p,
      uniqueName: getSmartUniqueFileName(p.stem, p.ext, existingLowerSet),
    }));
  }, [normalizedAllowed, existingLowerSet]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleSelectExtChip = (ext: string) => {
    setSelectedExt(ext);
    setSubmitError(null);
    const trimmed = rawInput.trim();
    const dot = trimmed.lastIndexOf('.');
    if (dot > 0) {
      const typedExt = trimmed.slice(dot).toLowerCase();
      if (normalizedAllowed.includes(typedExt)) {
        setRawInput(`${trimmed.slice(0, dot)}${ext}`);
      }
    }
    inputRef.current?.focus();
  };

  const handleSubmitName = (targetName: string) => {
    const res = onCreateFile(targetName);
    if (res && res.error) {
      setSubmitError(res.error);
      return;
    }
    onClose();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolution.valid || !resolution.resolvedName) return;
    handleSubmitName(resolution.resolvedName);
  };

  const activeError = submitError || resolution.error;

  return createPortal(
    <div
      className="ide-quickfile-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="ide-quickfile-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ide-quickfile-heading"
        data-testid="quick-create-file-modal"
      >
        {/* Header */}
        <div className="ide-quickfile-header">
          <div className="ide-quickfile-title-wrap">
            <span className="ide-quickfile-icon" aria-hidden="true">
              <FilePlus2 size={17} />
            </span>
            <div>
              <h3 id="ide-quickfile-heading" className="ide-quickfile-title">
                Tạo tệp trắng mới{projectLabel ? ` · ${projectLabel}` : ''}
              </h3>
              <div className="ide-quickfile-subtitle">
                Chỉ cần gõ tên (vd: gen, test1) rồi nhấn Enter — 100% tệp trống, không code mẫu
              </div>
            </div>
          </div>

          <button
            type="button"
            className="ide-quickfile-close"
            aria-label="Đóng hộp thoại tạo tệp"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleFormSubmit}>
          <div className="ide-quickfile-body">
            {/* Name input */}
            <div className="ide-quickfile-input-wrap">
              <label htmlFor="ide-quickfile-name-input" className="ide-quickfile-label">
                Tên tệp mới
              </label>
              <input
                ref={inputRef}
                id="ide-quickfile-name-input"
                type="text"
                data-testid="input-quick-file-name"
                className="ide-quickfile-input"
                placeholder={`vd: gen, helper, test1 (tự gắn đuôi ${selectedExt})`}
                value={rawInput}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => {
                  setRawInput(e.target.value);
                  if (submitError) setSubmitError(null);
                }}
              />
            </div>

            {/* Extension Chips Row */}
            <div className="ide-quickfile-input-wrap">
              <span className="ide-quickfile-label">Chọn loại tệp (tự gắn đuôi)</span>
              <div className="ide-quickfile-ext-row" role="group" aria-label="Đuôi tệp mở rộng">
                {normalizedAllowed.map((ext) => {
                  const extKey = ext.replace(/^\./, '');
                  const active = activeChipExt === ext;
                  return (
                    <button
                      key={ext}
                      type="button"
                      data-testid={`ext-chip-${extKey}`}
                      aria-pressed={active}
                      className={`ide-quickfile-ext-chip ${active ? 'is-active' : ''}`}
                      onClick={() => handleSelectExtChip(ext)}
                    >
                      {ext}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Preview Pill */}
            <div
              data-testid="quick-file-preview"
              className={`ide-quickfile-preview ${
                activeError ? 'is-error' : resolution.valid ? 'is-valid' : ''
              }`}
            >
              {activeError ? (
                <>
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{activeError}</span>
                </>
              ) : resolution.valid ? (
                <>
                  <CheckCircle2 size={15} style={{ flexShrink: 0 }} />
                  <span>
                    📄 Sẽ tạo tệp trắng:{' '}
                    <span className="ide-quickfile-preview-code">{resolution.resolvedName}</span>
                  </span>
                </>
              ) : (
                <span>
                  📄 Gõ tên tệp bất kỳ (không cần gõ đuôi) hoặc bấm nhanh một tệp trắng bên dưới.
                </span>
              )}
            </div>

            {/* 1-Click Blank Quick-Create Chips */}
            <div className="ide-quickfile-presets-box">
              <span className="ide-quickfile-label">Tạo nhanh tệp trắng (1 chạm):</span>
              <div className="ide-quickfile-presets-row">
                {quickPresets.map((preset) => (
                  <button
                    key={`${preset.stem}${preset.ext}`}
                    type="button"
                    data-testid={`quick-blank-chip-${preset.stem}-${preset.ext.replace(/^\./, '')}`}
                    title={`${preset.hint} — tạo ngay tệp trống ${preset.uniqueName}`}
                    className="ide-quickfile-preset-chip"
                    onClick={() => handleSubmitName(preset.uniqueName)}
                  >
                    <Plus size={12} />
                    <span>{preset.uniqueName}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="ide-quickfile-footer">
            <button type="button" className="ide-quickfile-btn-cancel" onClick={onClose}>
              Hủy
            </button>
            <button
              type="submit"
              data-testid="btn-confirm-quick-create-file"
              className="ide-quickfile-btn-confirm"
              disabled={!resolution.valid}
            >
              <FilePlus2 size={14} />
              <span>Tạo tệp trắng (Enter)</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default QuickCreateFileModal;
