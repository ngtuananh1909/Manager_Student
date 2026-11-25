import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  X,
  BookOpen,
  ShieldCheck,
  ListChecks,
  ArrowRight,
  Cpu,
  AlertTriangle,
  Check,
  FilePlus2,
  Compass,
} from 'lucide-react';
import { useTheme, isReducedMotionActive } from '../../context/ThemeContext';

gsap.registerPlugin(useGSAP);

export interface StressTestGuideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  problemCode?: string;
  inputFile?: string;
  outputFile?: string;
}

const EDGE_CASE_CHECKLIST: ReadonlyArray<{
  id: string;
  title: string;
  idea: string;
  why: string;
}> = [
  {
    id: 'n1',
    title: '1. Biên nhỏ nhất (N = 1, M = 0, xâu 1 ký tự)',
    idea: 'Sinh kích thước tối thiểu được phép trong ràng buộc đề bài.',
    why: 'Dễ phát hiện lỗi truy cập ngoài mảng a[1], chia cho (N - 1) = 0, hoặc thiếu xử lý trường hợp cơ sở.',
  },
  {
    id: 'alleq',
    title: '2. Toàn bộ phần tử bằng nhau',
    idea: 'Cho toàn bộ mảng nhận cùng một hằng số c (ví dụ c = 0 hoặc c = 7).',
    why: 'Kiểm tra ranh giới dấu `<` vs `<=` trong hai con trỏ, chặt nhị phân, sắp xếp và tham lam.',
  },
  {
    id: 'sorted',
    title: '3. Dãy đã tăng dần hoặc giảm dần sẵn',
    idea: 'Kiểm tra cả chiều đơn điệu tăng lẫn đơn điệu giảm.',
    why: 'Thử trường hợp xấu nhất của stack đơn điệu, deque trượt và các giả định tham lam.',
  },
  {
    id: 'negative',
    title: '4. Số âm, số 0 và dấu đổi chiều liên tục',
    idea: 'Sinh giá trị nằm trong khoảng [-K, +K] bao gồm cả 0.',
    why: 'Khởi tạo đáp án bằng 0 thay vì -∞ sẽ sai ngay khi kết quả tối ưu thực sự mang dấu âm.',
  },
  {
    id: 'overflow',
    title: '5. Tràn kiểu int 32-bit (> 2 × 10⁹)',
    idea: 'Trộn một tỉ lệ test có giá trị gần biên 10⁹..2×10⁹ vào bộ sinh.',
    why: 'Phép nhân/cộng trên `int` bị tràn TRƯỚC khi gán vào `long long` nếu quên ép kiểu 64-bit.',
  },
  {
    id: 'tree-graph',
    title: '6. Cây đường thẳng / hình sao & Đồ thị thưa / dày',
    idea: 'Với cây: thử cả cây xích 1-2-...-N và cây sao tâm 1. Với đồ thị: thử cả ít cạnh (M = N - 1) và nhiều cạnh.',
    why: 'Cây xích thử chiều sâu DFS; cây sao thử đỉnh bậc O(N); đồ thị thưa/dày thử cạnh song song & liên thông.',
  },
];

