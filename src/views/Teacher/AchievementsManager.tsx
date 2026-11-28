import React, { useState, useEffect } from 'react';
import { apiFetch } from '../../lib/api';
import { Achievement, Reward, RewardRedemption, AchievementRarity, AchievementConditionType } from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import {
  Trophy,
  Gift,
  Plus,
  Edit3,
  Trash2,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Sparkles,
  Check,
  X,
  Package,
  ListOrdered,
  Ticket,
  Sliders,
  Save,
  Users
} from 'lucide-react';

const CF_RARITY_META: Record<string, { label: string; color: string; bg: string }> = {
  newbie: { label: 'Newbie', color: '#6b7280', bg: 'rgba(128,128,128,0.14)' },
  pupil: { label: 'Pupil', color: '#16a34a', bg: 'rgba(34,197,94,0.14)' },
  specialist: { label: 'Specialist', color: '#03a89e', bg: 'rgba(3,168,158,0.15)' },
  expert: { label: 'Expert', color: '#2563eb', bg: 'rgba(59,130,246,0.15)' },
  candidate_master: { label: 'Candidate Master', color: '#a21caf', bg: 'rgba(192,38,211,0.15)' },
  master: { label: 'Master', color: '#d97706', bg: 'rgba(255,140,0,0.16)' },
  grandmaster: { label: 'Grandmaster', color: '#dc2626', bg: 'rgba(239,68,68,0.16)' },
  legendary_grandmaster: { label: 'Legendary GM', color: '#dc2626', bg: 'rgba(220,38,38,0.18)' }
};

