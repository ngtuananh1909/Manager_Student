import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Upload, Sparkles, X, Check, RotateCcw, Lock, ZoomIn, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { UserAvatar3D, AvatarPresetSvg } from './UserAvatar3D';
import { AVATAR_PRESETS, CosmeticsConfig } from '../types/cosmetics';

export interface AvatarPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CANVAS_SIZE = 256;

export const AvatarPickerModal: React.FC<AvatarPickerModalProps> = ({ isOpen, onClose }) => {
  const { user, role } = useAuth();
  const { serverUrl } = useNetwork();
  const isHost = role === 'host';

  const [tab, setTab] = useState<'presets' | 'upload'>('presets');
  const [selectedPreset, setSelectedPreset] = useState<string>(
    user?.avatarUrl?.startsWith('preset:') ? user.avatarUrl : AVATAR_PRESETS[0].id
  );
  const [allowAvatarUpload, setAllowAvatarUpload] = useState<boolean>(true);

  // Upload & interactive square crop/zoom/pan state
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(0);
  const [exportedDataUrl, setExportedDataUrl] = useState<string | null>(null);
  const [exportedMime, setExportedMime] = useState<'image/webp' | 'image/jpeg'>('image/webp');
  const [exportedKb, setExportedKb] = useState<number>(0);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const equippedFrame = (user as any)?.equippedCosmetics?.avatar_frame || null;

  // Fetch cosmetics config so we enforce allowAvatarUpload cleanly for students
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (user?.avatarUrl?.startsWith('preset:')) {
      setSelectedPreset(user.avatarUrl);
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch(`${serverUrl}/api/cosmetics/catalog`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          const cfg: Partial<CosmeticsConfig> | undefined = data?.config;
          if (typeof cfg?.allowAvatarUpload === 'boolean') {
            setAllowAvatarUpload(cfg.allowAvatarUpload);
          }
        }
      } catch {
        // Offline / fallback keeps default
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, serverUrl, user?.avatarUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Draw square center-cropped 256x256 avatar with zoom + pan and export compressed WebP/JPEG
  const renderCroppedCanvas = useCallback(() => {
    const img = sourceImg;
    const canvas = previewCanvasRef.current;
    if (!img || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = CANVAS_SIZE;
    canvas.height = CANVAS_SIZE;
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    const minSide = Math.min(img.naturalWidth, img.naturalHeight);
    const cropSize = minSide / zoom;
    const maxOffsetX = Math.max(0, (img.naturalWidth - cropSize) / 2);
    const maxOffsetY = Math.max(0, (img.naturalHeight - cropSize) / 2);
    const sx = (img.naturalWidth - cropSize) / 2 + panX * maxOffsetX;
    const sy = (img.naturalHeight - cropSize) / 2 + panY * maxOffsetY;

    ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, CANVAS_SIZE, CANVAS_SIZE);

    let dataUrl = canvas.toDataURL('image/webp', 0.82);
    let mime: 'image/webp' | 'image/jpeg' = 'image/webp';
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      mime = 'image/jpeg';
    }
    const base64Len = dataUrl.split(',')[1]?.length || 0;
    const approxBytes = Math.round((base64Len * 3) / 4);
    setExportedDataUrl(dataUrl);
    setExportedMime(mime);
    setExportedKb(Number((approxBytes / 1024).toFixed(1)));
  }, [sourceImg, zoom, panX, panY]);

  useEffect(() => {
    if (tab === 'upload' && sourceImg) {
      renderCroppedCanvas();
    }
  }, [tab, sourceImg, renderCroppedCanvas]);

  if (!isOpen) return null;

  const canUpload = isHost || allowAvatarUpload;
  const livePreviewUrl =
    tab === 'upload'
      ? exportedDataUrl || user?.avatarUrl || selectedPreset
      : selectedPreset;

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setErrorMsg(null);
    if (!file) return;

    const isAllowedMime = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
    const isAllowedExtFallback = !file.type && /\.(jpe?g|jfif|png|webp)$/i.test(file.name);
    if (!isAllowedMime && !isAllowedExtFallback) {
      setErrorMsg('Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP (không hỗ trợ SVG/GIF).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ảnh gốc quá lớn (vui lòng chọn ảnh dưới 5 MB).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setSourceImg(img);
        setZoom(1);
        setPanX(0);
        setPanY(0);
      };
      img.onerror = () => setErrorMsg('Không thể đọc dữ liệu hình ảnh này.');
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      let body: Record<string, unknown>;
      if (tab === 'upload') {
        if (!canUpload) {
          setErrorMsg('Giáo viên đang tạm khóa tính năng tải ảnh đại diện cho học sinh.');
          setSaving(false);
          return;
        }
        if (!exportedDataUrl) {
          setErrorMsg('Vui lòng chọn một tệp ảnh trước khi lưu.');
          setSaving(false);
          return;
        }
        const rawBase64 = exportedDataUrl.split(',')[1] || '';
        body = { type: 'upload', dataBase64: rawBase64, mimeType: exportedMime };
      } else {
        body = { type: 'preset', presetId: selectedPreset };
      }

      const res = await apiFetch(`${serverUrl}/api/profile/avatar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json?.error || `Không thể lưu Avatar (HTTP ${res.status}).`);
        setSaving(false);
        return;
      }

      // Immediately propagate local update across Sidebar/Leaderboard/Transcript
      window.dispatchEvent(
        new CustomEvent('schooljudge:profile-cosmetics-updated', {
          detail: {
            userId: user?.id,
            avatarUrl: json.avatarUrl ?? (tab === 'presets' ? selectedPreset : null),
            equipped: json.equipped || (user as any)?.equippedCosmetics,
          },
        })
      );
      setSaving(false);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Lỗi kết nối máy chủ khi lưu Avatar.');
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch(`${serverUrl}/api/profile/avatar`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json?.error || `Không thể đặt lại Avatar (HTTP ${res.status}).`);
        setSaving(false);
        return;
      }
      window.dispatchEvent(
        new CustomEvent('schooljudge:profile-cosmetics-updated', {
          detail: {
            userId: user?.id,
            avatarUrl: null,
            equipped: json.equipped || (user as any)?.equippedCosmetics,
          },
        })
      );
      setSaving(false);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Lỗi kết nối máy chủ.');
      setSaving(false);
    }
  };

  return (
    <div
      className="avatar-picker-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Đổi Avatar và Khung Codeforces"
      data-testid="avatar-picker-modal"
      onClick={onClose}
    >
      <div className="avatar-picker-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 20px',
            borderBottom: '1px solid var(--border-color)',
            background: 'var(--bg-surface-elevated)',
          }}
        >
          <div>
            <div style={{ fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-main)' }}>
              Đổi Ảnh Đại Diện & Xem Khung 3D
            </div>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
              Ảnh được nén 256×256px siêu nhẹ và hiển thị trực tiếp trên BXH, Đấu trường & Học bạ
            </div>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-xs"
            onClick={onClose}
            aria-label="Đóng hộp thoại Avatar"
            style={{ padding: '6px' }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Live Preview Banner with User's Equipped 3D Frame */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              padding: '14px 18px',
              borderRadius: '14px',
              background: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-subtle)',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <UserAvatar3D
                avatarUrl={livePreviewUrl}
                frameId={equippedFrame}
                name={user?.fullName || user?.username}
                serverUrl={serverUrl}
                size="xl"
              />
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)' }}>
                  XEM TRƯỚC VỚI KHUNG ĐANG TRANG BỊ
                </div>
                <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '2px' }}>
                  {user?.fullName || user?.username}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {tab === 'upload' && exportedDataUrl
                    ? `Ảnh nén 256×256px (${exportedMime === 'image/webp' ? 'WebP' : 'JPEG'}) • ~${exportedKb} KB`
                    : tab === 'upload' && user?.avatarUrl && !user.avatarUrl.startsWith('preset:')
                    ? 'Ảnh đại diện đã tải lên hiện tại'
                    : `Bộ Preset Offline: ${AVATAR_PRESETS.find((p) => p.id === selectedPreset)?.label || 'Mặc định'}`}
                </div>
              </div>
            </div>

            <div className="theme-studio-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'presets'}
                className={`theme-studio-tab-btn ${tab === 'presets' ? 'active' : ''}`}
                onClick={() => setTab('presets')}
              >
                <Sparkles size={13} /> 12 Preset Offline
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'upload'}
                className={`theme-studio-tab-btn ${tab === 'upload' ? 'active' : ''}`}
                onClick={() => setTab('upload')}
              >
                <Upload size={13} /> Tải Ảnh Lên
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="theme-studio-banner error">
              <AlertTriangle size={15} />
              <span>{errorMsg}</span>
            </div>
          )}

          {tab === 'presets' ? (
            <div className="avatar-preset-grid" data-testid="avatar-preset-grid">
              {AVATAR_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`avatar-preset-btn ${selectedPreset === preset.id ? 'active' : ''}`}
                  onClick={() => setSelectedPreset(preset.id)}
                >
                  <div style={{ width: 52, height: 52, borderRadius: '50%', overflow: 'hidden', border: '2px solid var(--border-medium)' }}>
                    <AvatarPresetSvg presetId={preset.id} />
                  </div>
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {!canUpload ? (
                <div className="theme-studio-banner warning">
                  <Lock size={15} />
                  <span>
                    Giáo viên đang tạm tắt tính năng tải ảnh đại diện cho học sinh. Bạn vẫn có thể chọn 12 Preset SVG Offline!
                  </span>
                </div>
              ) : (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileSelected}
                    style={{ display: 'none' }}
                  />
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '14px 16px',
                      borderRadius: '12px',
                      border: '1.5px dashed var(--border-strong)',
                      background: 'var(--bg-surface-elevated)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)' }}>
                        Chọn ảnh chân dung vuông (JPG, PNG, WebP)
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        Tự động căn giữa, thu phóng 256×256px (~15–30 KB) & kiểm tra an toàn định dạng trên máy chủ
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => fileInputRef.current?.click()}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Upload size={14} /> Chọn ảnh từ máy
                    </button>
                  </div>

                  {/* Interactive Square Crop + Zoom + Pan Controls */}
                  <div style={{ display: sourceImg ? 'grid' : 'none', gridTemplateColumns: '140px 1fr', gap: '16px', alignItems: 'center', padding: '12px', borderRadius: '12px', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)' }}>
                    <canvas
                      ref={previewCanvasRef}
                      width={CANVAS_SIZE}
                      height={CANVAS_SIZE}
                      style={{ width: 128, height: 128, borderRadius: '50%', border: '2px solid var(--primary)', display: 'block', margin: '0 auto' }}
                    />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><ZoomIn size={13} /> Thu phóng ({zoom.toFixed(2)}x)</span>
                        <input
                          type="range"
                          min={1}
                          max={2.5}
                          step={0.05}
                          value={zoom}
                          onChange={(e) => setZoom(Number(e.target.value))}
                          style={{ width: '58%' }}
                        />
                      </label>
                      <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span>Căn ngang ({Math.round(panX * 100)}%)</span>
                        <input
                          type="range"
                          min={-1}
                          max={1}
                          step={0.05}
                          value={panX}
                          onChange={(e) => setPanX(Number(e.target.value))}
                          style={{ width: '58%' }}
                        />
                      </label>
                      <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span>Căn dọc ({Math.round(panY * 100)}%)</span>
                        <input
                          type="range"
                          min={-1}
                          max={1}
                          step={0.05}
                          value={panY}
                          onChange={(e) => setPanY(Number(e.target.value))}
                          style={{ width: '58%' }}
                        />
                      </label>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            padding: '12px 20px',
            borderTop: '1px solid var(--border-color)',
            background: 'var(--bg-surface-elevated)',
          }}
        >
          <button
            type="button"
            className="btn btn-outline btn-xs"
            onClick={handleResetDefault}
            disabled={saving}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            <RotateCcw size={13} /> Đặt lại mặc định
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={onClose} disabled={saving}>
              Hủy
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSave}
              disabled={saving || (tab === 'upload' && (!canUpload || !exportedDataUrl))}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
            >
              <Check size={14} /> {saving ? 'Đang lưu...' : 'Lưu Avatar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AvatarPickerModal;