export const StressTestGuideDrawer: React.FC<StressTestGuideDrawerProps> = ({
  isOpen,
  onClose,
  problemCode,
  inputFile,
  outputFile,
}) => {
  const { ui3dLevel } = useTheme();
  const [activeTab, setActiveTab] = useState<'workflow' | 'seed' | 'edge'>('workflow');
  const [checkedEdgeIds, setCheckedEdgeIds] = useState<Set<string>>(() => new Set());
  const drawerRef = useRef<HTMLDivElement | null>(null);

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
      if (!isOpen || !drawerRef.current) return;
      if (
        ui3dLevel === 'off' ||
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-exam-focus') === 'true'
      ) {
        return;
      }
      gsap.from(drawerRef.current, {
        autoAlpha: 0,
        x: 32,
        duration: 0.28,
        ease: 'power3.out',
        clearProps: 'transform,opacity,visibility',
      });
    },
    { scope: drawerRef, dependencies: [isOpen, ui3dLevel] }
  );

  if (!isOpen) return null;

  const toggleEdgeItem = (id: string) => {
    setCheckedEdgeIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const drawerNode = (
    <div
      className="stress-guide-backdrop"
      data-testid="stress-guide-drawer"
      role="dialog"
      aria-modal="true"
      aria-label="Hướng Dẫn Tư Duy Sinh Test & Đối Chứng (Stress-Test)"
      onClick={onClose}
    >
      <style>{`
        .stress-guide-backdrop {
          position: fixed;
          inset: 0;
          z-index: 1430;
          background: rgba(2, 6, 23, 0.68);
          backdrop-filter: blur(6px);
          display: flex;
          justify-content: flex-end;
        }
        .stress-guide-panel {
          width: min(740px, 96vw);
          height: 100vh;
          background: var(--bg-surface);
          border-left: 1.5px solid var(--border-medium);
          box-shadow: -20px 0 60px rgba(0, 0, 0, 0.5);
          display: flex;
          flex-direction: column;
          color: var(--text-main);
          overflow: hidden;
        }
        .stress-guide-body {
          flex: 1;
          padding: 18px 22px 26px;
          overflow-y: auto;
          overscroll-behavior: contain;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .stress-guide-press {
          transition: transform 150ms ease-out, border-color 160ms ease, background-color 160ms ease;
          -webkit-tap-highlight-color: transparent;
        }
        .stress-guide-press:not(:disabled):active {
          transform: scale(0.96);
        }
        @media (hover: hover) {
          .stress-guide-press:hover {
            border-color: var(--primary);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .stress-guide-press {
            transition: none !important;
            transform: none !important;
          }
        }
      `}</style>

      <div ref={drawerRef} className="stress-guide-panel" onClick={e => e.stopPropagation()}>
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'var(--primary-subtle)',
                border: '1px solid var(--border-medium)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-cyan)',
                flexShrink: 0,
              }}
            >
              <BookOpen size={19} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 900, color: 'var(--text-main)' }}>
                📖 Cẩm Nang Tự Viết Stress-Test & Đối Chứng
              </h3>
              <div
                style={{
                  fontSize: '0.75rem',
                  color: 'var(--text-secondary)',
                  marginTop: '2px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <span>Rèn kỹ năng tự lập trình trình sinh test & code trâu — không dùng code mẫu chèn sẵn.</span>
                {problemCode && (
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                    [{problemCode}]
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="stress-guide-press"
            aria-label="Đóng hướng dẫn sinh test"
            data-testid="stress-guide-close-btn"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: '1px solid var(--border-subtle)',
              borderRadius: '8px',
              color: 'var(--text-secondary)',
              padding: '6px',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* 3 Concept-Only Educational Tabs */}
        <div
          style={{
            padding: '10px 22px 0',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
            display: 'flex',
            gap: '6px',
            flexWrap: 'wrap',
          }}
        >
          {(
            [
              { id: 'workflow', label: '1. Tư duy & Quy trình 3 File Tự Viết', icon: FilePlus2 },
              { id: 'seed', label: '2. Quy tắc Seed & mt19937_64', icon: Compass },
              { id: 'edge', label: '3. Chiến lược Test Biên & Code Trâu', icon: ListChecks },
            ] as const
          ).map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`stress-guide-tab-${tab.id}`}
                className="stress-guide-press"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '8px 13px',
                  borderRadius: '8px 8px 0 0',
                  border: '1px solid var(--border-subtle)',
                  borderBottom: active ? '2px solid var(--primary)' : '1px solid transparent',
                  background: active ? 'var(--primary-subtle)' : 'transparent',
                  color: active ? 'var(--primary)' : 'var(--text-secondary)',
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Icon size={14} /> {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="stress-guide-body">
          {/* ── TAB 1: TƯ DUY & QUY TRÌNH 3 FILE TỰ VIẾT ── */}
          {activeTab === 'workflow' && (
            <>
              <div
                style={{
                  padding: '12px 15px',
                  borderRadius: '10px',
                  background: 'var(--primary-subtle)',
                  border: '1px solid var(--border-medium)',
                  fontSize: '0.79rem',
                  fontWeight: 700,
                  color: 'var(--text-main)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '9px',
                  lineHeight: 1.5,
                }}
              >
                <ShieldCheck size={18} color="var(--primary)" style={{ flexShrink: 0 }} />
                <span>
                  Trong phòng thi thật (HSG / OI / ICPC), bạn tự tạo và tự viết từng dòng mã của trình sinh test và code trâu. Hãy dùng cây Workspace để tạo file mới hoàn toàn trống và rèn thói quen đối chứng độc lập!
                </span>
              </div>

              {/* 3-File Self-Written Pipeline */}
              <div
                style={{
                  padding: '16px 18px',
                  borderRadius: '12px',
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-medium)',
                }}
              >
                <div
                  style={{
                    fontSize: '0.85rem',
                    fontWeight: 900,
                    color: 'var(--text-main)',
                    marginBottom: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                  }}
                >
                  <Cpu size={16} color="var(--accent-cyan)" /> Quy Trình Đối Chứng Với 3 File .cpp Tự Tạo
                </div>

                <div style={{ display: 'flex', alignItems: 'stretch', gap: '8px', flexWrap: 'wrap' }}>
                  {[
                    {
                      step: 'FILE 1 (★ CHÍNH)',
                      role: 'File bài làm tối ưu',
                      desc: 'Là file .cpp được gắn dấu ★ File Nộp Bài chính (ví dụ: solution.cpp hoặc mã bài). Đây là lời giải bạn muốn kiểm thử trước khi nộp.',
                      color: 'var(--primary)',
                    },
                    {
                      step: 'FILE 2 (TỰ TẠO)',
                      role: 'File code trâu đối chứng',
                      desc: 'Bấm "+ File mới" tạo 1 file .cpp trống (ví dụ: trau.cpp) và tự viết thuật toán vét cạn chậm nhưng chắc chắn đúng 100%.',
                      color: 'var(--accent-amber)',
                    },
                    {
                      step: 'FILE 3 (TỰ TẠO)',
                      role: 'File sinh test tự viết',
                      desc: 'Tạo thêm 1 file .cpp trống (ví dụ: sinhtest.cpp) đọc seed từ stdin và in bộ dữ liệu đầu vào hợp lệ ra stdout.',
                      color: 'var(--accent-emerald)',
                    },
                  ].map((node, idx, arr) => (
                    <React.Fragment key={node.step}>
                      <div
                        style={{
                          flex: '1 1 180px',
                          padding: '12px',
                          borderRadius: '10px',
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)',
                          borderTop: `3px solid ${node.color}`,
                        }}
                      >
                        <div style={{ fontSize: '0.67rem', fontWeight: 900, color: node.color, letterSpacing: '0.06em' }}>
                          {node.step}
                        </div>
                        <div style={{ fontSize: '0.82rem', fontWeight: 900, color: 'var(--text-main)', marginTop: '3px' }}>
                          {node.role}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '5px', lineHeight: 1.5 }}>
                          {node.desc}
                        </div>
                      </div>
                      {idx < arr.length - 1 && (
                        <div style={{ display: 'flex', alignItems: 'center', color: 'var(--text-muted)' }}>
                          <ArrowRight size={16} />
                        </div>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              {/* How to Run inside Stress Test Tab */}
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
                <div style={{ fontSize: '0.84rem', fontWeight: 900, color: 'var(--text-main)' }}>
                  Các Bước Chạy Đối Chứng Trong Tab Sinh Test
                </div>
                <ol style={{ margin: 0, paddingLeft: '20px', fontSize: '0.79rem', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                  <li>
                    Mở cây <strong style={{ color: 'var(--text-main)' }}>Workspace</strong>, tạo file trống cho trình sinh test và code trâu rồi tự viết hoàn chỉnh.
                  </li>
                  <li>
                    Chuyển sang tab <strong style={{ color: 'var(--text-main)' }}>Sinh Test (Stress Test)</strong>, dùng 3 ô chọn file để chỉ định đúng: <em>Bài làm chính</em>, <em>Code trâu</em> và <em>Trình sinh test</em>.
                  </li>
                  <li>
                    Chạy thử <strong style={{ color: 'var(--text-main)' }}>Xem thử 1 test (Preview Seed)</strong> trước để kiểm tra định dạng input bạn in ra có khớp đề bài hay không.
                  </li>
                  <li>
                    Chạy vòng lặp đối chứng (ví dụ 20–100 test). Khi thấy test làm lệch kết quả giữa lời giải chính và code trâu, hệ thống dừng ngay và giữ nguyên bộ input phản ví dụ để bạn tự debug!
                  </li>
                </ol>
              </div>
            </>
          )}

          {/* ── TAB 2: QUY TẮC SEED & MT19937_64 TRÊN WINDOWS ── */}
          {activeTab === 'seed' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {[
                {
                  badge: 'NGUYÊN TẮC 1 • SEED QUA STDIN',
                  title: 'Đọc số nguyên seed từ stdin (cin >> seed) — KHÔNG dùng time(0)',
                  body: 'Khi máy chấm chạy hàng chục test trong cùng một giây, lời gọi time(0) trả về cùng một mốc giây khiến mọi test bị trùng hệt nhau. Thay vào đó, trình điều phối sẽ truyền lần lượt một số nguyên seed riêng cho mỗi lượt chạy qua luồng chuẩn stdin; chương trình sinh test của bạn chỉ cần đọc biến seed đó để khởi tạo bộ sinh ngẫu nhiên và luôn tái lập được chính xác test lỗi khi nhập lại đúng seed.',
                  tone: 'var(--accent-cyan)',
                },
                {
                  badge: 'NGUYÊN TẮC 2 • WINDOWS MINGW',
                  title: 'Tránh rand() trên Windows MinGW — Dùng mt19937_64 & uniform_int_distribution',
                  body: 'Trên trình biên dịch Windows MinGW (g++), hằng số RAND_MAX chỉ bằng 32767 và phép chia lấy dư rand() % k còn bị lệch phân phối. Hãy sử dụng bộ sinh 64-bit chuẩn C++11/17 là mt19937_64 (khởi tạo bằng seed đọc được) kết hợp với uniform_int_distribution<long long>(l, r) để sinh số đều, không lệch và bao phủ trọn miền giá trị tới 10¹⁸.',
                  tone: 'var(--status-wa-text)',
                },
                {
                  badge: 'NGUYÊN TẮC 3 • KÍCH THƯỚC TEST NHỎ',
                  title: 'Giữ N nhỏ khi đối chứng để tìm phản ví dụ ngắn gọn nhất',
                  body: 'Mục tiêu của stress-test đối chứng với code trâu là TÌM LỖI LOGIC chứ không phải đo tốc độ chạy N = 10⁵. Hãy giới hạn N nhỏ (khoảng 1..15 hoặc 2..12 với cây/đồ thị) để vừa chạy được nhiều test trong thời gian ngắn, vừa có thể tự mô phỏng bằng tay ngay khi bắt được phản ví dụ.',
                  tone: 'var(--accent-emerald)',
                },
                {
                  badge: 'NGUYÊN TẮC 4 • FREOPEN VS STDIN',
                  title: `Phân tách rành mạch I/O${inputFile ? ` (${inputFile} / ${outputFile || 'OUT'})` : ''}`,
                  body: 'File sinh test luôn đọc seed từ luồng chuẩn stdin và in bộ test ra stdout (không gọi freopen trong file sinh test). Còn với file lời giải chính và file code trâu, bạn có thể dùng stdin/stdout thông thường hoặc freopen đúng tên tệp của đề — sandbox chấm bài sẽ tự động ánh xạ input/output cho cả hai cách.',
                  tone: 'var(--accent-purple)',
                },
              ].map(rule => (
                <div
                  key={rule.badge}
                  style={{
                    padding: '13px 15px',
                    borderRadius: '11px',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    borderLeft: `3.5px solid ${rule.tone}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '0.66rem',
                        fontWeight: 900,
                        padding: '2px 8px',
                        borderRadius: '999px',
                        background: 'var(--bg-surface)',
                        border: `1px solid ${rule.tone}`,
                        color: rule.tone,
                      }}
                    >
                      {rule.badge}
                    </span>
                    <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-main)' }}>
                      {rule.title}
                    </span>
                  </div>
                  <p style={{ margin: '7px 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.58 }}>
                    {rule.body}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* ── TAB 3: CHIẾN LƯỢC THIẾT KẾ TEST BIÊN & CODE TRÂU ── */}
          {activeTab === 'edge' && (
            <>
              <div
                style={{
                  padding: '15px 17px',
                  borderRadius: '12px',
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-medium)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div
                  style={{
                    fontSize: '0.86rem',
                    fontWeight: 900,
                    color: 'var(--text-main)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                  }}
                >
                  <AlertTriangle size={16} color="var(--accent-amber)" /> Nguyên Tắc Viết Code Trâu Đối Chứng Độc Lập
                </div>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.79rem', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                  <li>
                    <strong style={{ color: 'var(--text-main)' }}>Chính xác tuyệt đối hơn tốc độ:</strong> Ưu tiên vòng lặp vét cạn O(N²), O(N³), duyệt nhị phân O(2ᴺ) hoặc duyệt hoán vị O(N!) bám sát trực tiếp định nghĩa của đề bài.
                  </li>
                  <li>
                    <strong style={{ color: 'var(--text-main)' }}>Không tái sử dụng nhận xét/công thức đang nghi ngờ:</strong> Nếu code trâu và bài làm chính dùng chung một nhận xét tham lam sai, hai bên sẽ in cùng đáp án sai và bỏ lọt lỗi.
                  </li>
                  <li>
                    <strong style={{ color: 'var(--text-main)' }}>Chống tràn số chéo trong code trâu:</strong> Dùng kiểu 64-bit (`long long`) hoặc 128-bit (`__int128`) cho các phép tính trung gian để code trâu luôn là chuẩn đối chiếu tin cậy.
                  </li>
                  <li>
                    <strong style={{ color: 'var(--text-main)' }}>Đa dạng hóa phân phối bộ sinh:</strong> Đừng chỉ sinh một kiểu dữ liệu ngẫu nhiên đều; hãy chia nhánh theo seed để trộn cả test biên nhỏ, test đồng nhất, test đơn điệu và test giá trị cực đại.
                  </li>
                </ul>
              </div>

              {/* Interactive Self-Check Edge Case Strategy List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ fontSize: '0.86rem', fontWeight: 900, color: 'var(--text-main)' }}>
                    ✅ Danh Sách Chiến Lược Test Biên Cần Tự Kiểm Tra
                  </span>
                  <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--status-ac-text)' }}>
                    Đã rà soát: {checkedEdgeIds.size} / {EDGE_CASE_CHECKLIST.length}
                  </span>
                </div>

                {EDGE_CASE_CHECKLIST.map(item => {
                  const checked = checkedEdgeIds.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="stress-guide-press"
                      onClick={() => toggleEdgeItem(item.id)}
                      style={{
                        textAlign: 'left',
                        padding: '11px 14px',
                        borderRadius: '11px',
                        background: checked ? 'var(--status-ac-bg)' : 'var(--bg-surface-elevated)',
                        border: `1.5px solid ${checked ? 'var(--status-ac-border)' : 'var(--border-subtle)'}`,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '10px',
                        color: 'var(--text-main)',
                      }}
                    >
                      <span
                        style={{
                          marginTop: '2px',
                          width: '18px',
                          height: '18px',
                          borderRadius: '5px',
                          border: `1.5px solid ${checked ? 'var(--status-ac-border)' : 'var(--border-medium)'}`,
                          background: checked ? 'var(--accent-emerald)' : 'var(--bg-surface)',
                          color: '#ffffff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {checked && <Check size={12} />}
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.82rem', fontWeight: 800, color: checked ? 'var(--status-ac-text)' : 'var(--text-main)' }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--accent-cyan)', marginTop: '2px', fontWeight: 600 }}>
                          Cách thiết kế: {item.idea}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.48 }}>
                          {item.why}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return drawerNode;
  return createPortal(drawerNode, document.body);
};

export default StressTestGuideDrawer;