export const AchievementsManager: React.FC = () => {
  const { serverUrl, socket } = useNetwork();
  const [activeTab, setActiveTab] = useState<'achievements' | 'rewards' | 'redemptions' | 'gacha'>('achievements');

  // Data states
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>([]);
  const [loading, setLoading] = useState(true);

  // Achievement Filter & Pagination states
  const [achSearch, setAchSearch] = useState('');
  const [achCategoryFilter, setAchCategoryFilter] = useState('ALL');
  const [achRarityFilter, setAchRarityFilter] = useState('ALL');
  const [achPage, setAchPage] = useState(1);
  const pageSize = 15;

  // Reward Filter
  const [rewardSearch, setRewardSearch] = useState('');

  // Modals
  const [editingAch, setEditingAch] = useState<Partial<Achievement> | null>(null);
  const [isAchModalOpen, setIsAchModalOpen] = useState(false);
  const [savingAch, setSavingAch] = useState(false);

  const [editingReward, setEditingReward] = useState<Partial<Reward> | null>(null);
  const [isRewardModalOpen, setIsRewardModalOpen] = useState(false);
  const [savingReward, setSavingReward] = useState(false);

  // Direct Award modal states
  const [students, setStudents] = useState<any[]>([]);
  const [classesList, setClassesList] = useState<any[]>([]);
  const [awardingAch, setAwardingAch] = useState<Achievement | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [awardingLoading, setAwardingLoading] = useState(false);
  const [awardSuccessMsg, setAwardSuccessMsg] = useState<string | null>(null);

  // Toast & in-app confirmation modal states
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  const showToast = (type: 'success' | 'error', message: string) => setToast({ type, message });

  // Escape key dismissal for all modals in AchievementsManager
  useEffect(() => {
    const hasOpenModal = isAchModalOpen || isRewardModalOpen || Boolean(awardingAch) || Boolean(confirmDialog);
    if (!hasOpenModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDialog && !confirmBusy) {
        setConfirmDialog(null);
      } else if (awardingAch && !awardingLoading) {
        setAwardingAch(null);
      } else if (isRewardModalOpen && !savingReward) {
        setIsRewardModalOpen(false);
      } else if (isAchModalOpen && !savingAch) {
        setIsAchModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAchModalOpen, isRewardModalOpen, awardingAch, confirmDialog, confirmBusy, awardingLoading, savingReward, savingAch]);

  // Admin Gacha Codeforces & Effects state
  const [gachaOverview, setGachaOverview] = useState<any>(null);
  const [gachaLoading, setGachaLoading] = useState(false);
  const [gachaEnabled, setGachaEnabled] = useState(true);
  const [allowAvatarUpload, setAllowAvatarUpload] = useState(true);
  const [globalSpectacleBanners, setGlobalSpectacleBanners] = useState(true);
  const [singlePullPoints, setSinglePullPoints] = useState<number>(60);
  const [tenPullPoints, setTenPullPoints] = useState<number>(540);
  const [savingGachaCfg, setSavingGachaCfg] = useState(false);
  const [gachaCfgFeedback, setGachaCfgFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [grantMode, setGrantMode] = useState<'student' | 'class'>('student');
  const [grantStudentId, setGrantStudentId] = useState<string>('');
  const [grantClassId, setGrantClassId] = useState<string>('');
  const [grantAmount, setGrantAmount] = useState<number>(5);
  const [grantingTickets, setGrantingTickets] = useState(false);
  const [grantFeedback, setGrantFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetchAllData();
    fetchGachaOverview();

    if (socket) {
      socket.on('reward:redeemed', (newRedemption: RewardRedemption) => {
        setRedemptions(prev => [newRedemption, ...prev]);
        // Update reward stock in UI
        setRewards(prev => prev.map(r => r.id === newRedemption.rewardId ? { ...r, stock: Math.max(0, r.stock - 1) } : r));
      });
      return () => {
        socket.off('reward:redeemed');
      };
    }
  }, [serverUrl, socket]);

  const fetchGachaOverview = async () => {
    if (!serverUrl) return;
    setGachaLoading(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/admin/cosmetics/overview`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setGachaOverview(data);
        const cfg = data.config || {};
        if (typeof cfg.gachaEnabled === 'boolean') setGachaEnabled(cfg.gachaEnabled);
        if (typeof cfg.allowAvatarUpload === 'boolean') setAllowAvatarUpload(cfg.allowAvatarUpload);
        setGlobalSpectacleBanners(cfg.globalSpectacleBanners !== false);
        if (typeof cfg.singlePullPoints === 'number') setSinglePullPoints(cfg.singlePullPoints);
        if (typeof cfg.tenPullPoints === 'number') setTenPullPoints(cfg.tenPullPoints);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setGachaLoading(false);
    }
  };

  const handleSaveGachaConfig = async () => {
    if (!serverUrl || savingGachaCfg) return;
    setSavingGachaCfg(true);
    setGachaCfgFeedback(null);
    try {
      const res = await apiFetch(`${serverUrl}/api/admin/cosmetics/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gachaEnabled,
          allowAvatarUpload,
          globalSpectacleBanners,
          singlePullPoints: Math.max(1, Math.round(Number(singlePullPoints) || 60)),
          tenPullPoints: Math.max(1, Math.round(Number(tenPullPoints) || 540))
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        setGachaCfgFeedback({ ok: true, text: 'Đã lưu và đồng bộ cấu hình Gacha & Avatar tới toàn trường!' });
        fetchGachaOverview();
      } else {
        setGachaCfgFeedback({ ok: false, text: data?.error || `Lỗi lưu cấu hình (HTTP ${res.status}).` });
      }
    } catch (e: any) {
      setGachaCfgFeedback({ ok: false, text: e.message || 'Lỗi kết nối máy chủ.' });
    } finally {
      setSavingGachaCfg(false);
    }
  };

  const handleGrantTickets = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverUrl || grantingTickets) return;
    const amt = Math.max(1, Math.min(50, Math.round(Number(grantAmount) || 1)));
    const payload = grantMode === 'student'
      ? { userId: grantStudentId, amount: amt }
      : { classId: grantClassId, amount: amt };
    if (grantMode === 'student' && !grantStudentId) {
      setGrantFeedback({ ok: false, text: 'Vui lòng chọn 1 học sinh để tặng vé quay.' });
      return;
    }
    if (grantMode === 'class' && !grantClassId) {
      setGrantFeedback({ ok: false, text: 'Vui lòng chọn 1 lớp học để tặng vé quay.' });
      return;
    }
    setGrantingTickets(true);
    setGrantFeedback(null);
    try {
      const res = await apiFetch(`${serverUrl}/api/admin/cosmetics/grant-tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        const affectedCount = data.count ?? data.grantedCount ?? (Array.isArray(data.grantedUserIds) ? data.grantedUserIds.length : 1);
        setGrantFeedback({
          ok: true,
          text: `Đã tặng +${amt} Vé Quay Gacha thành công cho ${affectedCount} học sinh!`
        });
        fetchGachaOverview();
      } else {
        setGrantFeedback({ ok: false, text: data?.error || `Không thể tặng vé (HTTP ${res.status}).` });
      }
    } catch (err: any) {
      setGrantFeedback({ ok: false, text: err.message || 'Lỗi kết nối máy chủ.' });
    } finally {
      setGrantingTickets(false);
    }
  };

  const fetchAllData = async () => {
    try {
      setLoading(true);
      const [achRes, rewRes, redRes, usersRes, clsRes] = await Promise.all([
        apiFetch(`${serverUrl}/api/achievements`),
        apiFetch(`${serverUrl}/api/rewards`),
        apiFetch(`${serverUrl}/api/rewards/redemptions`),
        apiFetch(`${serverUrl}/api/users`),
        apiFetch(`${serverUrl}/api/classes`)
      ]);
      if (achRes.ok) setAchievements(await achRes.json());
      if (rewRes.ok) setRewards(await rewRes.json());
      if (redRes.ok) setRedemptions(await redRes.json());
      if (usersRes.ok) {
        const allUsers = await usersRes.json();
        setStudents(allUsers.filter((u: any) => u.role !== 'host' && u.role !== 'teacher' && u.role !== 'admin'));
      }
      if (clsRes.ok) {
        const clsList = await clsRes.json();
        setClassesList(Array.isArray(clsList) ? clsList : []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  // ==================== ACHIEVEMENTS HANDLERS ====================
  const handleOpenCreateAch = () => {
    setEditingAch({
      code: 'ACH_' + Date.now().toString().slice(-6),
      name: '',
      description: '',
      icon: '🏆',
      category: 'SPECIAL',
      conditionType: 'AC_COUNT',
      conditionValue: 1,
      points: 20,
      rarity: 'COMMON',
      isActive: true
    });
    setIsAchModalOpen(true);
  };

  const handleOpenEditAch = (ach: Achievement) => {
    setEditingAch({ ...ach });
    setIsAchModalOpen(true);
  };

  const handleSaveAch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAch || !editingAch.name?.trim()) {
      showToast('error', 'Vui lòng nhập tên thành tựu');
      return;
    }

    try {
      setSavingAch(true);
      const isEdit = !!editingAch.id;
      const url = isEdit ? `${serverUrl}/api/achievements/${editingAch.id}` : `${serverUrl}/api/achievements`;
      const method = isEdit ? 'PUT' : 'POST';

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingAch)
      });

      if (res.ok) {
        const saved = await res.json();
        if (isEdit) {
          setAchievements(prev => prev.map(a => a.id === saved.id ? saved : a));
        } else {
          setAchievements(prev => [saved, ...prev]);
        }
        setIsAchModalOpen(false);
        setEditingAch(null);
        showToast('success', isEdit ? 'Đã cập nhật thành tựu.' : 'Đã tạo thành tựu mới.');
      } else {
        const err = await res.json();
        showToast('error', `Lỗi: ${err.error || 'Không thể lưu thành tựu'}`);
      }
    } catch (e: any) {
      showToast('error', e.message || 'Lỗi mạng');
    } finally {
      setSavingAch(false);
    }
  };

  const handleDeleteAch = (ach: Achievement) => {
    setConfirmDialog({
      title: 'Xác nhận xóa thành tựu',
      message: `Bạn có chắc chắn muốn xóa thành tựu "${ach.name}"?`,
      onConfirm: async () => {
        const res = await apiFetch(`${serverUrl}/api/achievements/${ach.id}`, { method: 'DELETE' });
        if (res.ok) {
          setAchievements(prev => prev.filter(a => a.id !== ach.id));
          showToast('success', `Đã xóa thành tựu "${ach.name}".`);
        } else {
          showToast('error', 'Không thể xóa thành tựu');
        }
      }
    });
  };

  const handleToggleAchActive = async (ach: Achievement) => {
    try {
      const res = await apiFetch(`${serverUrl}/api/achievements/${ach.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !ach.isActive })
      });
      if (res.ok) {
        const updated = await res.json();
        setAchievements(prev => prev.map(a => a.id === updated.id ? updated : a));
      }
    } catch (e: any) {
      showToast('error', e.message);
    }
  };

  const handleOpenAwardModal = (ach: Achievement) => {
    setAwardingAch(ach);
    setSelectedStudentId('');
    setStudentSearch('');
    setAwardSuccessMsg(null);
  };

  const handleConfirmAward = async () => {
    if (!awardingAch || !selectedStudentId) {
      showToast('error', 'Vui lòng chọn học sinh nhận danh hiệu');
      return;
    }
    try {
      setAwardingLoading(true);
      const res = await apiFetch(`${serverUrl}/api/achievements/award`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: selectedStudentId,
          achievementId: awardingAch.id
        })
      });
      if (res.ok) {
        const studentObj = students.find(s => s.id === selectedStudentId);
        setAwardSuccessMsg(`Đã trao thành công danh hiệu "${awardingAch.name}" cho học sinh ${studentObj?.name || selectedStudentId}!`);
        setTimeout(() => {
          setAwardingAch(null);
          setAwardSuccessMsg(null);
        }, 1500);
      } else {
        const err = await res.json();
        showToast('error', `Lỗi: ${err.error || 'Không thể trao danh hiệu'}`);
      }
    } catch (e: any) {
      showToast('error', e.message || 'Lỗi kết nối khi trao danh hiệu');
    } finally {
      setAwardingLoading(false);
    }
  };

  // ==================== REWARDS HANDLERS ====================
  const handleOpenCreateReward = () => {
    setEditingReward({
      name: '',
      description: '',
      icon: '🎁',
      pointsRequired: 50,
      stock: 10,
      isActive: true
    });
    setIsRewardModalOpen(true);
  };

  const handleOpenEditReward = (reward: Reward) => {
    setEditingReward({ ...reward });
    setIsRewardModalOpen(true);
  };

  const handleSaveReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReward || !editingReward.name?.trim()) {
      showToast('error', 'Vui lòng nhập tên phần thưởng');
      return;
    }

    try {
      setSavingReward(true);
      const isEdit = !!editingReward.id;
      const url = isEdit ? `${serverUrl}/api/rewards/${editingReward.id}` : `${serverUrl}/api/rewards`;
      const method = isEdit ? 'PUT' : 'POST';

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingReward)
      });

      if (res.ok) {
        const saved = await res.json();
        if (isEdit) {
          setRewards(prev => prev.map(r => r.id === saved.id ? saved : r));
        } else {
          setRewards(prev => [saved, ...prev]);
        }
        setIsRewardModalOpen(false);
        setEditingReward(null);
        showToast('success', isEdit ? 'Đã cập nhật phần thưởng.' : 'Đã thêm phần thưởng mới.');
      } else {
        const err = await res.json();
        showToast('error', `Lỗi: ${err.error || 'Không thể lưu phần thưởng'}`);
      }
    } catch (e: any) {
      showToast('error', e.message);
    } finally {
      setSavingReward(false);
    }
  };

  const handleDeleteReward = (reward: Reward) => {
    setConfirmDialog({
      title: 'Xác nhận xóa phần thưởng',
      message: `Bạn có chắc chắn muốn xóa phần thưởng "${reward.name}"?`,
      onConfirm: async () => {
        const res = await apiFetch(`${serverUrl}/api/rewards/${reward.id}`, { method: 'DELETE' });
        if (res.ok) {
          setRewards(prev => prev.filter(r => r.id !== reward.id));
          showToast('success', `Đã xóa phần thưởng "${reward.name}".`);
        } else {
          showToast('error', 'Không thể xóa phần thưởng');
        }
      }
    });
  };

  const handleUpdateRedemptionStatus = async (redemptionId: string, status: 'APPROVED' | 'CLAIMED' | 'REJECTED') => {
    try {
      const res = await apiFetch(`${serverUrl}/api/rewards/redemptions/${redemptionId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      if (res.ok) {
        const updated = await res.json();
        setRedemptions(prev => prev.map(r => r.id === updated.id ? updated : r));
        if (status === 'REJECTED') {
          // Refresh rewards stock
          fetchAllData();
        }
      }
    } catch (e: any) {
      showToast('error', e.message);
    }
  };

  // Filtered Achievements
  const filteredAchievements = achievements.filter(a => {
    if (achSearch.trim()) {
      const q = achSearch.toLowerCase().trim();
      const matchName = (a.name || '').toLowerCase().includes(q);
      const matchCode = (a.code || '').toLowerCase().includes(q);
      const matchDesc = (a.description || '').toLowerCase().includes(q);
      if (!matchName && !matchCode && !matchDesc) return false;
    }
    if (achCategoryFilter !== 'ALL' && a.category !== achCategoryFilter) {
      return false;
    }
    if (achRarityFilter !== 'ALL' && a.rarity !== achRarityFilter) {
      return false;
    }
    return true;
  });

  const totalPages = Math.ceil(filteredAchievements.length / pageSize) || 1;
  const currentAchPage = Math.min(achPage, totalPages);
  const pagedAchievements = filteredAchievements.slice((currentAchPage - 1) * pageSize, currentAchPage * pageSize);

  // Filtered Rewards
  const filteredRewards = rewards.filter(r => {
    if (rewardSearch.trim()) {
      const q = rewardSearch.toLowerCase().trim();
      return (r.name || '').toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q);
    }
    return true;
  });

  const getRarityBadge = (rarity: AchievementRarity) => {
    switch (rarity) {
      case 'LEGENDARY': return { label: 'Huyền Thoại', bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' };
      case 'EPIC': return { label: 'Sử Thi', bg: 'rgba(168, 85, 247, 0.15)', color: '#a855f7', border: 'rgba(168, 85, 247, 0.3)' };
      case 'RARE': return { label: 'Hiếm', bg: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', border: 'rgba(59, 130, 246, 0.3)' };
      default: return { label: 'Phổ Thông', bg: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8', border: 'rgba(148, 163, 184, 0.3)' };
    }
  };

  return (
    <div style={{ flex: 1, padding: '28px 36px', overflowY: 'auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Trophy size={28} style={{ color: '#fbbf24' }} />
            <h2 style={{ fontSize: '1.45rem', margin: 0 }}>Quản Lý Thành Tựu & Đổi Quà</h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '4px' }}>
            Hệ thống 100+ thành tựu tự động chấm thưởng điểm và cửa hàng đổi quà thực tế cho học sinh
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            className="btn btn-outline"
            onClick={fetchAllData}
            disabled={loading}
            title="Làm mới dữ liệu"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Làm Mới
          </button>

          {activeTab === 'achievements' && (
            <button
              className="btn btn-primary"
              onClick={handleOpenCreateAch}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={16} /> Thêm Thành Tựu Mới
            </button>
          )}

          {activeTab === 'rewards' && (
            <button
              className="btn btn-primary"
              onClick={handleOpenCreateReward}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={16} /> Thêm Phần Thưởng Mới
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle)', marginBottom: '20px' }}>
        <button
          className={`btn ${activeTab === 'achievements' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: '6px 6px 0 0', borderBottom: 'none', padding: '10px 18px', display: 'flex', alignItems: 'center', gap: '8px' }}
          onClick={() => setActiveTab('achievements')}
        >
          <Trophy size={16} /> Danh Sách Thành Tựu ({achievements.length})
        </button>
        <button
          className={`btn ${activeTab === 'rewards' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: '6px 6px 0 0', borderBottom: 'none', padding: '10px 18px', display: 'flex', alignItems: 'center', gap: '8px' }}
          onClick={() => setActiveTab('rewards')}
        >
          <Gift size={16} /> Kho Phần Thưởng ({rewards.length})
        </button>
        <button
          className={`btn ${activeTab === 'redemptions' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: '6px 6px 0 0', borderBottom: 'none', padding: '10px 18px', display: 'flex', alignItems: 'center', gap: '8px' }}
          onClick={() => setActiveTab('redemptions')}
        >
          <ListOrdered size={16} /> Yêu Cầu Đổi Quà ({redemptions.filter(r => r.status === 'PENDING').length} chờ duyệt)
        </button>
        <button
          data-testid="tab-admin-gacha"
          className={`btn ${activeTab === 'gacha' ? 'btn-primary' : 'btn-outline'}`}
          style={{ borderRadius: '6px 6px 0 0', borderBottom: 'none', padding: '10px 18px', display: 'flex', alignItems: 'center', gap: '8px' }}
          onClick={() => {
            setActiveTab('gacha');
            fetchGachaOverview();
          }}
        >
          <Sparkles size={16} /> Gacha Codeforces &amp; Effects (Admin)
        </button>
      </div>

      {/* TAB 1: ACHIEVEMENTS LIST */}
      {activeTab === 'achievements' && (
        <div>
          {/* Search & Filter Bar */}
          <div className="glass-card" style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '18px', padding: '14px 18px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="input-field"
                placeholder="🔍 Tìm kiếm thành tựu theo tên, mã hoặc mô tả"
                value={achSearch}
                onChange={e => { setAchSearch(e.target.value); setAchPage(1); }}
                style={{ paddingLeft: '36px', width: '100%' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Filter size={15} style={{ color: 'var(--accent-cyan)' }} />
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Chủ đề:</span>
              <select
                className="input-field"
                value={achCategoryFilter}
                onChange={e => { setAchCategoryFilter(e.target.value); setAchPage(1); }}
                style={{ minWidth: '160px' }}
              >
                <option value="ALL">Tất cả chủ đề</option>
                <option value="BEGINNER">Người mới bắt đầu</option>
                <option value="PROBLEM_SOLVING">Giải bài tập</option>
                <option value="CONTEST">Kỳ thi & Olympic</option>
                <option value="STREAK">Chuỗi hoạt động</option>
                <option value="SPEED">Tốc độ & Tối ưu</option>
                <option value="ACCURACY">Độ chính xác</option>
                <option value="DEDICATION">Chăm chỉ</option>
                <option value="SPECIAL">Thành tích đặc biệt</option>
                <option value="MASTERY">Bậc thầy</option>
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Độ hiếm:</span>
              <select
                className="input-field"
                value={achRarityFilter}
                onChange={e => { setAchRarityFilter(e.target.value); setAchPage(1); }}
                style={{ minWidth: '130px' }}
              >
                <option value="ALL">Tất cả</option>
                <option value="COMMON">Phổ Thông</option>
                <option value="RARE">Hiếm</option>
                <option value="EPIC">Sử Thi</option>
                <option value="LEGENDARY">Huyền Thoại</option>
              </select>
            </div>

            <div style={{ marginLeft: 'auto', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Hiển thị <strong>{filteredAchievements.length}</strong> / {achievements.length} thành tựu
            </div>
          </div>

          {/* Table */}
          <div className="arena-problem-table-container ccj-hairline" style={{ background: 'var(--ccj-surface-container, var(--bg-card))', borderRadius: '12px', overflow: 'hidden' }}>
            <table className="desktop-data-table">
              <thead>
                <tr>
                  <th style={{ width: '50px', textAlign: 'center' }}>Icon</th>
                  <th style={{ width: '130px' }}>Mã Code</th>
                  <th>Tên Thành Tựu & Mô Tả</th>
                  <th style={{ width: '130px' }}>Độ Hiếm</th>
                  <th style={{ width: '150px' }}>Điều Kiện Mở Khóa</th>
                  <th style={{ width: '80px', textAlign: 'center' }}>Điểm</th>
                  <th style={{ width: '100px', textAlign: 'center' }}>Trạng Thái</th>
                  <th style={{ width: '120px', textAlign: 'right' }}>Thao Tác</th>
                </tr>
              </thead>
              <tbody>
                {pagedAchievements.map(ach => {
                  const rarity = getRarityBadge(ach.rarity);
                  return (
                    <tr key={ach.id} className="data-table-row">
                      <td style={{ textAlign: 'center', fontSize: '1.4rem' }}>{ach.icon || '🏆'}</td>
                      <td>
                        <span className="code-pill">{ach.code}</span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.9rem' }}>
                          {ach.name}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                          {ach.description}
                        </div>
                      </td>
                      <td>
                        <span
                          className="badge"
                          style={{
                            background: rarity.bg,
                            color: rarity.color,
                            border: `1px solid ${rarity.border}`,
                            fontSize: '0.74rem'
                          }}
                        >
                          {rarity.label}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                        {ach.conditionType} : <strong>{ach.conditionValue}</strong>
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--accent-amber)', fontSize: '0.88rem' }}>
                        +{ach.points}đ
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className={`badge ${ach.isActive ? 'badge-primary' : 'badge-outline'}`}
                          style={{ cursor: 'pointer', fontSize: '0.74rem', border: 'none' }}
                          onClick={() => handleToggleAchActive(ach)}
                          title="Bấm để bật/tắt kích hoạt thành tựu"
                        >
                          {ach.isActive ? 'Đang bật' : 'Đã tắt'}
                        </button>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <button
                            className="btn btn-outline btn-sm"
                            style={{ color: 'var(--accent-amber)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                            onClick={() => handleOpenAwardModal(ach)}
                            title="Trao danh hiệu trực tiếp cho học sinh"
                          >
                            <Sparkles size={13} /> Trao
                          </button>
                          <button
                            className="btn btn-outline btn-sm"
                            onClick={() => handleOpenEditAch(ach)}
                            title="Chỉnh sửa"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            className="btn btn-outline btn-sm"
                            style={{ color: 'var(--verdict-wa)' }}
                            onClick={() => handleDeleteAch(ach)}
                            title="Xóa"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '18px' }}>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Trang <strong>{currentAchPage}</strong> / {totalPages}
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  className="btn btn-outline btn-sm"
                  disabled={currentAchPage === 1}
                  onClick={() => setAchPage(p => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} /> Trước
                </button>
                {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => {
                  const pNum = i + 1;
                  return (
                    <button
                      key={pNum}
                      className={`btn btn-sm ${currentAchPage === pNum ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => setAchPage(pNum)}
                    >
                      {pNum}
                    </button>
                  );
                })}
                {totalPages > 5 && <span style={{ padding: '4px 6px', color: 'var(--text-muted)' }}>...</span>}
                <button
                  className="btn btn-outline btn-sm"
                  disabled={currentAchPage === totalPages}
                  onClick={() => setAchPage(p => Math.min(totalPages, p + 1))}
                >
                  Sau <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REWARDS INVENTORY */}
      {activeTab === 'rewards' && (
        <div>
          <div className="glass-card" style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '20px', padding: '14px 18px' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="input-field"
                placeholder="🔍 Tìm kiếm phần thưởng trong kho"
                value={rewardSearch}
                onChange={e => setRewardSearch(e.target.value)}
                style={{ paddingLeft: '36px', width: '100%' }}
              />
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Tổng cộng <strong>{rewards.length}</strong> vật phẩm phần thưởng
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
            {filteredRewards.map(reward => (
              <div
                key={reward.id}
                className="glass-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: '20px',
                  opacity: reward.isActive ? 1 : 0.6
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                    <span style={{ fontSize: '2.4rem' }}>{reward.icon || '🎁'}</span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <span className={`badge ${reward.stock > 0 ? 'badge-primary' : 'badge-outline'}`} style={{ fontSize: '0.72rem' }}>
                        Kho: {reward.stock} cái
                      </span>
                      <span className={`badge ${reward.isActive ? 'badge-secondary' : 'badge-outline'}`} style={{ fontSize: '0.72rem' }}>
                        {reward.isActive ? 'Đang mở' : 'Đã khóa'}
                      </span>
                    </div>
                  </div>

                  <h3 style={{ fontSize: '1.1rem', margin: '0 0 6px 0', color: 'var(--text-main)' }}>
                    {reward.name}
                  </h3>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '14px', minHeight: '36px' }}>
                    {reward.description || 'Phần thưởng vinh danh dành cho học sinh chăm chỉ đạt điểm cao'}
                  </p>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '1.05rem', fontWeight: 600, color: 'var(--accent-amber)', marginBottom: '16px' }}>
                    <span>⭐ {reward.pointsRequired} điểm</span>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                  <button
                    className="btn btn-outline btn-sm"
                    style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                    onClick={() => handleOpenEditReward(reward)}
                  >
                    <Edit3 size={13} /> Sửa
                  </button>
                  <button
                    className="btn btn-outline btn-sm"
                    style={{ color: 'var(--verdict-wa)' }}
                    onClick={() => handleDeleteReward(reward)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: REDEMPTIONS REQUESTS */}
      {activeTab === 'redemptions' && (
        <div className="arena-problem-table-container">
          <table className="desktop-data-table">
            <thead>
              <tr>
                <th style={{ width: '60px', textAlign: 'center' }}>Icon</th>
                <th>Phần Thưởng</th>
                <th>Học Sinh Đổi</th>
                <th style={{ width: '100px', textAlign: 'center' }}>Điểm Tiêu</th>
                <th style={{ width: '160px' }}>Thời Gian Yêu Cầu</th>
                <th style={{ width: '130px', textAlign: 'center' }}>Trạng Thái</th>
                <th style={{ width: '180px', textAlign: 'right' }}>Duyệt Thao Tác</th>
              </tr>
            </thead>
            <tbody>
              {redemptions.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    Chưa có học sinh nào yêu cầu đổi quà
                  </td>
                </tr>
              ) : (
                redemptions.map(r => {
                  const statusBadge = r.status === 'CLAIMED'
                    ? { label: 'Đã nhận quà', color: 'var(--accent-emerald)' }
                    : r.status === 'APPROVED'
                    ? { label: 'Đã duyệt', color: 'var(--accent-cyan)' }
                    : r.status === 'REJECTED'
                    ? { label: 'Đã từ chối', color: 'var(--verdict-wa)' }
                    : { label: 'Chờ duyệt', color: 'var(--accent-amber)' };

                  return (
                    <tr key={r.id} className="data-table-row">
                      <td style={{ textAlign: 'center', fontSize: '1.4rem' }}>{r.rewardIcon || '🎁'}</td>
                      <td>
                        <strong style={{ color: 'var(--text-main)' }}>{r.rewardName}</strong>
                      </td>
                      <td>
                        <span style={{ fontWeight: 600 }}>{r.studentName}</span>
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--accent-amber)' }}>
                        {r.pointsSpent}đ
                      </td>
                      <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {new Date(r.requestedAt).toLocaleString('vi-VN')}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span style={{ color: statusBadge.color, fontWeight: 600, fontSize: '0.78rem' }}>
                          {statusBadge.label}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {r.status === 'PENDING' && (
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              className="btn btn-primary btn-sm"
                              style={{ background: 'var(--accent-emerald)', border: 'none', padding: '3px 8px', fontSize: '0.74rem' }}
                              onClick={() => handleUpdateRedemptionStatus(r.id, 'APPROVED')}
                            >
                              <Check size={12} /> Duyệt
                            </button>
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ color: 'var(--verdict-wa)', padding: '3px 8px', fontSize: '0.74rem' }}
                              onClick={() => handleUpdateRedemptionStatus(r.id, 'REJECTED')}
                            >
                              <X size={12} /> Từ chối
                            </button>
                          </div>
                        )}
                        {r.status === 'APPROVED' && (
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '3px 8px', fontSize: '0.74rem' }}
                            onClick={() => handleUpdateRedemptionStatus(r.id, 'CLAIMED')}
                          >
                            <Gift size={12} /> Đã trao quà
                          </button>
                        )}
                        {r.status === 'CLAIMED' && (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>Hoàn tất</span>
                        )}
                        {r.status === 'REJECTED' && (
                          <span style={{ color: 'var(--verdict-wa)', fontSize: '0.74rem' }}>Đã hoàn điểm</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: GACHA CODEFORCES & EFFECTS (ADMIN MANAGEMENT) */}
      {activeTab === 'gacha' && (
        <div data-testid="admin-gacha-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Summary Stats Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
            <div className="glass-card" style={{ padding: '16px', borderLeft: '4px solid var(--primary)' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>TỔNG LƯỢT QUAY GACHA</div>
              <div data-testid="admin-gacha-total-pulls" style={{ fontSize: '1.5rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                {gachaOverview?.totalPulls ?? gachaOverview?.stats?.totalPulls ?? 0}
              </div>
            </div>
            <div className="glass-card" style={{ padding: '16px', borderLeft: '4px solid var(--accent-emerald)' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>VẬT PHẨM ĐÃ SỞ HỮU</div>
              <div data-testid="admin-gacha-total-owned" style={{ fontSize: '1.5rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                {gachaOverview?.totalOwnedItems ?? gachaOverview?.stats?.totalOwnedItems ?? 0}
              </div>
            </div>
            <div className="glass-card" style={{ padding: '16px', borderLeft: '4px solid #dc2626' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>RƠI BẬC HIẾM (CM → LGM)</div>
              <div data-testid="admin-gacha-rare-drops" style={{ fontSize: '1.5rem', fontWeight: 600, color: '#dc2626', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                {gachaOverview?.rarityBreakdown
                  ? (Number(gachaOverview.rarityBreakdown.candidate_master || 0)
                    + Number(gachaOverview.rarityBreakdown.master || 0)
                    + Number(gachaOverview.rarityBreakdown.grandmaster || 0)
                    + Number(gachaOverview.rarityBreakdown.legendary_grandmaster || 0))
                  : (gachaOverview?.stats?.rareDropCount ?? (gachaOverview?.rareDrops?.length ?? 0))}
              </div>
            </div>
            <div className="glass-card" style={{ padding: '16px', borderLeft: '4px solid #d97706' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>TRẠNG THÁI TOÀN TRƯỜNG</div>
              <div style={{ fontSize: '0.96rem', fontWeight: 600, color: gachaEnabled ? 'var(--status-ac-text)' : 'var(--status-wa-text)', marginTop: '8px' }}>
                {gachaEnabled ? '✓ Gacha đang mở' : '⛔ Gacha đang tạm khóa'}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
            {/* Card 1: Gacha & Avatar Policy Config */}
            <div className="glass-card" style={{ padding: '20px', borderLeft: '4px solid var(--primary)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                <Sliders size={18} style={{ color: 'var(--primary)' }} />
                <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-main)' }}>
                  Chính Sách Gacha &amp; Avatar Toàn Trường
                </h3>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    cursor: 'pointer'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-main)' }}>Bật / Tắt Gacha Codeforces toàn trường</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Cho phép học sinh dùng Vé Quay hoặc Điểm thưởng để quay 8 bậc Codeforces</div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="admin-gacha-enabled-toggle"
                    checked={gachaEnabled}
                    onChange={(e) => setGachaEnabled(e.target.checked)}
                  />
                </label>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    cursor: 'pointer'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-main)' }}>Cho phép Học sinh tự tải ảnh Avatar</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Khi tắt, học sinh vẫn có thể chọn 12 ảnh đại diện Preset ngoại tuyến có sẵn</div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="admin-avatar-upload-toggle"
                    checked={allowAvatarUpload}
                    onChange={(e) => setAllowAvatarUpload(e.target.checked)}
                  />
                </label>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    cursor: 'pointer'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-main)' }}>
                      Phát Banner vinh danh toàn trường
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      Hiển thị thông báo trực tiếp khi có học sinh quay trúng Master/GM/LGM, First Blood hoặc chuỗi AC Streak
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="admin-global-spectacle-toggle"
                    checked={globalSpectacleBanners}
                    onChange={(e) => setGlobalSpectacleBanners(e.target.checked)}
                  />
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                      GIÁ QUAY x1 (ĐIỂM)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      className="input-field"
                      data-testid="admin-gacha-x1-price"
                      value={singlePullPoints}
                      onChange={(e) => setSinglePullPoints(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                      GIÁ QUAY x10 (ĐIỂM)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      className="input-field"
                      data-testid="admin-gacha-x10-price"
                      value={tenPullPoints}
                      onChange={(e) => setTenPullPoints(Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              {gachaCfgFeedback && (
                <div
                  style={{
                    background: gachaCfgFeedback.ok ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
                    border: `1px solid ${gachaCfgFeedback.ok ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`,
                    color: gachaCfgFeedback.ok ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '8px 12px',
                    fontSize: '0.8rem',
                    marginBottom: '12px'
                  }}
                >
                  {gachaCfgFeedback.text}
                </div>
              )}

              <button
                type="button"
                className="btn btn-primary"
                data-testid="admin-gacha-save-btn"
                onClick={handleSaveGachaConfig}
                disabled={savingGachaCfg}
              >
                <Save size={15} /> {savingGachaCfg ? 'Đang lưu...' : 'Lưu Cấu Hình Gacha & Avatar'}
              </button>
            </div>

            {/* Card 2: Grant Gacha Tickets to Student or Whole Class */}
            <form onSubmit={handleGrantTickets} className="glass-card" style={{ padding: '20px', borderLeft: '4px solid var(--accent-emerald)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                <Ticket size={18} style={{ color: 'var(--accent-emerald)' }} />
                <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-main)' }}>
                  Tặng Vé Quay Gacha Cho Học Sinh / Cả Lớp
                </h3>
              </div>

              <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${grantMode === 'student' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setGrantMode('student')}
                >
                  <Sparkles size={13} /> Chọn 1 Học Sinh
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${grantMode === 'class' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setGrantMode('class')}
                >
                  <Users size={13} /> Tặng Cả Lớp
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '14px' }}>
                {grantMode === 'student' ? (
                  <div>
                    <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                      CHỌN HỌC SINH NHẬN VÉ
                    </label>
                    <select
                      className="input-field"
                      data-testid="admin-grant-student-select"
                      value={grantStudentId}
                      onChange={(e) => setGrantStudentId(e.target.value)}
                    >
                      <option value="">-- Chọn học sinh --</option>
                      {students.map((st: any) => (
                        <option key={st.id} value={st.id}>
                          {st.fullName || st.name || st.username} (@{st.username})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                      CHỌN LỚP HỌC NHẬN VÉ
                    </label>
                    <select
                      className="input-field"
                      data-testid="admin-grant-class-select"
                      value={grantClassId}
                      onChange={(e) => setGrantClassId(e.target.value)}
                    >
                      <option value="">-- Chọn lớp học --</option>
                      {classesList.map((c: any) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.studentCount !== undefined ? `(${c.studentCount} HS)` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                    SỐ LƯỢNG VÉ QUAY (1–50)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    className="input-field"
                    data-testid="admin-grant-amount-input"
                    value={grantAmount}
                    onChange={(e) => setGrantAmount(Number(e.target.value))}
                  />
                </div>
              </div>

              {grantFeedback && (
                <div
                  style={{
                    background: grantFeedback.ok ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
                    border: `1px solid ${grantFeedback.ok ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`,
                    color: grantFeedback.ok ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '8px 12px',
                    fontSize: '0.8rem',
                    marginBottom: '12px'
                  }}
                >
                  {grantFeedback.text}
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary"
                data-testid="admin-grant-tickets-btn"
                disabled={grantingTickets}
              >
                <Ticket size={15} /> {grantingTickets ? 'Đang gửi vé...' : 'Tặng Vé Quay Gacha Ngay'}
              </button>
            </form>
          </div>

          {/* Card 3: Recent Gacha Pulls & Rare Drops Table */}
          <div className="glass-card" style={{ padding: '0', overflow: 'hidden' }}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontWeight: 600, fontSize: '0.96rem', color: 'var(--text-main)' }}>
                🎰 Lịch Sử Quay Gacha &amp; Rơi Vật Phẩm Hiếm Gần Đây
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={fetchGachaOverview} disabled={gachaLoading}>
                <RefreshCw size={13} /> Làm mới
              </button>
            </div>
            <table className="data-table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th>Học Sinh</th>
                  <th>Vật Phẩm Rơi</th>
                  <th>Bậc Codeforces</th>
                  <th>Trạng Thái</th>
                  <th style={{ textAlign: 'right' }}>Thời Điểm</th>
                </tr>
              </thead>
              <tbody>
                {(!gachaOverview?.recentPulls || gachaOverview.recentPulls.length === 0) ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '28px', color: 'var(--text-muted)' }}>
                      Chưa có lượt quay Gacha nào được ghi nhận.
                    </td>
                  </tr>
                ) : (
                  gachaOverview.recentPulls.map((pull: any, idx: number) => {
                    const meta = CF_RARITY_META[pull.rarity] || CF_RARITY_META.newbie;
                    return (
                      <tr key={pull.id || `${pull.userId}-${idx}`}>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{pull.fullName || pull.username || pull.userId}</div>
                          {pull.username && <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>@{pull.username}</div>}
                        </td>
                        <td style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                          {pull.itemName || pull.itemId}
                        </td>
                        <td>
                          <span
                            className="badge"
                            style={{
                              background: meta.bg,
                              color: meta.color,
                              border: `1px solid ${meta.color}44`,
                              fontWeight: 600
                            }}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {pull.isDuplicate ? `Trùng (+${pull.shardsAwarded || 0} Mảnh Rating)` : '✨ Mở khóa mới'}
                          {pull.triggeredPity ? ` • Pity ${String(pull.triggeredPity).toUpperCase()}` : ''}
                        </td>
                        <td style={{ textAlign: 'right', fontSize: '0.78rem', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                          {pull.createdAt ? new Date(pull.createdAt).toLocaleString('vi-VN') : '-'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT ACHIEVEMENT */}
      {isAchModalOpen && editingAch && (
        <div className="modal-backdrop" onClick={() => setIsAchModalOpen(false)}>
          <div
            className="glass-card modal-content"
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: '580px', width: '100%', padding: '24px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Trophy size={20} color="#fbbf24" /> {editingAch.id ? 'Sửa Thành Tựu' : 'Tạo Thành Tựu Mới'}
              </h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                aria-label="Đóng"
                onClick={() => setIsAchModalOpen(false)}
              >
                <X size={14} />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveAch} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Biểu tượng:</label>
                  <input
                    type="text"
                    className="input-field"
                    style={{ textAlign: 'center', fontSize: '1.2rem' }}
                    value={editingAch.icon || '🏆'}
                    onChange={e => setEditingAch({ ...editingAch, icon: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Tên thành tựu:</label>
                  <input
                    type="text"
                    className="input-field"
                    required
                    value={editingAch.name || ''}
                    onChange={e => setEditingAch({ ...editingAch, name: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Mã Code nhận diện:</label>
                <input
                  type="text"
                  className="input-field"
                  value={editingAch.code || ''}
                  onChange={e => setEditingAch({ ...editingAch, code: e.target.value })}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Mô tả chi tiết:</label>
                <textarea
                  className="input-field"
                  rows={2}
                  value={editingAch.description || ''}
                  onChange={e => setEditingAch({ ...editingAch, description: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Chủ đề:</label>
                  <select
                    className="input-field"
                    value={editingAch.category || 'SPECIAL'}
                    onChange={e => setEditingAch({ ...editingAch, category: e.target.value as any })}
                  >
                    <option value="BEGINNER">Người mới bắt đầu</option>
                    <option value="PROBLEM_SOLVING">Giải bài tập</option>
                    <option value="CONTEST">Kỳ thi & Olympic</option>
                    <option value="STREAK">Chuỗi hoạt động</option>
                    <option value="SPEED">Tốc độ & Tối ưu</option>
                    <option value="ACCURACY">Độ chính xác</option>
                    <option value="DEDICATION">Chăm chỉ</option>
                    <option value="SPECIAL">Thành tích đặc biệt</option>
                    <option value="MASTERY">Bậc thầy</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Độ hiếm:</label>
                  <select
                    className="input-field"
                    value={editingAch.rarity || 'COMMON'}
                    onChange={e => setEditingAch({ ...editingAch, rarity: e.target.value as any })}
                  >
                    <option value="COMMON">Phổ Thông (Xám)</option>
                    <option value="RARE">Hiếm (Xanh Dương)</option>
                    <option value="EPIC">Sử Thi (Tím)</option>
                    <option value="LEGENDARY">Huyền Thoại (Đỏ Cam)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr 0.8fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Loại điều kiện:</label>
                  <select
                    className="input-field"
                    value={editingAch.conditionType || 'AC_COUNT'}
                    onChange={e => setEditingAch({ ...editingAch, conditionType: e.target.value as any })}
                  >
                    <option value="FIRST_SUBMISSION">Nộp bài lần đầu</option>
                    <option value="FIRST_AC">Đạt AC bài đầu tiên</option>
                    <option value="AC_COUNT">Số lần đạt AC</option>
                    <option value="SUBMISSION_COUNT">Tổng số bài nộp</option>
                    <option value="SOLVE_COUNT">Số bài tập khác nhau</option>
                    <option value="CONTEST_COUNT">Số kỳ thi tham gia</option>
                    <option value="POINTS">Tích lũy điểm thưởng</option>
                    <option value="MANUAL">Chấm tay / Giáo viên duyệt</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Mục tiêu:</label>
                  <input
                    type="number"
                    min={1}
                    className="input-field"
                    value={editingAch.conditionValue || 1}
                    onChange={e => setEditingAch({ ...editingAch, conditionValue: Number(e.target.value) })}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Điểm thưởng:</label>
                  <input
                    type="number"
                    min={0}
                    className="input-field"
                    value={editingAch.points || 10}
                    onChange={e => setEditingAch({ ...editingAch, points: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setIsAchModalOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingAch}>
                  {savingAch ? 'Đang lưu...' : 'Lưu Thành Tựu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT REWARD */}
      {isRewardModalOpen && editingReward && (
        <div className="modal-backdrop" onClick={() => setIsRewardModalOpen(false)}>
          <div
            className="glass-card modal-content"
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: '500px', width: '100%', padding: '24px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Gift size={20} color="var(--accent-cyan)" /> {editingReward.id ? 'Sửa Phần Thưởng' : 'Thêm Phần Thưởng Mới'}
              </h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                aria-label="Đóng"
                onClick={() => setIsRewardModalOpen(false)}
              >
                <X size={14} />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveReward} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Icon:</label>
                  <input
                    type="text"
                    className="input-field"
                    style={{ textAlign: 'center', fontSize: '1.2rem' }}
                    value={editingReward.icon || '🎁'}
                    onChange={e => setEditingReward({ ...editingReward, icon: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Tên phần thưởng:</label>
                  <input
                    type="text"
                    className="input-field"
                    required
                    placeholder="Ví dụ: Ly nước ngọt, Bịch bánh snack"
                    value={editingReward.name || ''}
                    onChange={e => setEditingReward({ ...editingReward, name: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Mô tả phần thưởng:</label>
                <textarea
                  className="input-field"
                  rows={2}
                  placeholder="Mô tả quà tặng hoặc quy cách nhận"
                  value={editingReward.description || ''}
                  onChange={e => setEditingReward({ ...editingReward, description: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Số điểm cần đổi (⭐):</label>
                  <input
                    type="number"
                    min={1}
                    className="input-field"
                    required
                    value={editingReward.pointsRequired || 50}
                    onChange={e => setEditingReward({ ...editingReward, pointsRequired: Number(e.target.value) })}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>Số lượng trong kho (stock):</label>
                  <input
                    type="number"
                    min={0}
                    className="input-field"
                    required
                    value={editingReward.stock !== undefined ? editingReward.stock : 10}
                    onChange={e => setEditingReward({ ...editingReward, stock: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="btn btn-outline" onClick={() => setIsRewardModalOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingReward}>
                  {savingReward ? 'Đang lưu...' : 'Lưu Phần Thưởng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DIRECT AWARD ACHIEVEMENT TO STUDENT */}
      {awardingAch && (
        <div className="modal-backdrop" onClick={() => !awardingLoading && setAwardingAch(null)}>
          <div
            className="glass-card modal-content"
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: '520px', width: '100%', padding: '24px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={20} color="var(--accent-amber)" /> Trao Danh Hiệu Cho Học Sinh
              </h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                aria-label="Đóng"
                disabled={awardingLoading}
                onClick={() => setAwardingAch(null)}
              >
                <X size={14} />
              </button>
            </div>

            {/* Achievement Preview Box */}
            <div style={{
              padding: '14px 16px',
              borderRadius: '10px',
              background: 'rgba(251, 191, 36, 0.08)',
              border: '1px solid rgba(251, 191, 36, 0.25)',
              marginBottom: '18px',
              display: 'flex',
              alignItems: 'center',
              gap: '14px'
            }}>
              <span style={{ fontSize: '2rem' }}>{awardingAch.icon || '🏆'}</span>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ fontSize: '0.98rem', color: 'var(--text-main)' }}>{awardingAch.name}</strong>
                  <span className="code-pill" style={{ fontSize: '0.74rem' }}>{awardingAch.code}</span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {awardingAch.description || 'Danh hiệu vinh danh học sinh xuất sắc'}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--accent-amber)', fontWeight: 600, marginTop: '4px' }}>
                  Cộng: +{awardingAch.points} điểm thưởng
                </div>
              </div>
            </div>

            {awardSuccessMsg ? (
              <div style={{
                padding: '16px',
                borderRadius: '8px',
                background: 'rgba(34, 197, 94, 0.15)',
                color: 'var(--accent-emerald)',
                textAlign: 'center',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}>
                <CheckCircle2 size={18} /> {awardSuccessMsg}
              </div>
            ) : (
              <div>
                <div style={{ marginBottom: '12px' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px', fontWeight: 600 }}>
                    Tìm kiếm & Chọn học sinh:
                  </label>
                  <div style={{ position: 'relative', marginBottom: '8px' }}>
                    <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      className="input-field"
                      style={{ paddingLeft: '32px', width: '100%', fontSize: '0.84rem' }}
                      placeholder="Tìm theo tên học sinh hoặc tài khoản"
                      value={studentSearch}
                      onChange={e => setStudentSearch(e.target.value)}
                    />
                  </div>

                  <div style={{
                    maxHeight: '180px',
                    overflowY: 'auto',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-app)'
                  }}>
                    {students
                      .filter(s => !studentSearch || (s.name || '').toLowerCase().includes(studentSearch.toLowerCase()) || (s.username || '').toLowerCase().includes(studentSearch.toLowerCase()))
                      .map(s => {
                        const isSelected = selectedStudentId === s.id;
                        return (
                          <div
                            key={s.id}
                            onClick={() => setSelectedStudentId(s.id)}
                            style={{
                              padding: '8px 12px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              cursor: 'pointer',
                              background: isSelected ? 'rgba(56, 189, 248, 0.15)' : 'transparent',
                              borderBottom: '1px solid rgba(255,255,255,0.05)',
                              transition: 'background 0.15s ease'
                            }}
                          >
                            <div>
                              <strong style={{ fontSize: '0.86rem', color: isSelected ? 'var(--accent-cyan)' : 'var(--text-main)' }}>
                                {s.name || s.username}
                              </strong>
                              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginLeft: '8px' }}>
                                (@{s.username}) {s.className ? `— Lớp ${s.className}` : ''}
                              </span>
                            </div>
                            {isSelected && <Check size={16} color="var(--accent-cyan)" />}
                          </div>
                        );
                      })}
                    {students.length === 0 && (
                      <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                        Không có dữ liệu học sinh
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '16px' }}>
                  <button type="button" className="btn btn-outline" disabled={awardingLoading} onClick={() => setAwardingAch(null)}>
                    Hủy
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!selectedStudentId || awardingLoading}
                    onClick={handleConfirmAward}
                    style={{ background: 'var(--accent-amber)', color: '#000', fontWeight: 600 }}
                  >
                    {awardingLoading ? 'Đang trao...' : 'Xác Nhận Trao Danh Hiệu'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {confirmDialog && (
        <div className="modal-backdrop" onClick={() => !confirmBusy && setConfirmDialog(null)}>
          <div
            className="glass-card modal-content"
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: '420px', width: '100%', padding: '22px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>{confirmDialog.title}</h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                aria-label="Đóng"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
              >
                <X size={14} />
              </button>
            </div>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '18px', lineHeight: 1.5 }}>
              {confirmDialog.message}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmDialog.onConfirm();
                    setConfirmDialog(null);
                  } catch (err: any) {
                    showToast('error', err?.message || 'Thao tác thất bại');
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
              >
                {confirmBusy ? 'Đang xử lý...' : 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 9999,
            padding: '10px 16px',
            borderRadius: '10px',
            fontSize: '0.85rem',
            fontWeight: 500,
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
            background: toast.type === 'success' ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
            border: `1px solid ${toast.type === 'success' ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`,
            color: toast.type === 'success' ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};
