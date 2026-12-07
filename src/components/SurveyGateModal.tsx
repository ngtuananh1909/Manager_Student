import React, { useEffect, useState } from 'react';
import { ClipboardList, ExternalLink, CheckCircle2, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const DEFAULT_SURVEY_URL =
  'https://docs.google.com/forms/d/1eV3Chbyb1lNYKzJMsEiIZjmgYMMM7cxp1fWHWWPye5k/viewform';
const SURVEY_STORAGE_PREFIX = 'ccj_mandatory_survey_done_v1_';
const CONFIRM_DELAY_SECONDS = 5;

function getSurveyStorageKey(userId: string): string {
  return `${SURVEY_STORAGE_PREFIX}${userId}`;
}

function isOfficialExamActive(): boolean {
  if (typeof document !== 'undefined' && document.documentElement.dataset.examFocus === 'true') {
    return true;
  }
  if (typeof window !== 'undefined') {
    const hash = window.location.hash || '';
    if (/^#\/contests\/[^/]+\/problem\/[^/]+/.test(hash)) {
      return true;
    }
  }
  return false;
}

export const SurveyGateModal: React.FC = () => {
  const { user, role } = useAuth();
  const [completed, setCompleted] = useState<boolean>(true);
  const [openedForm, setOpenedForm] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number>(0);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  const isStudentUser = Boolean(user?.id) && role === 'user';

  useEffect(() => {
    if (!isStudentUser || !user?.id) {
      setCompleted(true);
      setOpenedForm(false);
      setCountdown(0);
      return;
    }
    try {
      const done = localStorage.getItem(getSurveyStorageKey(user.id)) === '1';
      setCompleted(done);
      setOpenedForm(false);
      setCountdown(0);
    } catch {
      setCompleted(false);
    }
  }, [isStudentUser, user?.id]);

  useEffect(() => {
    if (!openedForm || countdown <= 0) return;
    const t = window.setTimeout(() => {
      setCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [openedForm, countdown]);

  if (!isStudentUser || completed || isOfficialExamActive()) {
    return null;
  }

  const handleOpenSurvey = () => {
    try {
      window.open(DEFAULT_SURVEY_URL, '_blank', 'noopener,noreferrer');
    } catch {}
    if (!openedForm) {
      setOpenedForm(true);
      setCountdown(CONFIRM_DELAY_SECONDS);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(DEFAULT_SURVEY_URL);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {}
  };

  const handleConfirmCompleted = () => {
    if (!openedForm || countdown > 0 || !user?.id) return;
    try {
      localStorage.setItem(getSurveyStorageKey(user.id), '1');
    } catch {}
    setCompleted(true);
  };

  const accent = 'var(--ccj-primary, var(--primary))';
  const accentLight = 'var(--primary-light, var(--ccj-primary, var(--primary)))';
  const canConfirm = openedForm && countdown === 0;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ccj-survey-gate-title"
      data-testid="survey-gate-modal"
      style={{
        zIndex: 9998,
        padding: '16px',
        backdropFilter: 'blur(8px)',
      }}
    >
      <div
        className="glass-panel animate-fade-in"
        style={{
          width: '100%',
          maxWidth: '520px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-medium)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-lg)',
          color: 'var(--text-main)',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              background: `color-mix(in oklab, ${accent} 16%, transparent)`,
              border: `1px solid color-mix(in oklab, ${accent} 34%, transparent)`,
              color: accentLight,
            }}
          >
            <ClipboardList size={22} />
          </div>
          <div style={{ flex: 1 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.7rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                padding: '2px 8px',
                borderRadius: '999px',
                background: `color-mix(in oklab, ${accent} 16%, transparent)`,
                color: accentLight,
                marginBottom: '6px',
              }}
            >
              <Lock size={11} /> Yêu cầu bắt buộc trước khi tiếp tục
            </div>
            <h2
              id="ccj-survey-gate-title"
              style={{ margin: 0, fontSize: '1.12rem', fontWeight: 700, color: 'var(--text-main)' }}
            >
              Khảo sát trải nghiệm ChauCaoJudge
            </h2>
            <p
              style={{
                margin: '6px 0 0',
                fontSize: '0.84rem',
                lineHeight: 1.55,
                color: 'var(--text-muted)',
              }}
            >
              Chào <strong style={{ color: 'var(--text-main)' }}>{user?.fullName || user?.username}</strong>, vui lòng
              dành 1 phút hoàn thành phiếu khảo sát Google Forms bên dưới để giúp hệ thống cải thiện tốt hơn. Sau khi mở
              và điền xong biểu mẫu, nhấn xác nhận để vào hệ thống.
            </p>
          </div>
        </div>

        <div
          style={{
            padding: '12px 14px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            fontSize: '0.8rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)', fontWeight: 600 }}>
            <span
              style={{
                width: '20px',
                height: '20px',
                borderRadius: '999px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.72rem',
                background: openedForm ? 'var(--accent-emerald)' : accent,
                color: '#fff',
                flexShrink: 0,
              }}
            >
              1
            </span>
            <span>Mở biểu mẫu Google Forms và điền đầy đủ câu hỏi</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: openedForm ? 'var(--text-main)' : 'var(--text-muted)', fontWeight: 600 }}>
            <span
              style={{
                width: '20px',
                height: '20px',
                borderRadius: '999px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.72rem',
                background: canConfirm ? 'var(--accent-emerald)' : 'var(--border-medium)',
                color: canConfirm ? '#fff' : 'var(--text-muted)',
                flexShrink: 0,
              }}
            >
              2
            </span>
            <span>Quay lại ứng dụng và nhấn nút xác nhận đã hoàn thành</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <button
            type="button"
            data-testid="btn-open-survey-form"
            className="btn btn-primary"
            onClick={handleOpenSurvey}
            style={{
              width: '100%',
              justifyContent: 'center',
              padding: '11px 16px',
              fontWeight: 700,
              gap: '8px',
            }}
          >
            <ExternalLink size={16} />
            <span>Mở Biểu Mẫu Khảo Sát (Google Forms)</span>
          </button>

          <button
            type="button"
            data-testid="btn-confirm-survey-done"
            className={`btn ${canConfirm ? 'btn-primary' : 'btn-outline'}`}
            disabled={!canConfirm}
            onClick={handleConfirmCompleted}
            style={{
              width: '100%',
              justifyContent: 'center',
              padding: '10px 16px',
              fontWeight: 600,
              gap: '8px',
              opacity: canConfirm ? 1 : 0.65,
            }}
          >
            <CheckCircle2 size={16} />
            <span>
              {!openedForm
                ? 'Vui lòng mở biểu mẫu khảo sát trước'
                : countdown > 0
                  ? `Đang chờ hoàn thành khảo sát (${countdown}s)...`
                  : 'Tôi đã hoàn thành khảo sát — Tiếp tục'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="btn btn-ghost btn-sm"
            style={{ alignSelf: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}
          >
            {copiedLink ? '✓ Đã sao chép đường dẫn Google Forms' : 'Không tự mở trình duyệt? Sao chép đường dẫn khảo sát'}
          </button>
        </div>
      </div>
    </div>
  );
};
