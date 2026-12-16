import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Crown,
  Search,
  X,
  Flame,
  Award,
  Eye,
  EyeOff,
  Star,
  TrendingUp,
  Users,
  Pencil,
  Check,
  Code2,
  Trophy,
  Sparkles,
  Medal,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useNetwork } from '../../context/NetworkContext';
import { useAuth } from '../../context/AuthContext';
import { getRatingTier } from '../../lib/rating';
import { UserAvatar3D } from '../../components/UserAvatar3D';
import { HallOfFamePodiumStage, type HallOfFameChampion } from './LeaderboardView';
import '../../styles/hall-of-fame.css';

interface HofBadge {
  id: string;
  name: string;
  description?: string;
  icon: string;
  rarity: string;
  category?: string;
  points?: number;
  awardedAt?: string | null;
}

interface HofHonor {
  year: number;
  tier: 'gold' | 'silver' | 'bronze' | 'special';
  title: string;
  event: string;
}

interface HofEntry {
  userId: string;
  fullName: string;
  className?: string;
  avatarUrl?: string | null;
  equippedCosmetics?: Record<string, string | null> | null;
  rating: number;
  maxRating: number;
  contestsCount: number;
  solved: number;
  streak: number;
  points: number;
  podiums: number;
  bestRank: number | null;
  achievementsCount: number;
  honorsCount: number;
  topHonor: HofHonor | null;
  motto: string;
  showcase: HofBadge[];
}

interface HofMe {
  public: boolean;
  bio: string;
  motto: string;
  featuredBadgeIds: string[];
}

interface HofProfile extends HofEntry {
  globalRank: number;
  globalCount: number;
  bio: string;
  badges: HofBadge[];
  honors: HofHonor[];
  featuredBadgeIds: string[];
  ratingHistory: { contestTitle: string; rank: number | null; newRating: number; delta: number }[];
  isPublic: boolean;
  isMe: boolean;
}

type SortKey = 'rating' | 'honors' | 'badges' | 'solved' | 'streak';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'rating', label: 'Rating' },
  { key: 'honors', label: 'Giải thưởng' },
  { key: 'badges', label: 'Huy hiệu' },
  { key: 'solved', label: 'Bài đã giải' },
  { key: 'streak', label: 'Chuỗi ngày' },
];

const RARITY_COLOR: Record<string, string> = {
  COMMON: '#94a3b8',
  UNCOMMON: '#4ade80',
  RARE: '#38bdf8',
  EPIC: '#c084fc',
  LEGENDARY: '#fbbf24',
  MYTHIC: '#fb7185',
};
const RARITY_LABEL: Record<string, string> = {
  COMMON: 'Thường',
  UNCOMMON: 'Khá',
  RARE: 'Hiếm',
  EPIC: 'Sử thi',
  LEGENDARY: 'Huyền thoại',
  MYTHIC: 'Thần thoại',
};

const renderTierIcon = (tier: string, size = 16) => {
  if (tier === 'gold') return <Trophy size={size} style={{ color: '#f59e0b' }} />;
  if (tier === 'silver') return <Medal size={size} style={{ color: '#94a3b8' }} />;
  if (tier === 'bronze') return <Medal size={size} style={{ color: '#ea580c' }} />;
  return <Award size={size} style={{ color: 'var(--primary)' }} />;
};

const rarityColor = (r: string) => RARITY_COLOR[r] || RARITY_COLOR.COMMON;
const tierStyle = (rating: number) => ({ ['--hof-tier' as string]: getRatingTier(rating).color }) as React.CSSProperties;

const handleFoilMove = (e: React.MouseEvent<HTMLElement>) => {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const rx = (e.clientX - rect.left) / rect.width;
  const ry = (e.clientY - rect.top) / rect.height;
  el.style.setProperty('--foil-x', `${(rx * 100).toFixed(1)}%`);
  el.style.setProperty('--foil-y', `${(ry * 100).toFixed(1)}%`);
  el.style.setProperty('--tilt-x', `${((0.5 - ry) * 7).toFixed(2)}deg`);
  el.style.setProperty('--tilt-y', `${((rx - 0.5) * 9).toFixed(2)}deg`);
};

const handleFoilLeave = (e: React.MouseEvent<HTMLElement>) => {
  const el = e.currentTarget;
  el.style.setProperty('--foil-x', '50%');
  el.style.setProperty('--foil-y', '50%');
  el.style.setProperty('--tilt-x', '0deg');
  el.style.setProperty('--tilt-y', '0deg');
};

const RatingSparkline: React.FC<{ points: number[]; color: string }> = ({ points, color }) => {
  if (points.length < 2) {
    return (
      <div className="hof-spark" style={{ display: 'grid', placeItems: 'center', fontSize: 12.5, opacity: 0.6 }}>
        Chưa đủ dữ liệu kỳ thi để vẽ biểu đồ
      </div>
    );
  }
  const w = 600;
  const h = 92;
  const pad = 10;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(1, max - min);
  const xy = points.map((p, i) => [
    pad + (i * (w - pad * 2)) / (points.length - 1),
    h - pad - ((p - min) * (h - pad * 2)) / span,
  ]);
  const line = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${pad},${h - pad} ${line} ${w - pad},${h - pad}`;
  return (
    <svg className="hof-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label="Biểu đồ rating theo kỳ thi">
      <polygon points={area} fill={color} opacity="0.16" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {xy.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === xy.length - 1 ? 4.5 : 2.5} fill={color} />
      ))}
    </svg>
  );
};

const ProfileModal: React.FC<{
  userId: string;
  startEditing: boolean;
  serverUrl: string;
  onClose: () => void;
  onSaved: () => void;
}> = ({ userId, startEditing, serverUrl, onClose, onSaved }) => {
  const [profile, setProfile] = useState<HofProfile | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(startEditing);
  const [saving, setSaving] = useState(false);
  const [draftPublic, setDraftPublic] = useState(false);
  const [draftMotto, setDraftMotto] = useState('');
  const [draftBio, setDraftBio] = useState('');
  const [draftFeatured, setDraftFeatured] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch(`${serverUrl}/api/hall-of-fame/${encodeURIComponent(userId)}`);
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setError(data?.error || 'Không tải được hồ sơ.');
          return;
        }
        setProfile(data as HofProfile);
        setDraftPublic(!!data.isPublic);
        setDraftMotto(data.motto || '');
        setDraftBio(data.bio || '');
        setDraftFeatured(Array.isArray(data.featuredBadgeIds) ? data.featuredBadgeIds : []);
      } catch {
        if (!cancelled) setError('Không kết nối được máy chủ.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [serverUrl, userId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggleFeatured = (id: string) => {
    setDraftFeatured((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      return cur.length >= 6 ? cur : [...cur, id];
    });
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await apiFetch(`${serverUrl}/api/hall-of-fame/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          public: draftPublic,
          motto: draftMotto,
          bio: draftBio,
          featuredBadgeIds: draftFeatured,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Không lưu được.');
        return;
      }
      setProfile((p) =>
        p
          ? {
              ...p,
              isPublic: !!data.me.public,
              motto: data.me.motto,
              bio: data.me.bio,
              featuredBadgeIds: data.me.featuredBadgeIds,
            }
          : p
      );
      setEditing(false);
      onSaved();
    } catch {
      setError('Không kết nối được máy chủ.');
    } finally {
      setSaving(false);
    }
  };

  const tier = profile ? getRatingTier(profile.rating) : null;
  const sparkPoints = useMemo(
    () => (profile ? profile.ratingHistory.map((h) => Number(h.newRating)).filter((n) => Number.isFinite(n)) : []),
    [profile]
  );

  return (
    <div className="hof-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="hof-profile hof-foil-surface"
        role="dialog"
        aria-modal="true"
        aria-label="Hồ sơ thành tích"
        style={profile ? tierStyle(profile.rating) : undefined}
        onMouseMove={handleFoilMove}
        onMouseLeave={handleFoilLeave}
      >
        <div className="hof-profile-cover">
          <button type="button" className="hof-close" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        {!profile ? (
          <div className="hof-profile-body">
            {error ? <div className="hof-error">{error}</div> : <div className="hof-loading">Đang tải hồ sơ…</div>}
          </div>
        ) : (
          <>
            <div className="hof-profile-id">
              <UserAvatar3D
                avatarUrl={profile.avatarUrl}
                frameId={profile.equippedCosmetics?.avatar_frame}
                name={profile.fullName}
                serverUrl={serverUrl}
                size="xl"
              />
              <div style={{ paddingBottom: 6 }}>
                <h2 className="hof-profile-name">{profile.fullName}</h2>
                <div className="hof-profile-sub">
                  {profile.className || 'Chưa xếp lớp'} •{' '}
                  <b style={{ color: tier?.color }}>{tier?.nameVi}</b> • Hạng {profile.globalRank}/{profile.globalCount}
                </div>
              </div>
            </div>

            <div className="hof-profile-body">
              {error && <div className="hof-error">{error}</div>}

              {profile.isMe && !profile.isPublic && !editing && (
                <div className="hof-error" style={{ color: '#fde68a', background: 'rgba(245,196,81,0.12)', borderColor: 'rgba(245,196,81,0.4)' }}>
                  Hồ sơ của bạn đang riêng tư. Bật công khai để mọi người trong LAN xem được.
                </div>
              )}

              {editing ? (
                <div className="hof-edit-grid">
                  <div className="hof-toggle">
                    <span>
                      <b>Công khai hồ sơ trên Hall of Fame</b>
                      <br />
                      Mọi người trong mạng LAN sẽ thấy tên, lớp, rating và huy hiệu của bạn. Bạn có thể tắt bất cứ lúc nào.
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draftPublic}
                      aria-label="Công khai hồ sơ"
                      className="hof-switch"
                      onClick={() => setDraftPublic((v) => !v)}
                    />
                  </div>
                  <div className="hof-field">
                    <label htmlFor="hof-motto">
                      Câu châm ngôn <span className="hof-count">{draftMotto.length}/80</span>
                    </label>
                    <input id="hof-motto" value={draftMotto} maxLength={80} onChange={(e) => setDraftMotto(e.target.value)} placeholder="VD: Code mỗi ngày, AC mỗi tuần" />
                  </div>
                  <div className="hof-field">
                    <label htmlFor="hof-bio">
                      Giới thiệu <span className="hof-count">{draftBio.length}/200</span>
                    </label>
                    <textarea id="hof-bio" rows={3} value={draftBio} maxLength={200} onChange={(e) => setDraftBio(e.target.value)} placeholder="Vài dòng về hành trình lập trình của bạn…" />
                  </div>
                  <div>
                    <h3 className="hof-section-title">
                      <Star size={14} /> Huy hiệu trưng bày ({draftFeatured.length}/6)
                    </h3>
                    {profile.badges.length === 0 ? (
                      <p className="hof-bio">Bạn chưa có huy hiệu nào. Nộp bài và tham gia kỳ thi để mở khóa!</p>
                    ) : (
                      <div className="hof-badge-wall">
                        {profile.badges.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            className={`hof-badge ${draftFeatured.includes(b.id) ? 'is-featured' : ''}`}
                            style={{ ['--hof-rarity' as string]: rarityColor(b.rarity) } as React.CSSProperties}
                            onClick={() => toggleFeatured(b.id)}
                            aria-pressed={draftFeatured.includes(b.id)}
                          >
                            <span className="hof-badge-icon">{b.icon}</span>
                            <span className="hof-badge-name">{b.name}</span>
                            <span className="hof-badge-rarity">{RARITY_LABEL[b.rarity] || b.rarity}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                    <button type="button" className="hof-btn hof-btn-ghost" onClick={() => setEditing(false)} disabled={saving}>
                      Hủy
                    </button>
                    <button type="button" className="hof-btn hof-btn-gold" onClick={save} disabled={saving}>
                      <Check size={15} /> {saving ? 'Đang lưu…' : 'Lưu hồ sơ'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {profile.motto && <p className="hof-motto-big">“{profile.motto}”</p>}
                  {profile.bio && <p className="hof-bio">{profile.bio}</p>}

                  {profile.honors.length > 0 && (
                    <div>
                      <h3 className="hof-section-title"><Trophy size={14} /> Thành tích &amp; Giải thưởng</h3>
                      <div className="hof-honors">
                        {Array.from(new Set(profile.honors.map((h) => h.year))).map((year) => (
                          <div className="hof-year" key={year}>
                            <div className="hof-year-label">{year}</div>
                            <ul className="hof-honor-list">
                              {profile.honors
                                .filter((h) => h.year === year)
                                .map((h, i) => (
                                  <li key={`${year}-${i}`} className={`hof-honor tier-${h.tier}`}>
                                    <span className="hof-honor-medal" aria-hidden>{renderTierIcon(h.tier, 16)}</span>
                                    <span>
                                      <div className="hof-honor-title">{h.title}</div>
                                      <div className="hof-honor-event">{h.event}</div>
                                    </span>
                                  </li>
                                ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="hof-stat-grid">
                    <div className="hof-stat"><b style={{ color: tier?.color }}>{profile.rating}</b><span>Rating hiện tại</span></div>
                    <div className="hof-stat"><b>{profile.maxRating}</b><span>Rating cao nhất</span></div>
                    <div className="hof-stat"><b>{profile.solved}</b><span>Bài đã giải (AC)</span></div>
                    <div className="hof-stat"><b>{profile.contestsCount}</b><span>Kỳ thi tham gia</span></div>
                    <div className="hof-stat"><b>{profile.bestRank ? `#${profile.bestRank}` : '—'}</b><span>Hạng tốt nhất</span></div>
                    <div className="hof-stat"><b>{profile.podiums}</b><span>Lần lên bục</span></div>
                    <div className="hof-stat"><b>{profile.streak}</b><span>Chuỗi ngày</span></div>
                    <div className="hof-stat"><b>{profile.achievementsCount}</b><span>Huy hiệu</span></div>
                    <div className="hof-stat"><b>{profile.honors.length}</b><span>Giải thưởng</span></div>
                  </div>

                  <div>
                    <h3 className="hof-section-title"><TrendingUp size={14} /> Hành trình rating</h3>
                    <RatingSparkline points={sparkPoints} color={tier?.color || '#f5c451'} />
                  </div>

                  <div>
                    <h3 className="hof-section-title"><Award size={14} /> Bộ sưu tập huy hiệu</h3>
                    {profile.badges.length === 0 ? (
                      <p className="hof-bio">Chưa có huy hiệu nào.</p>
                    ) : (
                      <div className="hof-badge-wall">
                        {profile.badges.map((b) => (
                          <div
                            key={b.id}
                            className={`hof-badge ${profile.featuredBadgeIds.includes(b.id) ? 'is-featured' : ''} ${b.rarity === 'LEGENDARY' || b.rarity === 'MYTHIC' ? 'is-rare-glow' : ''}`}
                            style={{ ['--hof-rarity' as string]: rarityColor(b.rarity) } as React.CSSProperties}
                            title={b.description}
                          >
                            <span className="hof-badge-icon">{b.icon}</span>
                            <span className="hof-badge-name">{b.name}</span>
                            <span className="hof-badge-rarity">{RARITY_LABEL[b.rarity] || b.rarity}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {profile.isMe && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="button" className="hof-btn hof-btn-gold" onClick={() => setEditing(true)}>
                        <Pencil size={15} /> Chỉnh sửa hồ sơ
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export const HallOfFameView: React.FC = () => {
  const { serverUrl } = useNetwork();
  const { user, role } = useAuth();
  const [entries, setEntries] = useState<HofEntry[]>([]);
  const [me, setMe] = useState<HofMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('rating');
  const [open, setOpen] = useState<{ userId: string; edit: boolean } | null>(null);

  const isStudent = !!user?.id && role === 'user';

  const load = useCallback(async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/hall-of-fame`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Không tải được Hall of Fame.');
        return;
      }
      setEntries(Array.isArray(data.entries) ? data.entries : []);
      setMe(data.me || null);
      setError('');
    } catch {
      setError('Không kết nối được máy chủ.');
    } finally {
      setLoading(false);
    }
  }, [serverUrl]);

  useEffect(() => {
    void load();
  }, [load]);

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = entries.filter(
      (e) => !q || e.fullName.toLowerCase().includes(q) || (e.className || '').toLowerCase().includes(q)
    );
    const metric = (e: HofEntry) =>
      sort === 'honors' ? e.honorsCount : sort === 'badges' ? e.achievementsCount : sort === 'solved' ? e.solved : sort === 'streak' ? e.streak : e.rating;
    return [...list].sort((a, b) => metric(b) - metric(a) || b.rating - a.rating);
  }, [entries, query, sort]);

  const podium = sorted.slice(0, 3);
  const rest = query ? sorted : sorted.slice(3);
    const totalBadges = entries.reduce((s, e) => s + e.achievementsCount, 0);
  const topRating = entries.reduce((m, e) => Math.max(m, e.rating), 0);

  const metricLabel = (e: HofEntry) =>
    sort === 'honors' ? `${e.honorsCount} giải` : sort === 'badges' ? `${e.achievementsCount} huy hiệu` : sort === 'solved' ? `${e.solved} AC` : sort === 'streak' ? `${e.streak} ngày` : `${e.rating}`;

  return (
    <div className="hof-root">
      <section className="hof-hero" aria-labelledby="hof-title">
        <div className="hof-hero-top">
          <div>
            <div className="hof-eyebrow"><Crown size={15} /> ChauCaoJudge</div>
            <h1 className="hof-title" id="hof-title">Hall of <em>Fame</em></h1>
            <p className="hof-subtitle">
              Nơi vinh danh những học sinh xuất sắc nhất. Chia sẻ hồ sơ thành tích của bạn để cả lớp cùng truyền cảm hứng.
            </p>
          </div>
          <div className="hof-hero-stats">
            <div className="hof-hero-stat"><b>{entries.length}</b><span>Hồ sơ công khai</span></div>
            <div className="hof-hero-stat"><b>{topRating || '—'}</b><span>Rating cao nhất</span></div>
            <div className="hof-hero-stat"><b>{totalBadges}</b><span>Huy hiệu đã trao</span></div>
          </div>
        </div>

        {isStudent && me && (
          <div className={`hof-me-banner ${me.public ? 'is-on' : ''}`}>
            <p>
              {me.public ? (
                <>
                  <Eye size={15} style={{ verticalAlign: '-2px' }} /> Hồ sơ của bạn đang <b>công khai</b> trên Hall of Fame.
                </>
              ) : (
                <>
                  <EyeOff size={15} style={{ verticalAlign: '-2px' }} /> Hồ sơ của bạn đang <b>riêng tư</b>. Tham gia Hall of Fame để chia sẻ thành tích với mọi người!
                </>
              )}
            </p>
            <div className="hof-me-actions">
              <button type="button" className="hof-btn hof-btn-ghost" onClick={() => user?.id && setOpen({ userId: user.id, edit: false })}>
                Xem hồ sơ của tôi
              </button>
              <button type="button" className="hof-btn hof-btn-gold" onClick={() => user?.id && setOpen({ userId: user.id, edit: true })}>
                <Sparkles size={15} /> {me.public ? 'Chỉnh sửa' : 'Tham gia ngay'}
              </button>
            </div>
          </div>
        )}
      </section>

      {error && <div className="hof-error">{error}</div>}

      {loading ? (
        <div className="hof-loading">Đang tải Hall of Fame…</div>
      ) : entries.length === 0 ? (
        <div className="hof-empty">
          <div className="hof-empty-icon"><Trophy size={28} /></div>
          <b>Chưa có hồ sơ nào được công khai.</b>
          <p style={{ margin: '6px 0 0' }}>Hãy là người đầu tiên đặt tên mình lên Hall of Fame!</p>
        </div>
      ) : (
        <>
          <div className="hof-toolbar">
            <label className="hof-search">
              <Search size={16} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm theo tên hoặc lớp…"
                aria-label="Tìm hồ sơ"
              />
            </label>
            <div className="hof-sorts" role="group" aria-label="Sắp xếp theo">
              {SORTS.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={`hof-chip ${sort === s.key ? 'is-active' : ''}`}
                  aria-pressed={sort === s.key}
                  onClick={() => setSort(s.key)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {!query && podium.length > 0 && (
            <HallOfFamePodiumStage
              champions={podium.map((e, idx): HallOfFameChampion => ({
                rank: idx + 1,
                userId: e.userId,
                username: e.fullName,
                fullName: e.fullName,
                className: e.className,
                avatarUrl: e.avatarUrl ?? null,
                equippedCosmetics: e.equippedCosmetics ?? null,
                rating: e.rating,
                mode: 'rating',
                primaryMetricLabel: sort === 'rating' ? 'Rating Codeforces' : SORTS.find((x) => x.key === sort)?.label || 'Chỉ số',
                primaryMetricValue: metricLabel(e),
                secondaryMetricLabel: 'Giải thưởng',
                secondaryMetricValue: `${e.honorsCount} giải • ${e.achievementsCount} huy hiệu`,
                acOrContestCountLabel: 'Đã giải',
                acOrContestCountValue: `${e.solved} bài AC`,
                isMe: e.userId === user?.id,
              }))}
              serverUrl={serverUrl}
              onSelectChampion={(c) => setOpen({ userId: c.userId, edit: false })}
            />
          )}

          {rest.length === 0 && query ? (
            <div className="hof-empty">Không tìm thấy hồ sơ phù hợp.</div>
          ) : (
            <div className="hof-grid">
              {rest.map((e) => {
                const tier = getRatingTier(e.rating);
                return (
                  <button
                    key={e.userId}
                    type="button"
                    className="hof-card hof-foil-surface"
                    style={tierStyle(e.rating)}
                    onMouseMove={handleFoilMove}
                    onMouseLeave={handleFoilLeave}
                    onClick={() => setOpen({ userId: e.userId, edit: false })}
                  >
                    <div className="hof-card-head">
                      <UserAvatar3D
                        avatarUrl={e.avatarUrl}
                        frameId={e.equippedCosmetics?.avatar_frame}
                        name={e.fullName}
                        serverUrl={serverUrl}
                        size="md"
                      />
                      <div style={{ minWidth: 0 }}>
                        <div className="hof-card-name">
                          {e.fullName}
                          {e.userId === user?.id && <span className="hof-me-tag">Bạn</span>}
                        </div>
                        <div className="hof-card-class">{e.className || 'Chưa xếp lớp'}</div>
                      </div>
                    </div>
                    {e.topHonor ? (
                      <div className="hof-top-honor">
                        <span aria-hidden>{renderTierIcon(e.topHonor.tier, 16)}</span>
                        <span>{e.topHonor.title} — {e.topHonor.event} {e.topHonor.year}</span>
                      </div>
                    ) : (
                      <p className="hof-card-motto">{e.motto ? `“${e.motto}”` : '\u00A0'}</p>
                    )}
                    <div className="hof-card-foot">
                      <span className="hof-tier-chip">{tier.nameVi} • {e.rating}</span>
                      <span className="hof-badge-row">{e.showcase.map((b) => <span key={b.id} title={b.name}>{b.icon}</span>)}</span>
                    </div>
                    <div className="hof-card-stats">
                      <span><Code2 size={12} style={{ verticalAlign: '-2px' }} /> <b>{e.solved}</b> AC</span>
                      <span><Trophy size={12} style={{ verticalAlign: '-2px' }} /> <b>{e.contestsCount}</b> kỳ thi</span>
                      <span><Flame size={12} style={{ verticalAlign: '-2px' }} /> <b>{e.streak}</b></span>
                      <span><Users size={12} style={{ verticalAlign: '-2px' }} /> <b>{e.achievementsCount}</b></span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {open && (
        <ProfileModal
          key={`${open.userId}-${open.edit}`}
          userId={open.userId}
          startEditing={open.edit}
          serverUrl={serverUrl}
          onClose={() => setOpen(null)}
          onSaved={() => void load()}
        />
      )}
    </div>
  );
};

export default HallOfFameView;
