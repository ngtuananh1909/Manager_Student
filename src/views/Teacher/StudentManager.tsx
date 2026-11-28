import React, { useState, useEffect } from 'react';
import { apiFetch } from '../../lib/api';
import { useCacheRevalidate } from '../../lib/apiCache';
import { User, ClassGroup, Contest, StudentAttendance, UserExamRecord, AttendanceStatus } from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import { UserAvatar3D, CodeforcesNameplate } from '../../components/UserAvatar3D';
import {
  GraduationCap,
  Users,
  UserCheck,
  UserX,
  Search,
  Filter,
  Plus,
  Trash2,
  Key,
  Lock,
  Unlock,
  Clock,
  Activity,
  CheckCircle2,
  AlertCircle,
  Printer,
  FileSpreadsheet,
  FileText,
  Trophy,
  Sparkles,
  RefreshCw,
  X,
  Check,
  Timer,
  ShieldAlert,
  HelpCircle,
  Copy,
  ChevronRight,
  TrendingUp,
  BarChart2,
  Calendar,
  Layers,
  Edit2,
  FileDown,
  Eye,
  ImageOff
} from 'lucide-react';

interface OnlineClient {
  socketId: string;
  userId: string;
  username: string;
  fullName: string;
  role: string;
  ip: string;
  lastSeen: number;
}

export const StudentManager: React.FC = () => {
  const { serverUrl, socket } = useNetwork();

  // Navigation tab inside Student Manager: 'directory' (Học sinh & Tài khoản) or 'attendance' (Điểm danh & Kỳ thi)
  const [activeSubTab, setActiveSubTab] = useState<'directory' | 'attendance'>('directory');

  // Core Data
  const [users, setUsers] = useState<User[]>([]);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [contests, setContests] = useState<Contest[]>([]);
  const [onlineList, setOnlineList] = useState<OnlineClient[]>([]);
  const [loading, setLoading] = useState(true);

  // Directory Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | 'online' | 'offline' | 'locked'>('all');

  // Modals in Directory
  const [showAddSingleModal, setShowAddSingleModal] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [showCardsModal, setShowCardsModal] = useState(false);
  const [cardTargetMode, setCardTargetMode] = useState<'filter' | 'class' | 'student'>('filter');
  const [cardSelectedClassId, setCardSelectedClassId] = useState<string>('all');
  const [cardSelectedStudentId, setCardSelectedStudentId] = useState<string>('');
  const [cardSchoolName, setCardSchoolName] = useState<string>('TRƯỜNG THCS & THPT CAO BÁ QUÁT');
  const [cardContestId, setCardContestId] = useState<string>('');
  const [cardContestTitle, setCardContestTitle] = useState<string>('KỲ THI TRÊN MÁY PHÒNG LAB');
  const [cardExamDate, setCardExamDate] = useState<string>(new Date().toLocaleDateString('vi-VN'));
  const [cardPasswords, setCardPasswords] = useState<{ [userId: string]: string }>({});
  const [isResettingCards, setIsResettingCards] = useState(false);

  // Student Info Edit Modal
  const [editingStudentInfo, setEditingStudentInfo] = useState<User | null>(null);
  const [editInfoForm, setEditInfoForm] = useState({ fullName: '', sbd: '', room: '', computerNumber: '' });
  const [showPasswordResetModal, setShowPasswordResetModal] = useState<User | null>(null);
  const [editingClassStudent, setEditingClassStudent] = useState<User | null>(null);
  const [selectedClassesForStudent, setSelectedClassesForStudent] = useState<string[]>([]);
  const [isSavingClasses, setIsSavingClasses] = useState(false);
  const [showPortfolioModal, setShowPortfolioModal] = useState<User | null>(null);
  const [studentHistory, setStudentHistory] = useState<UserExamRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Forms
  const [singleForm, setSingleForm] = useState({
    username: '',
    fullName: '',
    classId: '',
    classes: [] as string[],
    password: '123',
    sbd: '',
    room: '',
    computerNumber: ''
  });
  const [batchPrefix, setBatchPrefix] = useState('hs');
  const [batchFrom, setBatchFrom] = useState(1);
  const [batchTo, setBatchTo] = useState(40);
  const [batchClassId, setBatchClassId] = useState('');
  const [batchDefaultPassword, setBatchDefaultPassword] = useState('123456');
  const [pasteInput, setPasteInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('123456');

  // Attendance & Contest Management State
  const [selectedContestId, setSelectedContestId] = useState<string>('');
  const [attendanceList, setAttendanceList] = useState<StudentAttendance[]>([]);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [attendanceSearch, setAttendanceSearch] = useState('');
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState<'all' | AttendanceStatus>('all');

  // Contest Candidates Whitelist Modal
  const [showCandidatesModal, setShowCandidatesModal] = useState(false);
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([]);
  const [candidateClassFilter, setCandidateClassFilter] = useState<string>('all');

  // Extra Time Modal
  const [extraTimeTarget, setExtraTimeTarget] = useState<StudentAttendance | null>(null);
  const [extraMinutesInput, setExtraMinutesInput] = useState<number>(5);

  // Report Modal
  const [showReportModal, setShowReportModal] = useState(false);

  // Toast, confirmation, and prompt modal states
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [promptDialog, setPromptDialog] = useState<{
    title: string;
    message: string;
    value: string;
    onConfirm: (val: string) => Promise<void> | void;
  } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  const showToast = (type: 'success' | 'error', message: string) => setToast({ type, message });

  // Escape key dismissal for all modals in StudentManager
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (promptDialog && !confirmBusy) setPromptDialog(null);
      else if (confirmDialog && !confirmBusy) setConfirmDialog(null);
      else if (showPasswordResetModal) setShowPasswordResetModal(null);
      else if (editingClassStudent && !isSavingClasses) setEditingClassStudent(null);
      else if (showBatchModal) setShowBatchModal(false);
      else if (showAddSingleModal) setShowAddSingleModal(false);
      else if (showCardsModal) setShowCardsModal(false);
      else if (editingStudentInfo) setEditingStudentInfo(null);
      else if (showPortfolioModal) setShowPortfolioModal(null);
      else if (showReportModal) setShowReportModal(false);
      else if (extraTimeTarget) setExtraTimeTarget(null);
      else if (showCandidatesModal) setShowCandidatesModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Load Initial Data
  const loadData = async (forceRefresh = false, silent = false) => {
    try {
      if (!silent) setLoading(true);
      const reqInit = forceRefresh ? { headers: { 'X-Bypass-Cache': '1' } } : undefined;
      const [resUsers, resClasses, resContests, resOnline] = await Promise.all([
        apiFetch(`${serverUrl}/api/users`, reqInit),
        apiFetch(`${serverUrl}/api/classes`, reqInit),
        apiFetch(`${serverUrl}/api/contests`, reqInit),
        apiFetch(`${serverUrl}/api/users/online`, reqInit)
      ]);

      if (resUsers.ok) setUsers(await resUsers.json());
      if (resClasses.ok) {
        const clsData = await resClasses.json();
        const sorted = Array.isArray(clsData) ? [...clsData].sort((a, b) => {
          const numA = parseInt(String(a.name || '').match(/^(\d+)/)?.[1] || (a.grade != null ? String(a.grade) : '999'), 10);
          const numB = parseInt(String(b.name || '').match(/^(\d+)/)?.[1] || (b.grade != null ? String(b.grade) : '999'), 10);
          if (numA !== numB) return numA - numB;
          return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
        }) : [];
        setClasses(sorted);
        if (sorted.length > 0) {
          setSingleForm(prev => ({ ...prev, classId: sorted[0].id }));
          setBatchClassId(sorted[0].id);
        }
      }
      if (resContests.ok) {
        const cts = await resContests.json();
        setContests(cts);
        if (cts.length > 0 && !selectedContestId) {
          // Select running contest or first contest
          const running = cts.find((c: Contest) => c.status === 'running');
          setSelectedContestId(running ? running.id : cts[0].id);
        }
      }
      if (resOnline.ok) {
        setOnlineList(await resOnline.json());
      }
    } catch (e) {
      console.error('Lỗi tải dữ liệu học sinh:', e);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useCacheRevalidate(['/api/users', '/api/classes', '/api/contests'], () => {
    void loadData(false, true);
  }, '/teacher/students');

  useEffect(() => {
    loadData();
  }, [serverUrl]);

  // Socket updates for real-time online presence
  useEffect(() => {
    if (!socket) return;
    const handleOnlineUpdate = (list: OnlineClient[]) => {
      setOnlineList(list);
    };
    const handleAttendanceUpdate = (data: any) => {
      if (data.contestId === selectedContestId) {
        loadAttendance(selectedContestId);
      }
    };

    socket.on('users:online_update', handleOnlineUpdate);
    socket.on('contest:attendance_changed', handleAttendanceUpdate);

    return () => {
      socket.off('users:online_update', handleOnlineUpdate);
      socket.off('contest:attendance_changed', handleAttendanceUpdate);
    };
  }, [socket, selectedContestId]);

  // Load Attendance for selected contest
  const loadAttendance = async (contestId: string, forceRefresh = false) => {
    if (!contestId) return;
    try {
      setLoadingAttendance(true);
      const reqInit = forceRefresh ? { headers: { 'X-Bypass-Cache': '1' } } : undefined;
      const res = await apiFetch(`${serverUrl}/api/contests/${contestId}/attendance`, reqInit);
      if (res.ok) {
        setAttendanceList(await res.json());
      }
    } catch (e) {
      console.error('Lỗi tải danh sách điểm danh:', e);
    } finally {
      setLoadingAttendance(false);
    }
  };

  useEffect(() => {
    if (selectedContestId) {
      loadAttendance(selectedContestId);
    }
  }, [selectedContestId]);

  useEffect(() => {
    const onCosmeticsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || !detail.userId) return;
      const targetId = String(detail.userId);
      const nextEquipped = detail.equippedCosmetics || detail.equipped || null;
      setUsers(prev =>
        prev.map(u =>
          String(u.id) === targetId
            ? ({
                ...u,
                avatarUrl: detail.avatarUrl !== undefined ? detail.avatarUrl : (u as any).avatarUrl,
                equippedCosmetics: nextEquipped !== null ? nextEquipped : (u as any).equippedCosmetics
              } as User)
            : u
        )
      );
    };
    window.addEventListener('schooljudge:profile-cosmetics-updated', onCosmeticsUpdated);
    return () => window.removeEventListener('schooljudge:profile-cosmetics-updated', onCosmeticsUpdated);
  }, []);

  const handleDeleteStudentAvatar = (student: User) => {
    setConfirmDialog({
      title: 'Xác nhận xóa ảnh đại diện',
      message: `Xóa ảnh đại diện tải lên của học sinh "${student.fullName || student.username}"? Ảnh trên đĩa sẽ bị xóa vĩnh viễn và đặt lại về mặc định.`,
      onConfirm: async () => {
        const res = await apiFetch(`${serverUrl}/api/admin/users/${student.id}/avatar`, {
          method: 'DELETE'
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          showToast('error', errData.error || 'Không thể xóa ảnh đại diện của học sinh.');
          return;
        }
        setUsers(prev =>
          prev.map(u => (u.id === student.id ? ({ ...u, avatarUrl: null } as User) : u))
        );
        showToast('success', 'Đã xóa ảnh đại diện của học sinh.');
      }
    });
  };

  // Students list (exclude teacher/admin host accounts)
  const students = users.filter(u => u.role !== 'host');

  // Filtered Students in Directory
  const filteredStudents = students.filter(s => {
    if (selectedClassFilter !== 'all') {
      const sClasses = Array.isArray(s.classes) && s.classes.length > 0 ? s.classes : (s.classId ? [s.classId] : []);
      if (!sClasses.includes(selectedClassFilter)) return false;
    }
    const isOnline = onlineList.some(o => o.userId === s.id);
    if (selectedStatusFilter === 'online' && !isOnline) return false;
    if (selectedStatusFilter === 'offline' && isOnline) return false;
    if (selectedStatusFilter === 'locked' && !s.isLocked) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = (s.fullName || '').toLowerCase().includes(q);
      const matchUser = (s.username || '').toLowerCase().includes(q);
      return matchName || matchUser;
    }
    return true;
  });

  // Online count
  const onlineCount = students.filter(s => onlineList.some(o => o.userId === s.id)).length;
  const lockedCount = students.filter(s => s.isLocked).length;

  // Selected Contest Object
  const currentContest = contests.find(c => c.id === selectedContestId);

  // Filtered Attendance List
  const filteredAttendance = attendanceList.filter(item => {
    if (attendanceStatusFilter !== 'all' && item.status !== attendanceStatusFilter) return false;
    if (attendanceSearch.trim()) {
      const q = attendanceSearch.toLowerCase();
      const matchName = (item.fullName || '').toLowerCase().includes(q);
      const matchUser = (item.username || '').toLowerCase().includes(q);
      return matchName || matchUser;
    }
    return true;
  });

  // Attendance counts
  const presentCount = attendanceList.filter(a => a.status === 'present').length;
  const absentExcusedCount = attendanceList.filter(a => a.status === 'absent_excused').length;
  const absentUnexcusedCount = attendanceList.filter(a => a.status === 'absent_unexcused').length;
  const submittedCount = attendanceList.filter(a => a.status === 'submitted').length;
  const suspendedCount = attendanceList.filter(a => a.status === 'suspended').length;

  // --- Handlers: Directory ---
  const handleAddSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleForm.username.trim()) {
      showToast('error', 'Vui lòng nhập tên đăng nhập');
      return;
    }
    const chosenClasses = singleForm.classes.length > 0
      ? singleForm.classes
      : (singleForm.classId ? [singleForm.classId] : (classes[0]?.id ? [classes[0].id] : []));

    try {
      const res = await apiFetch(`${serverUrl}/api/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: singleForm.username.trim().toLowerCase(),
          fullName: singleForm.fullName.trim() || singleForm.username.trim(),
          classId: chosenClasses[0] || classes[0]?.id,
          classes: chosenClasses,
          password: singleForm.password || '123456',
          sbd: singleForm.sbd.trim(),
          room: singleForm.room.trim(),
          computerNumber: singleForm.computerNumber.trim(),
          role: 'user'
        })
      });
      if (res.ok) {
        const data = await res.json();
        const finalPwd = data.password || data.temporaryPassword || singleForm.password;
        await navigator.clipboard.writeText(`${singleForm.username.trim().toLowerCase()}\t${finalPwd}`).catch(() => {});
        showToast('success', `Tạo thành công tài khoản ${singleForm.username.trim().toLowerCase()} (MK: ${finalPwd}, đã sao chép).`);
        setShowAddSingleModal(false);
        setSingleForm({ username: '', fullName: '', classId: classes[0]?.id || '', classes: [], password: '123456', sbd: '', room: '', computerNumber: '' });
        loadData();
      } else {
        const err = await res.json();
        showToast('error', 'Lỗi: ' + (err.error || 'Không thể tạo học sinh'));
      }
    } catch (e: any) {
      showToast('error', 'Lỗi: ' + e.message);
    }
  };

  const getNameFontSize = (name: string): string => {
    const len = (name || '').length;
    if (len > 26) return '8pt';
    if (len > 19) return '9pt';
    return '10.5pt';
  };

  const sanitizeCardVal = (val: any): string => {
    if (val === null || val === undefined) return '';
    const s = String(val).trim();
    if (s === 'undefined' || s === 'null') return '';
    return s;
  };

  const chunkArray = <T,>(arr: T[], size: number): T[][] => {
    const chunks: T[][] = [];
    for (let i = 0; i < arr.length; i += size) {
      chunks.push(arr.slice(i, i + size));
    }
    return chunks;
  };

  const handleOpenEditInfo = (student: User) => {
    setEditingStudentInfo(student);
    setEditInfoForm({
      fullName: student.fullName || student.username,
      sbd: student.sbd || '',
      room: student.room || '',
      computerNumber: student.computerNumber || ''
    });
  };

  const handleSaveStudentInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudentInfo) return;
    try {
      const res = await apiFetch(`${serverUrl}/api/users/${editingStudentInfo.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: editInfoForm.fullName.trim(),
          sbd: editInfoForm.sbd.trim(),
          room: editInfoForm.room.trim(),
          computerNumber: editInfoForm.computerNumber.trim()
        })
      });
      if (res.ok) {
        setEditingStudentInfo(null);
        loadData();
      } else {
        const err = await res.json();
        showToast('error', 'Lỗi: ' + (err.error || 'Không thể cập nhật thông tin'));
      }
    } catch (err: any) {
      showToast('error', 'Lỗi mạng: ' + err.message);
    }
  };

  const handleOpenCardsModal = (targetStudent?: User) => {
    if (targetStudent) {
      setCardTargetMode('student');
      setCardSelectedStudentId(targetStudent.id);
    } else {
      setCardTargetMode('filter');
    }
    if (contests.length > 0 && !cardContestId) {
      const active = contests.find(c => c.status === 'running') || contests[0];
      if (active) {
        setCardContestId(active.id);
        setCardContestTitle(active.title);
        if (active.startTime) {
          setCardExamDate(new Date(active.startTime).toLocaleDateString('vi-VN'));
        }
      }
    }
    setShowCardsModal(true);
  };

  const handleGenerateAndPrintCards = (targetStudents: User[]) => {
    const count = targetStudents.length;
    if (count === 0) {
      showToast('error', 'Không có thí sinh nào được chọn.');
      return;
    }
    setConfirmDialog({
      title: 'Xác nhận in thẻ dự thi',
      message: `Việc in thẻ sẽ đặt lại mật khẩu của ${count} học sinh. Tiếp tục?`,
      onConfirm: async () => {
        setIsResettingCards(true);
        try {
          const res = await apiFetch(`${serverUrl}/api/students/bulk-reset-passwords-for-cards`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userIds: targetStudents.map(s => s.id),
              contestId: cardContestId || undefined,
              contestTitle: cardContestTitle || undefined
            })
          });
          if (res.ok) {
            const data = await res.json();
            const map: { [userId: string]: string } = {};
            for (const cred of data.credentials || []) {
              map[cred.userId] = cred.password;
            }
            setCardPasswords(prev => ({ ...prev, ...map }));
            setTimeout(() => {
              window.print();
            }, 400);
          } else {
            const err = await res.json();
            showToast('error', 'Lỗi: ' + (err.error || 'Không thể đặt lại mật khẩu in thẻ'));
          }
        } finally {
          setIsResettingCards(false);
        }
      }
    });
  };

  const handleExportPdfCards = (targetStudents: User[]) => {
    const hasUnset = targetStudents.some(s => !cardPasswords[s.id]);
    if (hasUnset) {
      handleGenerateAndPrintCards(targetStudents);
    } else {
      window.print();
    }
  };

  const handleReprintSingleCard = (student: User) => {
    setConfirmDialog({
      title: 'Xác nhận in lại thẻ',
      message: `Việc in lại thẻ sẽ đặt lại mật khẩu của học sinh ${student.fullName}. Tiếp tục?`,
      onConfirm: async () => {
        const res = await apiFetch(`${serverUrl}/api/students/${student.id}/reset-password-for-card`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contestId: cardContestId || undefined,
            contestTitle: cardContestTitle || undefined
          })
        });
        if (res.ok) {
          const data = await res.json();
          setCardPasswords(prev => ({ ...prev, [student.id]: data.credential.password }));
          showToast('success', `Đã cấp mật khẩu mới cho ${student.fullName}: ${data.credential.password}.`);
        } else {
          const err = await res.json();
          showToast('error', 'Lỗi khi cấp lại mật khẩu thẻ: ' + (err.error || ''));
        }
      }
    });
  };

  const handleBatchGenerate = async () => {
    if (batchFrom > batchTo) {
      showToast('error', 'Số bắt đầu phải nhỏ hơn hoặc bằng số kết thúc');
      return;
    }
    const list: any[] = [];
    for (let i = batchFrom; i <= batchTo; i++) {
      const numStr = String(i).padStart(2, '0');
      const uname = `${batchPrefix}${numStr}`.toLowerCase();
      list.push({
        username: uname,
        fullName: `Học sinh ${numStr}`,
        password: batchDefaultPassword,
        classId: batchClassId
      });
    }

    try {
      const res = await apiFetch(`${serverUrl}/api/users/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ students: list, classId: batchClassId })
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.credentials) && data.credentials.length > 0) {
          const text = data.credentials.map((item: any) => `${item.username}\t${item.password || item.temporaryPassword}`).join('\n');
          await navigator.clipboard.writeText(text).catch(() => {});
          showToast('success', `Đã tạo và sao chép ${data.credentials.length} tài khoản vào clipboard.`);
        }
        setShowBatchModal(false);
        loadData();
      } else {
        const err = await res.json();
        showToast('error', 'Lỗi: ' + err.error);
      }
    } catch (e: any) {
      showToast('error', 'Lỗi kết nối: ' + e.message);
    }
  };

  const handleBatchPasteImport = async () => {
    if (!pasteInput.trim()) {
      showToast('error', 'Vui lòng dán danh sách học sinh');
      return;
    }
    const lines = pasteInput.split('\n');
    const parsed: any[] = [];

    lines.forEach((line, idx) => {
      const clean = line.trim();
      if (!clean) return;
      const parts = clean.split(/[\t,;]+/).map(p => p.trim());
      let username = '';
      let fullName = '';
      if (parts.length >= 2) {
        fullName = parts[0];
        username = parts[1];
      } else {
        username = parts[0];
        fullName = parts[0];
      }
      username = username.toLowerCase().replace(/[^a-z0-9_-]/g, '');
      if (username) {
        parsed.push({
          username,
          fullName,
          password: batchDefaultPassword || '123456',
          classId: batchClassId
        });
      }
    });

    if (parsed.length === 0) {
      showToast('error', 'Không nhận diện được học sinh nào. Định dạng mỗi dòng: Họ Và Tên [Tab] TênĐăngNhập');
      return;
    }

    try {
      const res = await apiFetch(`${serverUrl}/api/users/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ students: parsed, classId: batchClassId })
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.credentials) && data.credentials.length > 0) {
          const text = data.credentials.map((item: any) => `${item.username}\t${item.password || item.temporaryPassword}`).join('\n');
          await navigator.clipboard.writeText(text).catch(() => {});
          showToast('success', `Đã tạo và sao chép ${data.credentials.length} tài khoản vào clipboard.`);
        }
        setPasteInput('');
        setShowBatchModal(false);
        loadData();
      } else {
        const err = await res.json();
        showToast('error', 'Lỗi: ' + err.error);
      }
    } catch (e: any) {
      showToast('error', 'Lỗi: ' + e.message);
    }
  };

  const handleToggleLock = async (user: User) => {
    try {
      const res = await apiFetch(`${serverUrl}/api/users/${user.id}/toggle-lock`, { method: 'POST' });
      if (res.ok) {
        loadData();
      }
    } catch (e: any) {
      showToast('error', 'Lỗi: ' + e.message);
    }
  };

  const handleOpenClassEdit = (student: User) => {
    setEditingClassStudent(student);
    const current = Array.isArray(student.classes) && student.classes.length > 0
      ? student.classes
      : (student.classId ? [student.classId] : []);
    setSelectedClassesForStudent([...current]);
  };

  const handleSaveStudentClasses = async () => {
    if (!editingClassStudent) return;
    setIsSavingClasses(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/users/${editingClassStudent.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classes: selectedClassesForStudent,
          classId: selectedClassesForStudent[0] || ''
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast('error', 'Lỗi cập nhật lớp học: ' + (err.error || res.statusText));
        return;
      }
      const updatedUser = await res.json();
      setUsers(prev => prev.map(s => s.id === updatedUser.id ? { ...s, ...updatedUser } : s));
      loadData();
      setEditingClassStudent(null);
      showToast('success', 'Đã cập nhật lớp học cho học sinh.');
    } catch (err: any) {
      showToast('error', 'Không thể kết nối máy chủ: ' + err.message);
    } finally {
      setIsSavingClasses(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showPasswordResetModal) return;
    try {
      const res = await apiFetch(`${serverUrl}/api/users/${showPasswordResetModal.id}/reset-password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: newPasswordInput })
      });
      if (res.ok) {
        const data = await res.json();
        const finalPwd = data.password || data.temporaryPassword || newPasswordInput;
        await navigator.clipboard.writeText(finalPwd).catch(() => {});
        showToast('success', `Mật khẩu mới cho ${showPasswordResetModal.username}: ${finalPwd} (Đã sao chép).`);
        setShowPasswordResetModal(null);
      }
    } catch (e: any) {
      showToast('error', 'Lỗi: ' + e.message);
    }
  };

  const handleDeleteUser = (user: User) => {
    setConfirmDialog({
      title: 'Xác nhận xóa học sinh',
      message: `Bạn có chắc chắn muốn xóa học sinh "${user.fullName}" (${user.username})?`,
      onConfirm: async () => {
        const res = await apiFetch(`${serverUrl}/api/users/${user.id}`, { method: 'DELETE' });
        if (res.ok) {
          loadData();
          showToast('success', `Đã xóa học sinh "${user.fullName}".`);
        } else {
          showToast('error', 'Không thể xóa học sinh.');
        }
      }
    });
  };

  const handleOpenPortfolio = async (user: User) => {
    setShowPortfolioModal(user);
    setLoadingHistory(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/users/${user.id}/history`);
      if (res.ok) {
        setStudentHistory(await res.json());
      }
    } catch (e) {
      console.error('Lỗi tải lịch sử:', e);
    } finally {
      setLoadingHistory(false);
    }
  };

  // --- Handlers: Attendance & Room Control ---
  const handleUpdateStatus = async (userId: string, newStatus: AttendanceStatus, reason?: string) => {
    if (!selectedContestId) return;
    try {
      const res = await apiFetch(`${serverUrl}/api/contests/${selectedContestId}/attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, status: newStatus, reason })
      });
      if (res.ok) {
        loadAttendance(selectedContestId);
      }
    } catch (e: any) {
      showToast('error', 'Lỗi cập nhật điểm danh: ' + e.message);
    }
  };

  const handleApplyExtraTime = async () => {
    if (!selectedContestId || !extraTimeTarget) return;
    try {
      const res = await apiFetch(`${serverUrl}/api/contests/${selectedContestId}/extra-time`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: extraTimeTarget.userId, extraMinutes: extraMinutesInput })
      });
      if (res.ok) {
        showToast('success', `Đã cộng thêm ${extraMinutesInput} phút thi cho ${extraTimeTarget.fullName}`);
        setExtraTimeTarget(null);
        loadAttendance(selectedContestId);
      }
    } catch (e: any) {
      showToast('error', 'Lỗi cộng giờ thi: ' + e.message);
    }
  };

  const handleReopenContest = (item: StudentAttendance) => {
    setConfirmDialog({
      title: 'Mở lại lượt thi',
      message: `Mở lại quyền làm bài thi cho thí sinh "${item.fullName}"?`,
      onConfirm: async () => {
        const res = await apiFetch(`${serverUrl}/api/contests/${selectedContestId}/reopen`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: item.userId })
        });
        if (res.ok) {
          showToast('success', 'Đã mở lại lượt thi thành công');
          loadAttendance(selectedContestId);
        }
      }
    });
  };

  const handleSuspendStudent = (item: StudentAttendance) => {
    setPromptDialog({
      title: 'Đình chỉ thi thí sinh',
      message: `Nhập lý do đình chỉ thi đối với thí sinh "${item.fullName}":`,
      value: 'Vi phạm quy chế phòng thi',
      onConfirm: async (reason: string) => {
        const res = await apiFetch(`${serverUrl}/api/contests/${selectedContestId}/suspend`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: item.userId, reason })
        });
        if (res.ok) {
          showToast('success', `Đã đình chỉ thi đối với "${item.fullName}".`);
          loadAttendance(selectedContestId);
        }
      }
    });
  };

  const handleOpenCandidatesModal = () => {
    if (!currentContest) return;
    // If contest has specific candidateIds, use them. Otherwise, initialize with all students in allowed classes
    if (currentContest.candidateIds && currentContest.candidateIds.length > 0) {
      setSelectedCandidateIds([...currentContest.candidateIds]);
    } else if (currentContest.classIds && currentContest.classIds.length > 0) {
      const allowed = students.filter(s => currentContest.classIds.includes(s.classId)).map(s => s.id);
      setSelectedCandidateIds(allowed);
    } else {
      setSelectedCandidateIds(students.map(s => s.id));
    }
    setShowCandidatesModal(true);
  };

  const handleSaveCandidates = async () => {
    if (!selectedContestId) return;
    try {
      const res = await apiFetch(`${serverUrl}/api/contests/${selectedContestId}/candidates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ candidateIds: selectedCandidateIds })
      });
      if (res.ok) {
        setShowCandidatesModal(false);
        loadData();
        loadAttendance(selectedContestId);
      }
    } catch (e: any) {
      showToast('error', 'Lỗi lưu danh sách thí sinh: ' + e.message);
    }
  };

  return (
    <div style={{ flex: 1, padding: '24px 32px', overflowY: 'auto' }}>
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '22px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Users size={26} color="var(--accent-cyan)" />
            <h1 style={{ fontSize: '1.45rem', fontWeight: 600, margin: 0, }}>
              Quản Lý Học Sinh & Phòng Thi
            </h1>
          </div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Quản trị tài khoản, điểm danh kỳ thi, giám sát máy trạm LAN và can thiệp sự cố phòng máy
          </div>
        </div>

        {/* Master Sub-Tabs Switcher */}
        <div style={{ display: 'flex', background: 'var(--bg-app)', padding: '4px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-medium)', gap: '4px' }}>
          <button
            className={`btn btn-sm ${activeSubTab === 'directory' ? 'btn-primary' : 'btn-outline'}`}
            style={{ border: 'none', padding: '6px 14px' }}
            onClick={() => setActiveSubTab('directory')}
          >
            <Users size={14} /> Danh Sách & Tài Khoản ({students.length})
          </button>
          <button
            className={`btn btn-sm ${activeSubTab === 'attendance' ? 'btn-primary' : 'btn-outline'}`}
            style={{ border: 'none', padding: '6px 14px' }}
            onClick={() => setActiveSubTab('attendance')}
          >
            <UserCheck size={14} /> Điểm Danh & Phòng Thi
          </button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          SUB-TAB 1: DANH SÁCH & TÀI KHOẢN HỌC SINH
          ═══════════════════════════════════════════════════════════════════ */}
      {activeSubTab === 'directory' && (
        <>
          {/* Top Quick Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '20px' }}>
            <div className="glass-panel ccj-hairline" style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '14px', background: 'var(--ccj-surface-container, var(--bg-card))' }}>
              <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(6, 182, 212, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ccj-secondary, var(--accent-cyan))' }}>
                <Users size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--ccj-outline, var(--text-muted))' }}>Tổng Số Học Sinh</div>
                <div className="tabular-nums" style={{ fontSize: '1.4rem', fontWeight: 600, color: 'var(--ccj-on-surface, var(--text-main))' }}>{students.length}</div>
              </div>
            </div>

            <div className="glass-panel ccj-hairline" style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '14px', background: 'var(--ccj-surface-container, var(--bg-card))' }}>
              <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ccj-success, var(--accent-emerald))' }}>
                <Activity size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--ccj-outline, var(--text-muted))' }}>Đang Online LAN</div>
                <div className="tabular-nums" style={{ fontSize: '1.4rem', fontWeight: 600, color: 'var(--ccj-success, var(--accent-emerald))', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--ccj-success, var(--accent-emerald))', display: 'inline-block' }} />
                  {onlineCount} máy
                </div>
              </div>
            </div>

            <div className="glass-panel ccj-hairline" style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '14px', background: 'var(--ccj-surface-container, var(--bg-card))' }}>
              <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(168, 85, 247, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-purple)' }}>
                <Layers size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--ccj-outline, var(--text-muted))' }}>Số Lớp Học</div>
                <div className="tabular-nums" style={{ fontSize: '1.4rem', fontWeight: 600, color: 'var(--ccj-on-surface, var(--text-main))' }}>{classes.length}</div>
              </div>
            </div>

            <div className="glass-panel ccj-hairline" style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: '14px', background: 'var(--ccj-surface-container, var(--bg-card))' }}>
              <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(244, 63, 94, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ccj-error, var(--accent-rose))' }}>
                <Lock size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--ccj-outline, var(--text-muted))' }}>Tài Khoản Bị Khóa</div>
                <div className="tabular-nums" style={{ fontSize: '1.4rem', fontWeight: 600, color: lockedCount > 0 ? 'var(--ccj-error, var(--accent-rose))' : 'var(--ccj-on-surface, inherit)' }}>
                  {lockedCount}
                </div>
              </div>
            </div>
          </div>

          {/* Action Toolbar & Filters */}
          <div className="glass-panel" style={{ padding: '16px 20px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '280px', flexWrap: 'wrap' }}>
              {/* Search box */}
              <div style={{ position: 'relative', width: '240px' }}>
                <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  placeholder="Tìm tên, username"
                  className="input-field"
                  style={{ paddingLeft: '32px', fontSize: '0.84rem', height: '36px' }}
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
              </div>

              {/* Class Filter */}
              <select
                className="input-field"
                style={{ width: '150px', fontSize: '0.84rem', height: '36px' }}
                value={selectedClassFilter}
                onChange={e => setSelectedClassFilter(e.target.value)}
              >
                <option value="all">Tất cả lớp ({classes.length})</option>
                {classes.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>

              {/* Status Filter */}
              <select
                className="input-field"
                style={{ width: '150px', fontSize: '0.84rem', height: '36px' }}
                value={selectedStatusFilter}
                onChange={e => setSelectedStatusFilter(e.target.value as any)}
              >
                <option value="all">Mọi trạng thái</option>
                <option value="online">Đang Online</option>
                <option value="offline">Offline</option>
                <option value="locked">Bị khóa</option>
              </select>
            </div>

            {/* Action buttons */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => handleOpenCardsModal()}
                title="Xuất thẻ dự thi / danh sách tài khoản ra giấy in hoặc Excel"
              >
                <Printer size={14} /> In Thẻ Dự Thi
              </button>

              <button
                className="btn btn-outline btn-sm"
                onClick={() => setShowBatchModal(true)}
              >
                <FileSpreadsheet size={14} /> Tạo Hàng Loạt (hs01-40)
              </button>

              <button
                className="btn btn-primary btn-sm"
                onClick={() => setShowAddSingleModal(true)}
              >
                <Plus size={14} /> Thêm Học Sinh
              </button>
            </div>
          </div>

          {/* Student Table */}
          <div className="glass-panel" style={{ padding: '0', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
              <thead>
                <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border-medium)', color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                  <th style={{ padding: '12px 16px', width: '50px' }}>STT</th>
                  <th style={{ padding: '12px 16px' }}>Họ Và Tên</th>
                  <th style={{ padding: '12px 16px' }}>Tên Đăng Nhập</th>
                  <th style={{ padding: '12px 16px' }}>Lớp</th>
                  <th style={{ padding: '12px 16px' }}>Trạng Thái Máy Trạm LAN</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Thao Tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      Không tìm thấy học sinh nào phù hợp bộ lọc
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s, idx) => {
                    const cls = classes.find(c => c.id === s.classId);
                    const live = onlineList.find(o => o.userId === s.id);
                    return (
                      <tr key={s.id} style={{ borderBottom: '1px solid var(--border-subtle)', background: s.isLocked ? 'rgba(244, 63, 94, 0.04)' : 'transparent' }}>
                        <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                        <td style={{ padding: '12px 16px', fontWeight: 600 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <UserAvatar3D
                              avatarUrl={(s as any).avatarUrl}
                              frameId={(s as any).equippedCosmetics?.avatar_frame}
                              name={s.fullName || s.username}
                              serverUrl={serverUrl}
                              size="sm"
                            />
                            <div>
                              <CodeforcesNameplate
                                name={s.fullName || s.username}
                                nameplateId={(s as any).equippedCosmetics?.nameplate}
                              />
                              {(s.sbd || s.room || s.computerNumber) && (
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', gap: '8px', marginTop: '2px' }}>
                                  {s.sbd && <span>SBD: <strong style={{ color: 'var(--accent-cyan)' }}>{s.sbd}</strong></span>}
                                  {s.room && <span>Phòng: <strong style={{ color: 'var(--text-main)' }}>{s.room}</strong></span>}
                                  {s.computerNumber && <span>Máy: <strong style={{ color: 'var(--text-main)' }}>{s.computerNumber}</strong></span>}
                                </div>
                              )}
                            </div>
                            {s.isLocked && (
                              <span className="badge" style={{ background: 'rgba(244, 63, 94, 0.15)', color: 'var(--accent-rose)', border: '1px solid rgba(244, 63, 94, 0.3)', fontSize: '0.7rem' }}>
                                Bị khóa
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px', fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>
                          {s.username}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            {(() => {
                              const sClasses = Array.isArray(s.classes) && s.classes.length > 0 ? s.classes : (s.classId ? [s.classId] : []);
                              if (sClasses.length === 0) {
                                return (
                                  <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                                    {cls ? cls.name : 'Chưa xếp lớp'}
                                  </span>
                                );
                              }
                              return sClasses.map(cId => {
                                const matched = classes.find(c => c.id === cId || c.name === cId);
                                return (
                                  <span key={cId} className="badge" style={{ background: 'rgba(59, 130, 246, 0.12)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.25)', fontSize: '0.72rem' }}>
                                    {matched ? matched.name : cId}
                                  </span>
                                );
                              });
                            })()}
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          {live ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--accent-emerald)', fontSize: '0.8rem', fontWeight: 600 }}>
                              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'var(--accent-emerald)', boxShadow: '0 0 8px rgba(16, 185, 129, 0.6)' }} />
                              Online • IP: {live.ip || '127.0.0.1'}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                              Offline
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            {typeof (s as any).avatarUrl === 'string' && (s as any).avatarUrl.startsWith('/api/avatars/') && (
                              <button
                                data-testid={`delete-avatar-${s.id}`}
                                className="btn btn-outline btn-sm"
                                style={{
                                  padding: '4px 8px',
                                  fontSize: '0.74rem',
                                  color: 'var(--verdict-wa, #f43f5e)',
                                  borderColor: 'var(--verdict-wa, #f43f5e)'
                                }}
                                onClick={() => handleDeleteStudentAvatar(s)}
                                title="Kiểm duyệt: Xóa ảnh đại diện tải lên của học sinh này"
                              >
                                <ImageOff size={13} /> Xóa Avatar
                              </button>
                            )}
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.74rem', color: 'var(--accent-cyan)' }}
                              onClick={() => handleOpenEditInfo(s)}
                              title="Sửa SBD, phòng thi, máy số"
                            >
                              <Edit2 size={13} /> Sửa TT
                            </button>
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                              onClick={() => handleOpenCardsModal(s)}
                              title="In thẻ dự thi cho thí sinh này"
                            >
                              <Printer size={13} /> In Thẻ
                            </button>
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.74rem', color: 'var(--accent-cyan)' }}
                              onClick={() => handleOpenClassEdit(s)}
                              title="Chỉnh sửa phân lớp học sinh"
                            >
                              <GraduationCap size={13} /> Sửa Lớp
                            </button>
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                              onClick={() => handleOpenPortfolio(s)}
                              title="Xem học bạ & kết quả qua các kỳ thi"
                            >
                              <TrendingUp size={13} /> Học Bạ
                            </button>
                            <button
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                              onClick={() => {
                                setShowPasswordResetModal(s);
                                setNewPasswordInput('123456');
                              }}
                              title="Đổi mật khẩu tài khoản"
                            >
                              <Key size={13} /> Đổi MK
                            </button>
                            <button
                              className={`btn btn-sm ${s.isLocked ? 'btn-primary' : 'btn-outline'}`}
                              style={{ padding: '4px 8px', fontSize: '0.74rem', color: s.isLocked ? '#fff' : 'var(--accent-amber)' }}
                              onClick={() => handleToggleLock(s)}
                              title={s.isLocked ? 'Mở khóa tài khoản' : 'Khóa tài khoản (ngăn đăng nhập)'}
                            >
                              {s.isLocked ? <Unlock size={13} /> : <Lock size={13} />}
                            </button>
                            <button
                              className="btn btn-danger btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                              onClick={() => handleDeleteUser(s)}
                              title="Xóa học sinh"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          SUB-TAB 2: ĐIỂM DANH & ĐIỀU PHỐI KỲ THI
          ═══════════════════════════════════════════════════════════════════ */}
      {activeSubTab === 'attendance' && (
        <>
          {/* Contest Selector Bar */}
          <div className="glass-panel" style={{ padding: '18px 22px', marginBottom: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '320px' }}>
              <Trophy size={20} color="var(--accent-amber)" />
              <div style={{ minWidth: '100px', fontSize: '0.88rem', fontWeight: 600 }}>Chọn Kỳ Thi:</div>
              <select
                className="input-field"
                style={{ flex: 1, height: '40px', fontWeight: 600 }}
                value={selectedContestId}
                onChange={e => setSelectedContestId(e.target.value)}
              >
                {contests.length === 0 && <option value="">(Chưa có kỳ thi nào)</option>}
                {contests.map(c => (
                  <option key={c.id} value={c.id}>
                    [{c.status === 'running' ? 'ĐANG THI' : c.status === 'upcoming' ? 'SẮP THI' : 'ĐÃ KẾT THÚC'}] {c.title} • {c.mode.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                className="btn btn-primary btn-sm"
                onClick={handleOpenCandidatesModal}
                disabled={!selectedContestId}
                title="Chọn danh sách thí sinh được phép vào thi (Theo lớp hoặc từng cá nhân)"
              >
                <UserCheck size={14} /> Cấu Hình Thí Sinh ({attendanceList.length})
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setShowReportModal(true)}
                disabled={!selectedContestId}
                title="Xuất biên bản điểm danh phòng máy & danh sách vắng thi"
              >
                <FileText size={14} /> Xuất Báo Cáo Vắng
              </button>
              <button
                className="btn btn-outline btn-sm"
                onClick={() => selectedContestId && void loadAttendance(selectedContestId, true)}
                title="Làm mới trạng thái"
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>

          {/* Attendance Stats Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '20px' }}>
            <div className="glass-panel" style={{ padding: '14px', borderLeft: '4px solid var(--accent-cyan)' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Tổng Thí Sinh Dự Thi</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 600, marginTop: '2px' }}>{attendanceList.length}</div>
            </div>

            <div className="glass-panel" style={{ padding: '14px', borderLeft: '4px solid var(--accent-emerald)' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Có Mặt (Đang Thi)</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 600, color: 'var(--accent-emerald)', marginTop: '2px' }}>
                {presentCount}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '14px', borderLeft: '4px solid var(--accent-amber)' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Vắng Có Phép</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 600, color: 'var(--accent-amber)', marginTop: '2px' }}>
                {absentExcusedCount}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '14px', borderLeft: '4px solid var(--accent-rose)' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Vắng Không Phép</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 600, color: 'var(--accent-rose)', marginTop: '2px' }}>
                {absentUnexcusedCount}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '14px', borderLeft: '4px solid var(--primary-light)' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Đã Nộp Bài</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 600, color: 'var(--primary-light)', marginTop: '2px' }}>
                {submittedCount}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '14px', borderLeft: '4px solid #ef4444' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Đình Chỉ Thi</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 600, color: '#ef4444', marginTop: '2px' }}>
                {suspendedCount}
              </div>
            </div>
          </div>

          {/* Attendance Search & Status Filter */}
          <div className="glass-panel" style={{ padding: '12px 18px', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '260px' }}>
              <div style={{ position: 'relative', width: '260px' }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  placeholder="Lọc thí sinh theo tên, SBD"
                  className="input-field"
                  style={{ paddingLeft: '32px', height: '34px', fontSize: '0.84rem' }}
                  value={attendanceSearch}
                  onChange={e => setAttendanceSearch(e.target.value)}
                />
              </div>

              <select
                className="input-field"
                style={{ width: '180px', height: '34px', fontSize: '0.84rem' }}
                value={attendanceStatusFilter}
                onChange={e => setAttendanceStatusFilter(e.target.value as any)}
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="present">Có mặt (Đang thi)</option>
                <option value="absent_excused">Vắng (Có phép)</option>
                <option value="absent_unexcused">Vắng (Không phép)</option>
                <option value="submitted">Đã nộp bài</option>
                <option value="suspended">Đình chỉ thi</option>
              </select>
            </div>

            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Nhấp vào trạng thái để điểm danh nhanh • Bấm <strong>+ Giờ Bù</strong> để hỗ trợ sự cố máy
            </div>
          </div>

          {/* Attendance Table */}
          <div className="glass-panel" style={{ padding: '0', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
              <thead>
                <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border-medium)', color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                  <th style={{ padding: '12px 14px', width: '45px' }}>STT</th>
                  <th style={{ padding: '12px 14px' }}>Thí Sinh</th>
                  <th style={{ padding: '12px 14px' }}>Lớp</th>
                  <th style={{ padding: '12px 14px' }}>Máy Con (LAN)</th>
                  <th style={{ padding: '12px 14px' }}>Điểm & Bài Nộp</th>
                  <th style={{ padding: '12px 14px', width: '210px' }}>Trạng Thái Điểm Danh</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right' }}>Xử Lý Sự Cố Phòng Máy</th>
                </tr>
              </thead>
              <tbody>
                {loadingAttendance ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      Đang tải danh sách thí sinh và trạng thái kết nối...
                    </td>
                  </tr>
                ) : filteredAttendance.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      Không có thí sinh nào trong ca thi này. Hãy bấm <strong>"Cấu Hình Thí Sinh"</strong> để chọn học sinh vào thi.
                    </td>
                  </tr>
                ) : (
                  filteredAttendance.map((item, idx) => {
                    const cls = classes.find(c => c.id === item.classId);
                    return (
                      <tr
                        key={item.userId}
                        style={{
                          borderBottom: '1px solid var(--border-subtle)',
                          background: item.status === 'suspended' ? 'rgba(239, 68, 68, 0.08)' :
                                      item.status === 'absent_unexcused' ? 'rgba(244, 63, 94, 0.03)' : 'transparent'
                        }}
                      >
                        <td style={{ padding: '12px 14px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: 600 }}>{item.fullName}</div>
                          <div style={{ fontSize: '0.74rem', fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>
                            {item.username}
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <span className="badge" style={{ background: 'var(--bg-app)', border: '1px solid var(--border-medium)', fontSize: '0.74rem' }}>
                            {cls ? cls.name : 'N/A'}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          {item.isOnline ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--accent-emerald)', fontSize: '0.78rem', fontWeight: 600 }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--accent-emerald)' }} />
                              Online ({item.ip || 'LAN'})
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>
                              Chưa vào phòng thi
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: 600, color: 'var(--accent-amber)' }}>
                            {item.currentScore || 0} điểm
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {item.submissionsCount || 0} lần nộp
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <select
                            className="input-field"
                            style={{
                              height: '32px',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              borderColor: item.status === 'present' ? 'var(--accent-emerald)' :
                                           item.status === 'absent_excused' ? 'var(--accent-amber)' :
                                           item.status === 'absent_unexcused' ? 'var(--accent-rose)' :
                                           item.status === 'submitted' ? 'var(--primary-light)' : '#ef4444'
                            }}
                            value={item.status}
                            onChange={e => handleUpdateStatus(item.userId, e.target.value as AttendanceStatus)}
                          >
                            <option value="present">Có mặt (Đang thi)</option>
                            <option value="absent_excused">Vắng (Có phép)</option>
                            <option value="absent_unexcused">Vắng (Không phép)</option>
                            <option value="submitted">Đã nộp bài</option>
                            <option value="suspended">Đình chỉ thi</option>
                          </select>
                          {item.extraMinutes > 0 && (
                            <div style={{ fontSize: '0.72rem', color: 'var(--accent-cyan)', marginTop: '2px', fontWeight: 600 }}>
                              Được bù: +{item.extraMinutes} phút
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              className="btn btn-outline btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.74rem', color: 'var(--accent-cyan)' }}
                              onClick={() => {
                                setExtraTimeTarget(item);
                                setExtraMinutesInput(5);
                              }}
                              title="Cộng bù thêm giờ thi cho học sinh này khi gặp sự cố máy"
                            >
                              <Timer size={13} /> + Giờ Bù
                            </button>

                            <button
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                              onClick={() => handleReopenContest(item)}
                              title="Mở lại lượt thi nếu học sinh nộp nhầm hoặc đổi máy"
                            >
                              Mở Lại
                            </button>

                            <button
                              className="btn btn-danger btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                              onClick={() => handleSuspendStudent(item)}
                              title="Đình chỉ thi ngay lập tức do vi phạm quy chế"
                            >
                              <ShieldAlert size={13} /> Đình Chỉ
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL: CẤU HÌNH THÍ SINH DỰ THI (CANDIDATE WHITELIST)
          ═══════════════════════════════════════════════════════════════════ */}
      {showCandidatesModal && currentContest && (
        <div className="modal-overlay" onClick={() => setShowCandidatesModal(false)}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{ width: '95%', maxWidth: '780px', maxHeight: '88vh', display: 'flex', flexDirection: 'column', padding: '24px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 600, margin: 0 }}>
                  Cấu Hình Thí Sinh Dự Thi: {currentContest.title}
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Tích chọn những học sinh được phép tham gia ca thi này ({selectedCandidateIds.length}/{students.length} em)
                </div>
              </div>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setShowCandidatesModal(false)}>
                <X size={15} />
              </button>
            </div>

            {/* Quick Actions & Class Filter */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px', background: 'var(--bg-app)', borderRadius: 'var(--radius-sm)', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Lọc theo lớp:</span>
                <select
                  className="input-field"
                  style={{ height: '32px', fontSize: '0.82rem', width: '140px' }}
                  value={candidateClassFilter}
                  onChange={e => setCandidateClassFilter(e.target.value)}
                >
                  <option value="all">Tất cả lớp</option>
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.76rem' }}
                  onClick={() => {
                    const toSelect = students
                      .filter(s => candidateClassFilter === 'all' || s.classId === candidateClassFilter)
                      .map(s => s.id);
                    const merged = Array.from(new Set([...selectedCandidateIds, ...toSelect]));
                    setSelectedCandidateIds(merged);
                  }}
                >
                  <Check size={13} /> Chọn Hết Lớp Này
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ fontSize: '0.76rem' }}
                  onClick={() => {
                    const toRemove = students
                      .filter(s => candidateClassFilter === 'all' || s.classId === candidateClassFilter)
                      .map(s => s.id);
                    setSelectedCandidateIds(selectedCandidateIds.filter(id => !toRemove.includes(id)));
                  }}
                >
                  Bỏ Chọn Lớp Này
                </button>
              </div>
            </div>

            {/* Student Checkbox List */}
            <div style={{ flex: 1, overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '8px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px' }}>
                {students
                  .filter(s => candidateClassFilter === 'all' || s.classId === candidateClassFilter)
                  .map(s => {
                    const isChecked = selectedCandidateIds.includes(s.id);
                    const cls = classes.find(c => c.id === s.classId);
                    return (
                      <label
                        key={s.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '10px',
                          borderRadius: 'var(--radius-sm)',
                          background: isChecked ? 'rgba(6, 182, 212, 0.12)' : 'rgba(255,255,255,0.02)',
                          border: `1px solid ${isChecked ? 'var(--accent-cyan)' : 'var(--border-subtle)'}`,
                          cursor: 'pointer',
                          transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={e => {
                            if (e.target.checked) {
                              setSelectedCandidateIds([...selectedCandidateIds, s.id]);
                            } else {
                              setSelectedCandidateIds(selectedCandidateIds.filter(id => id !== s.id));
                            }
                          }}
                          style={{ width: '16px', height: '16px', accentColor: 'var(--accent-cyan)' }}
                        />
                        <div style={{ overflow: 'hidden' }}>
                          <div style={{ fontWeight: 600, fontSize: '0.84rem', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                            {s.fullName}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'flex', gap: '6px' }}>
                            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>{s.username}</span>
                            <span>•</span>
                            <span>{cls?.name || 'Lớp'}</span>
                          </div>
                        </div>
                      </label>
                    );
                  })}
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', borderTop: '1px solid var(--border-medium)', paddingTop: '14px' }}>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Đã chọn: <strong style={{ color: 'var(--accent-cyan)' }}>{selectedCandidateIds.length} thí sinh</strong> tham gia ca thi
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowCandidatesModal(false)}>
                  Hủy Bỏ
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveCandidates}>
                  <Check size={14} /> Lưu Danh Sách Thí Sinh
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL: CỘNG GIỜ THI BÙ (EXTRA TIME)
          ═══════════════════════════════════════════════════════════════════ */}
      {extraTimeTarget && (
        <div className="modal-overlay" onClick={() => setExtraTimeTarget(null)}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{ width: '100%', maxWidth: '420px', padding: '24px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Timer size={22} color="var(--accent-cyan)" />
                <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0 }}>Cộng Giờ Thi Bù Riêng</h3>
              </div>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setExtraTimeTarget(null)}>
                <X size={15} />
              </button>
            </div>

            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: 1.5 }}>
              Học sinh: <strong style={{ color: 'var(--text-main)' }}>{extraTimeTarget.fullName}</strong> ({extraTimeTarget.username})
              <br />
              Đồng hồ đếm ngược trên máy của học sinh này sẽ tự động nhảy thêm số phút được cộng ngay lập tức.
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
                CHỌN SỐ PHÚT BÙ SỰ CỐ:
              </label>
              <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                {[5, 10, 15, 20].map(mins => (
                  <button
                    key={mins}
                    type="button"
                    className={`btn btn-sm ${extraMinutesInput === mins ? 'btn-primary' : 'btn-outline'}`}
                    style={{ flex: 1, padding: '6px 0' }}
                    onClick={() => setExtraMinutesInput(mins)}
                  >
                    +{mins}p
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.82rem' }}>Hoặc nhập số phút:</span>
                <input
                  type="number"
                  min="1"
                  max="120"
                  className="input-field"
                  style={{ width: '90px', height: '34px' }}
                  value={extraMinutesInput}
                  onChange={e => setExtraMinutesInput(Math.max(1, Number(e.target.value)))}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button className="btn btn-outline btn-sm" onClick={() => setExtraTimeTarget(null)}>Hủy</button>
              <button className="btn btn-primary btn-sm" onClick={handleApplyExtraTime}>
                Xác Nhận Cộng Giờ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL: BÁO CÁO ĐIỂM DANH & VẮNG THI (REPORT)
          ═══════════════════════════════════════════════════════════════════ */}
      {showReportModal && currentContest && (
        <div className="modal-overlay" onClick={() => setShowReportModal(false)}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{ width: '95%', maxWidth: '720px', maxHeight: '90vh', overflowY: 'auto', padding: '26px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FileText size={22} color="var(--primary-light)" />
                <h3 style={{ fontSize: '1.25rem', fontWeight: 600, margin: 0 }}>Biên Bản Điểm Danh & Vắng Thi</h3>
              </div>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setShowReportModal(false)}><X size={15} /></button>
            </div>

            <div style={{ padding: '14px', background: 'var(--bg-app)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-medium)', marginBottom: '18px', fontSize: '0.84rem' }}>
              <div><strong>Kỳ thi:</strong> {currentContest.title}</div>
              <div><strong>Thời gian:</strong> {new Date(currentContest.startTime).toLocaleString('vi-VN')}</div>
              <div><strong>Tổng thí sinh đăng ký:</strong> {attendanceList.length} em</div>
              <div>
                <strong>Tình hình dự thi:</strong> Có mặt: {presentCount} • Vắng có phép: {absentExcusedCount} • Vắng không phép: {absentUnexcusedCount} • Đã nộp: {submittedCount} • Đình chỉ: {suspendedCount}
              </div>
            </div>

            {/* List of absent students */}
            <h4 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '8px' }}>
              Danh Sách Thí Sinh Vắng Thi ({absentExcusedCount + absentUnexcusedCount} em):
            </h4>
            {attendanceList.filter(a => a.status === 'absent_excused' || a.status === 'absent_unexcused').length === 0 ? (
              <div style={{ padding: '16px', textAlign: 'center', color: 'var(--accent-emerald)', background: 'rgba(16, 185, 129, 0.08)', borderRadius: 'var(--radius-sm)', marginBottom: '16px' }}>
                Không có học sinh nào vắng thi (100% tham gia đầy đủ)
              </div>
            ) : (
              <div style={{ border: '1px solid var(--border-medium)', borderRadius: 'var(--radius-sm)', overflow: 'hidden', marginBottom: '16px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border-medium)', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '8px 12px' }}>STT</th>
                      <th style={{ padding: '8px 12px' }}>Họ Và Tên</th>
                      <th style={{ padding: '8px 12px' }}>Tài Khoản</th>
                      <th style={{ padding: '8px 12px' }}>Lớp</th>
                      <th style={{ padding: '8px 12px' }}>Loại Vắng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendanceList
                      .filter(a => a.status === 'absent_excused' || a.status === 'absent_unexcused')
                      .map((a, i) => {
                        const cls = classes.find(c => c.id === a.classId);
                        return (
                          <tr key={a.userId} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '8px 12px' }}>{i + 1}</td>
                            <td style={{ padding: '8px 12px', fontWeight: 600 }}>{a.fullName}</td>
                            <td style={{ padding: '8px 12px', fontFamily: 'var(--font-mono)' }}>{a.username}</td>
                            <td style={{ padding: '8px 12px' }}>{cls?.name || 'N/A'}</td>
                            <td style={{ padding: '8px 12px' }}>
                              {a.status === 'absent_excused' ? (
                                <span style={{ color: 'var(--accent-amber)', fontWeight: 600 }}>Vắng Có Phép</span>
                              ) : (
                                <span style={{ color: 'var(--accent-rose)', fontWeight: 600 }}>Vắng Không Phép</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const text = attendanceList
                    .filter(a => a.status === 'absent_excused' || a.status === 'absent_unexcused')
                    .map((a, i) => `${i + 1}. ${a.fullName} (${a.username}) - ${a.status === 'absent_excused' ? 'Có phép' : 'Không phép'}`)
                    .join('\n');
                  navigator.clipboard.writeText(`BÁO CÁO VẮNG THI: ${currentContest.title}\n${text}`);
                  showToast('success', 'Đã sao chép danh sách vắng thi vào bộ nhớ tạm!');
                }}
              >
                <Copy size={13} /> Sao Chép Danh Sách
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => window.print()}>
                <Printer size={13} /> In Báo Cáo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL: HỌC BẠ & LỊCH SỬ THI TỔNG KẾT
          ═══════════════════════════════════════════════════════════════════ */}
      {showPortfolioModal && (
        <div className="modal-overlay" onClick={() => setShowPortfolioModal(null)}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{ width: '95%', maxWidth: '780px', maxHeight: '88vh', overflowY: 'auto', padding: '26px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <TrendingUp size={22} color="var(--accent-cyan)" />
                <div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 600, margin: 0 }}>
                    Học Bạ Số: {showPortfolioModal.fullName}
                  </h3>
                  <div style={{ fontSize: '0.8rem', color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)' }}>
                    @{showPortfolioModal.username}
                  </div>
                </div>
              </div>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setShowPortfolioModal(null)}><X size={15} /></button>
            </div>

            {loadingHistory ? (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                Đang tổng hợp dữ liệu các kỳ thi...
              </div>
            ) : studentHistory.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                Học sinh này chưa tham gia kỳ thi nào
              </div>
            ) : (
              <div>
                {/* Stats summary */}
                {(() => {
                  const attendedExams = studentHistory.filter(rec =>
                    rec.participated !== false && (
                      rec.participated === true ||
                      rec.status === 'present' ||
                      rec.status === 'submitted' ||
                      (rec.problemsSolved || 0) > 0 ||
                      rec.score > 0
                    )
                  );

                  const avgPercentage = attendedExams.length > 0
                    ? attendedExams.reduce((sum, rec) => {
                        const max = rec.maxScore || rec.totalScore || 100;
                        const pct = rec.scorePercentage !== undefined
                          ? rec.scorePercentage
                          : (max > 0 ? (rec.score / max) * 100 : 0);
                        return sum + pct;
                      }, 0) / attendedExams.length
                    : 0;

                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '20px' }}>
                      <div className="glass-panel" style={{ padding: '12px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Kỳ Thi Đã Tham Gia</div>
                        <div style={{ fontSize: '1.3rem', fontWeight: 600, color: 'var(--accent-cyan)' }}>
                          {attendedExams.length} <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-muted)' }}>/ {studentHistory.length}</span>
                        </div>
                      </div>
                      <div className="glass-panel" style={{ padding: '12px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Trung Bình % Điểm (Đã Thi)</div>
                        <div style={{ fontSize: '1.3rem', fontWeight: 600, color: 'var(--accent-amber)' }}>
                          {attendedExams.length > 0 ? `${avgPercentage.toFixed(1)}%` : '—'}
                        </div>
                      </div>
                      <div className="glass-panel" style={{ padding: '12px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Số Bài Giải Được (AC)</div>
                        <div style={{ fontSize: '1.3rem', fontWeight: 600, color: 'var(--accent-emerald)' }}>
                          {attendedExams.reduce((a, b) => a + (b.problemsSolved || 0), 0)} bài
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* History table */}
                <div style={{ border: '1px solid var(--border-medium)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                    <thead>
                      <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border-medium)', color: 'var(--text-muted)', fontSize: '0.76rem' }}>
                        <th style={{ padding: '10px 14px' }}>Thời Gian</th>
                        <th style={{ padding: '10px 14px' }}>Tên Kỳ Thi</th>
                        <th style={{ padding: '10px 14px' }}>Điểm & Tỷ Lệ %</th>
                        <th style={{ padding: '10px 14px' }}>Thứ Hạng</th>
                        <th style={{ padding: '10px 14px' }}>Bài AC</th>
                        <th style={{ padding: '10px 14px' }}>Trạng Thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studentHistory.map(rec => {
                        const isAttended = rec.participated !== false && (
                          rec.participated === true ||
                          rec.status === 'present' ||
                          rec.status === 'submitted' ||
                          (rec.problemsSolved || 0) > 0 ||
                          rec.score > 0
                        );
                        const max = rec.maxScore || rec.totalScore || 100;
                        const pct = rec.scorePercentage !== undefined
                          ? rec.scorePercentage
                          : (max > 0 ? (rec.score / max) * 100 : 0);

                        return (
                          <tr key={rec.contestId} style={{ borderBottom: '1px solid var(--border-subtle)', opacity: isAttended ? 1 : 0.65 }}>
                            <td style={{ padding: '10px 14px', color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                              {new Date(rec.date).toLocaleDateString('vi-VN')}
                            </td>
                            <td style={{ padding: '10px 14px', fontWeight: 600 }}>{rec.contestTitle}</td>
                            <td style={{ padding: '10px 14px', fontWeight: 600, color: isAttended ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                              {isAttended ? (
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                                  <span>{pct.toFixed(1)}%</span>
                                  <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                                    ({rec.score}/{max}đ)
                                  </span>
                                </div>
                              ) : (
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                  — (Không dự thi)
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '10px 14px' }}>
                              {isAttended && rec.rank > 0 ? (
                                <span className="badge" style={{ background: rec.rank === 1 ? 'rgba(234, 179, 8, 0.2)' : 'var(--bg-app)', color: rec.rank === 1 ? 'var(--medal-gold-text)' : 'inherit' }}>
                                  #{rec.rank}/{rec.totalParticipants}
                                </span>
                              ) : '-'}
                            </td>
                            <td style={{ padding: '10px 14px', color: isAttended ? 'var(--accent-emerald)' : 'var(--text-muted)', fontWeight: 600 }}>
                              {isAttended ? `${rec.problemsSolved}/${rec.totalProblems}` : '-'}
                            </td>
                            <td style={{ padding: '10px 14px' }}>
                              {rec.status === 'present' || rec.status === 'submitted' ? (
                                <span style={{ color: 'var(--accent-emerald)', fontSize: '0.78rem' }}>Đã thi</span>
                              ) : rec.status === 'suspended' ? (
                                <span style={{ color: '#ef4444', fontSize: '0.78rem' }}>Đình chỉ</span>
                              ) : (
                                <span style={{ color: 'var(--accent-rose)', fontSize: '0.78rem' }}>Vắng thi</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL: CHỈNH SỬA THÔNG TIN THÍ SINH (SBD, PHÒNG, MÁY)
          ═══════════════════════════════════════════════════════════════════ */}
      {editingStudentInfo && (
        <div className="modal-overlay" onClick={() => setEditingStudentInfo(null)}>
          <div className="glass-panel" role="dialog" aria-modal="true" style={{ width: '100%', maxWidth: '440px', padding: '24px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Edit2 size={18} color="var(--primary-light)" />
                <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0 }}>Sửa Thông Tin Thí Sinh</h3>
              </div>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setEditingStudentInfo(null)}><X size={15} /></button>
            </div>

            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '14px' }}>
              Tài khoản: <strong style={{ color: 'var(--accent-cyan)' }}>@{editingStudentInfo.username}</strong>
            </div>

            <form noValidate onSubmit={handleSaveStudentInfo}>
              <div style={{ marginBottom: '12px' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>HỌ VÀ TÊN</label>
                <input
                  autoFocus
                  type="text"
                  className="input-field"
                  value={editInfoForm.fullName}
                  onChange={e => setEditInfoForm({ ...editInfoForm, fullName: e.target.value })}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginBottom: '18px' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>SBD</label>
                  <input
                    type="text"
                    placeholder="VD: SBD01"
                    className="input-field"
                    value={editInfoForm.sbd}
                    onChange={e => setEditInfoForm({ ...editInfoForm, sbd: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>PHÒNG THI</label>
                  <input
                    type="text"
                    placeholder="VD: Lab 1"
                    className="input-field"
                    value={editInfoForm.room}
                    onChange={e => setEditInfoForm({ ...editInfoForm, room: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>MÁY SỐ</label>
                  <input
                    type="text"
                    placeholder="VD: May-05"
                    className="input-field"
                    value={editInfoForm.computerNumber}
                    onChange={e => setEditInfoForm({ ...editInfoForm, computerNumber: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditingStudentInfo(null)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm">Lưu Thay Đổi</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL: IN THẺ DỰ THI PHÒNG MÁY LAN (A4 10 THẺ - 90x55mm)
          ═══════════════════════════════════════════════════════════════════ */}
      {showCardsModal && (() => {
        const targetCardsStudents = (() => {
          if (cardTargetMode === 'student') {
            return cardSelectedStudentId
              ? filteredStudents.filter(s => s.id === cardSelectedStudentId)
              : (filteredStudents.length > 0 ? [filteredStudents[0]] : []);
          }
          if (cardTargetMode === 'class' && cardSelectedClassId !== 'all') {
            return filteredStudents.filter(s => {
              const cIds = Array.isArray(s.classes) && s.classes.length > 0 ? s.classes : [s.classId];
              return cIds.includes(cardSelectedClassId);
            });
          }
          return filteredStudents;
        })();

        const cardPages = chunkArray(targetCardsStudents, 10);

        return (
          <div className="modal-overlay exam-print-modal" onClick={() => setShowCardsModal(false)}>
            <div
              className="glass-panel"
              role="dialog"
              aria-modal="true"
              style={{ width: '96%', maxWidth: '1000px', maxHeight: '92vh', overflowY: 'auto', padding: '24px' }}
              onClick={e => e.stopPropagation()}
            >
              {/* Controls bar: Hidden when printing */}
              <div className="no-print">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Printer size={22} color="var(--primary-light)" />
                    <div>
                      <h3 style={{ fontSize: '1.25rem', fontWeight: 600, margin: 0 }}>In Thẻ Dự Thi Phòng Máy LAN</h3>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        Khổ chuẩn 90x55 mm • 10 thẻ / trang A4 • Mật khẩu ngẫu nhiên 6 ký tự bảo mật
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleGenerateAndPrintCards(targetCardsStudents)}
                      disabled={isResettingCards || targetCardsStudents.length === 0}
                      title="Tạo mật khẩu ngẫu nhiên mới và mở hộp thoại in"
                    >
                      <Printer size={14} /> {isResettingCards ? 'Đang tạo mật khẩu...' : 'Sinh Mật Khẩu & In Thẻ'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleExportPdfCards(targetCardsStudents)}
                      disabled={isResettingCards || targetCardsStudents.length === 0}
                      title="In / Lưu thành file PDF chuẩn A4"
                    >
                      <FileDown size={14} /> Xuất PDF
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setShowCardsModal(false)}>
                      <X size={15} />
                    </button>
                  </div>
                </div>

                {/* Scope & Card Settings */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', background: 'var(--bg-app)', padding: '14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-medium)', marginBottom: '16px' }}>
                  {/* Scope Selector */}
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                      ĐỐI TƯỢNG IN THẺ
                    </label>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <button
                        type="button"
                        className={`btn btn-xs ${cardTargetMode === 'filter' ? 'btn-primary' : 'btn-outline'}`}
                        style={{ fontSize: '0.72rem', flex: 1 }}
                        onClick={() => setCardTargetMode('filter')}
                      >
                        Bộ Lọc ({filteredStudents.length})
                      </button>
                      <button
                        type="button"
                        className={`btn btn-xs ${cardTargetMode === 'class' ? 'btn-primary' : 'btn-outline'}`}
                        style={{ fontSize: '0.72rem', flex: 1 }}
                        onClick={() => setCardTargetMode('class')}
                      >
                        Theo Lớp
                      </button>
                      <button
                        type="button"
                        className={`btn btn-xs ${cardTargetMode === 'student' ? 'btn-primary' : 'btn-outline'}`}
                        style={{ fontSize: '0.72rem', flex: 1 }}
                        onClick={() => setCardTargetMode('student')}
                      >
                        1 Học Sinh
                      </button>
                    </div>
                  </div>

                  {/* Class / Student selector if in corresponding mode */}
                  {cardTargetMode === 'class' && (
                    <div>
                      <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                        CHỌN LỚP HỌC
                      </label>
                      <select
                        className="input-field"
                        style={{ height: '32px', fontSize: '0.8rem' }}
                        value={cardSelectedClassId}
                        onChange={e => setCardSelectedClassId(e.target.value)}
                      >
                        <option value="all">Tất cả các lớp</option>
                        {classes.map(c => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {cardTargetMode === 'student' && (
                    <div>
                      <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                        CHỌN HỌC SINH
                      </label>
                      <select
                        className="input-field"
                        style={{ height: '32px', fontSize: '0.8rem' }}
                        value={cardSelectedStudentId}
                        onChange={e => setCardSelectedStudentId(e.target.value)}
                      >
                        {filteredStudents.map(s => (
                          <option key={s.id} value={s.id}>{s.fullName} (@{s.username})</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* School Name */}
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                      TÊN TRƯỜNG HỌC
                    </label>
                    <input
                      type="text"
                      className="input-field"
                      style={{ height: '32px', fontSize: '0.8rem' }}
                      value={cardSchoolName}
                      onChange={e => setCardSchoolName(e.target.value)}
                    />
                  </div>

                  {/* Contest Selection & Title */}
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                      KỲ THI
                    </label>
                    <select
                      className="input-field"
                      style={{ height: '32px', fontSize: '0.8rem' }}
                      value={cardContestId}
                      onChange={e => {
                        const cid = e.target.value;
                        setCardContestId(cid);
                        const c = contests.find(item => item.id === cid);
                        if (c) {
                          setCardContestTitle(c.title);
                          if (c.startTime) {
                            setCardExamDate(new Date(c.startTime).toLocaleDateString('vi-VN'));
                          }
                        }
                      }}
                    >
                      <option value="">(Tùy chỉnh tên kỳ thi)</option>
                      {contests.map(c => (
                        <option key={c.id} value={c.id}>{c.title}</option>
                      ))}
                    </select>
                  </div>

                  {/* Contest Title Text */}
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                      TIÊU ĐỀ IN TRÊN THẺ
                    </label>
                    <input
                      type="text"
                      className="input-field"
                      style={{ height: '32px', fontSize: '0.8rem' }}
                      value={cardContestTitle}
                      onChange={e => setCardContestTitle(e.target.value)}
                    />
                  </div>

                  {/* Exam Date */}
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                      NGÀY THI
                    </label>
                    <input
                      type="text"
                      className="input-field"
                      style={{ height: '32px', fontSize: '0.8rem' }}
                      value={cardExamDate}
                      onChange={e => setCardExamDate(e.target.value)}
                    />
                  </div>
                </div>

                {/* Informational banner */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'rgba(59, 130, 246, 0.08)', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(59, 130, 246, 0.2)', marginBottom: '16px', fontSize: '0.78rem' }}>
                  <div style={{ color: 'var(--text-secondary)' }}>
                    ℹ️ Số lượng: <strong style={{ color: 'var(--accent-cyan)' }}>{targetCardsStudents.length} học sinh</strong> ({cardPages.length} trang A4, 10 thẻ/trang). Mật khẩu ngẫu nhiên 6 ký tự sẽ tự động được cấp khi bấm <strong>"Sinh Mật Khẩu & In Thẻ"</strong>.
                  </div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                    Khổ thẻ: <strong>90 × 55 mm</strong> (2 cột × 5 hàng)
                  </div>
                </div>
              </div>

              {/* PRINT & PREVIEW ROOT */}
              <div className="print-root">
                <style dangerouslySetInnerHTML={{ __html: `
                  @media screen {
                    .screen-cards-preview {
                      display: grid;
                      grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
                      gap: 16px;
                      padding: 10px 0;
                    }
                    .screen-card-wrapper {
                      position: relative;
                    }
                    .screen-card-actions {
                      display: flex;
                      justify-content: flex-end;
                      margin-bottom: 4px;
                    }
                  }
                  @media print {
                    @page {
                      size: A4 portrait;
                      margin: 8mm 10mm;
                    }
                    html, body {
                      margin: 0 !important;
                      padding: 0 !important;
                      background: #ffffff !important;
                      color: #000000 !important;
                    }
                    body * {
                      visibility: hidden;
                    }
                    .print-root, .print-root * {
                      visibility: visible;
                    }
                    .print-root {
                      position: absolute;
                      left: 0;
                      top: 0;
                      width: 100%;
                      margin: 0;
                      padding: 0;
                      background: #ffffff !important;
                    }
                    .no-print {
                      display: none !important;
                    }
                    .screen-cards-preview {
                      display: block !important;
                    }
                    .print-page {
                      display: grid !important;
                      grid-template-columns: 90mm 90mm !important;
                      grid-auto-rows: 55mm !important;
                      justify-content: center !important;
                      align-content: start !important;
                      page-break-after: always !important;
                      break-after: page !important;
                      margin: 0 auto !important;
                      padding: 0 !important;
                    }
                    .print-page:last-child {
                      page-break-after: avoid !important;
                      break-after: avoid !important;
                    }
                    .exam-card-item {
                      width: 90mm !important;
                      height: 55mm !important;
                      box-sizing: border-box !important;
                      border: 1px dashed #555 !important;
                      padding: 3.5mm 4.5mm !important;
                      page-break-inside: avoid !important;
                      break-inside: avoid !important;
                      background: #ffffff !important;
                      color: #000000 !important;
                      display: flex !important;
                      flex-direction: column !important;
                      justify-content: space-between !important;
                      overflow: hidden !important;
                      font-family: Arial, "Helvetica Neue", "Segoe UI", sans-serif !important;
                    }
                  }
                ` }} />

                {targetCardsStudents.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    Không có học sinh nào phù hợp tiêu chí chọn
                  </div>
                ) : (
                  <div>
                    {cardPages.map((pageStudents, pageIdx) => (
                      <div key={`page-${pageIdx}`} className="print-page screen-cards-preview">
                        {pageStudents.map(student => {
                          const cls = classes.find(c => c.id === student.classId);
                          const sbd = sanitizeCardVal(student.sbd);
                          const room = sanitizeCardVal(student.room);
                          const computerNumber = sanitizeCardVal(student.computerNumber);
                          const pwd = cardPasswords[student.id];

                          return (
                            <div key={student.id} className="screen-card-wrapper">
                              {/* On-screen quick reprint action button */}
                              <div className="screen-card-actions no-print">
                                <button
                                  type="button"
                                  className="btn btn-outline btn-xs"
                                  style={{ fontSize: '0.68rem', padding: '2px 6px', color: 'var(--accent-amber)' }}
                                  onClick={() => handleReprintSingleCard(student)}
                                  title="Đặt lại mật khẩu riêng cho thí sinh này và in lại thẻ"
                                >
                                  <RefreshCw size={10} /> In lại thẻ em này
                                </button>
                              </div>

                              {/* 90x55 mm Physical Card Container */}
                              <div
                                className="exam-card-item"
                                style={{
                                  width: '100%',
                                  maxWidth: '380px',
                                  height: '210px',
                                  boxSizing: 'border-box',
                                  border: '1px dashed #666',
                                  borderRadius: '3px',
                                  padding: '12px 14px',
                                  background: '#ffffff',
                                  color: '#000000',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  justifyContent: 'space-between',
                                  fontFamily: 'Arial, "Helvetica Neue", "Segoe UI", sans-serif',
                                  boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
                                }}
                              >
                                {/* Header: Trường, Kỳ thi, Thẻ Dự Thi, Ngày */}
                                <div style={{ borderBottom: '1px solid #222', paddingBottom: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                  <div style={{ maxWidth: '65%' }}>
                                    <div style={{ fontSize: '7.5pt', fontWeight: 600, textTransform: 'uppercase', lineHeight: 1.15, color: '#000' }}>
                                      {sanitizeCardVal(cardSchoolName) || 'TRƯỜNG THCS & THPT CAO BÁ QUÁT'}
                                    </div>
                                    <div style={{ fontSize: '6.8pt', color: '#333', marginTop: '2px', fontWeight: 600 }}>
                                      {sanitizeCardVal(cardContestTitle) || 'KỲ THI TRÊN MÁY PHÒNG LAB'}
                                    </div>
                                  </div>
                                  <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: '8.5pt', fontWeight: 600, letterSpacing: '0.5px', color: '#000' }}>
                                      THẺ DỰ THI
                                    </div>
                                    <div style={{ fontSize: '6.5pt', color: '#444' }}>
                                      Ngày: {sanitizeCardVal(cardExamDate) || new Date().toLocaleDateString('vi-VN')}
                                    </div>
                                  </div>
                                </div>

                                {/* Body: Student Information */}
                                <div style={{ margin: '4px 0' }}>
                                  <div
                                    style={{
                                      fontSize: getNameFontSize(student.fullName),
                                      fontWeight: 600,
                                      color: '#000',
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      lineHeight: 1.2
                                    }}
                                  >
                                    {sanitizeCardVal(student.fullName || student.username)}
                                  </div>
                                  <div style={{ fontSize: '7.2pt', color: '#222', marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '3px 10px', lineHeight: 1.2 }}>
                                    <span>Lớp: <strong style={{ color: '#000' }}>{sanitizeCardVal(cls?.name || 'N/A')}</strong></span>
                                    {sbd && <span>SBD: <strong style={{ color: '#000' }}>{sbd}</strong></span>}
                                    {room && <span>Phòng: <strong style={{ color: '#000' }}>{room}</strong></span>}
                                    {computerNumber && <span>Máy: <strong style={{ color: '#000' }}>{computerNumber}</strong></span>}
                                  </div>
                                </div>

                                {/* Credentials Box: Center, prominent, high-contrast B&W */}
                                <div
                                  style={{
                                    border: '1.2px solid #000',
                                    borderRadius: '3px',
                                    padding: '6px 10px',
                                    background: '#fafafa',
                                    margin: '3px 0',
                                    display: 'flex',
                                    justifyContent: 'space-around',
                                    alignItems: 'center'
                                  }}
                                >
                                  <div style={{ textAlign: 'center' }}>
                                    <div style={{ fontSize: '6.5pt', fontWeight: 600, color: '#444', textTransform: 'uppercase' }}>Tên Đăng Nhập</div>
                                    <div style={{ fontSize: '11.5pt', fontWeight: 600, fontFamily: 'Consolas, "Courier New", monospace', color: '#000', letterSpacing: '0.5px' }}>
                                      {sanitizeCardVal(student.username)}
                                    </div>
                                  </div>
                                  <div style={{ width: '1px', height: '22px', background: '#999' }}></div>
                                  <div style={{ textAlign: 'center' }}>
                                    <div style={{ fontSize: '6.5pt', fontWeight: 600, color: '#444', textTransform: 'uppercase' }}>Mật Khẩu</div>
                                    <div style={{ fontSize: '12pt', fontWeight: 600, fontFamily: 'Consolas, "Courier New", monospace', color: '#000', letterSpacing: '1px' }}>
                                      {pwd || '••••••'}
                                    </div>
                                  </div>
                                </div>

                                {/* Footer: Note & Brand */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '0.5px solid #ccc', paddingTop: '3px', fontSize: '6pt', color: '#555' }}>
                                  <span>* Thí sinh bảo mật mật khẩu • Đăng nhập máy thi phòng LAN</span>
                                  <span style={{ fontWeight: 600 }}>ChauCaoJudge</span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL: THÊM HỌC SINH ĐƠN LẺ
          ═══════════════════════════════════════════════════════════════════ */}
      {showAddSingleModal && (
        <div className="modal-overlay" onClick={() => setShowAddSingleModal(false)}>
          <div className="glass-panel" role="dialog" aria-modal="true" style={{ width: '100%', maxWidth: '440px', padding: '26px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 600, margin: 0 }}>Thêm Học Sinh Mới</h3>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setShowAddSingleModal(false)}><X size={15} /></button>
            </div>

            <form noValidate onSubmit={handleAddSingle}>
              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '6px' }}>HỌ VÀ TÊN</label>
                <input
                  autoFocus
                  type="text"
                  placeholder="Ví dụ: Nguyễn Văn An"
                  className="input-field"
                  value={singleForm.fullName}
                  onChange={e => setSingleForm({ ...singleForm, fullName: e.target.value })}
                  required
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '6px' }}>TÊN ĐĂNG NHẬP (USERNAME)</label>
                <input
                  type="text"
                  placeholder="Ví dụ: an_nv hoặc hs01"
                  className="input-field"
                  value={singleForm.username}
                  onChange={e => setSingleForm({ ...singleForm, username: e.target.value })}
                  required
                />
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '6px' }}>
                  LỚP HỌC (Một học sinh có thể tham gia nhiều lớp)
                </label>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', maxHeight: '120px', overflowY: 'auto', padding: '8px', background: 'var(--bg-app)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  {classes.map(c => {
                    const isChecked = singleForm.classes.includes(c.id);
                    return (
                      <label key={c.id} style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '4px 8px',
                        borderRadius: '4px',
                        background: isChecked ? 'rgba(59, 130, 246, 0.2)' : 'var(--bg-surface)',
                        border: `1px solid ${isChecked ? 'var(--primary)' : 'var(--border-subtle)'}`,
                        cursor: 'pointer',
                        fontSize: '0.78rem'
                      }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={e => {
                            const next = e.target.checked
                              ? [...singleForm.classes, c.id]
                              : singleForm.classes.filter(x => x !== c.id);
                            setSingleForm({ ...singleForm, classes: next, classId: next[0] || '' });
                          }}
                        />
                        <span>{c.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div style={{ marginBottom: '20px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginBottom: '14px' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>SBD</label>
                  <input
                    type="text"
                    placeholder="VD: SBD01"
                    className="input-field"
                    value={singleForm.sbd}
                    onChange={e => setSingleForm({ ...singleForm, sbd: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>PHÒNG THI</label>
                  <input
                    type="text"
                    placeholder="VD: Lab 1"
                    className="input-field"
                    value={singleForm.room}
                    onChange={e => setSingleForm({ ...singleForm, room: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>MÁY SỐ</label>
                  <input
                    type="text"
                    placeholder="VD: May-05"
                    className="input-field"
                    value={singleForm.computerNumber}
                    onChange={e => setSingleForm({ ...singleForm, computerNumber: e.target.value })}
                  />
                </div>
              </div>

                <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '6px' }}>MẬT KHẨU BAN ĐẦU</label>
                <input
                  type="text"
                  className="input-field"
                  value={singleForm.password}
                  onChange={e => setSingleForm({ ...singleForm, password: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowAddSingleModal(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm">Tạo Tài Khoản</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL: TẠO HÀNG LOẠT (BATCH HS01..HS40 / EXCEL)
          ═══════════════════════════════════════════════════════════════════ */}
      {showBatchModal && (
        <div className="modal-overlay" onClick={() => setShowBatchModal(false)}>
          <div className="glass-panel" role="dialog" aria-modal="true" style={{ width: '100%', maxWidth: '580px', padding: '26px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 600, margin: 0 }}>Tạo Tài Khoản Học Sinh Hàng Loạt</h3>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setShowBatchModal(false)}><X size={15} /></button>
            </div>

            {/* Target Class & Password */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>CHỌN LỚP</label>
                <select className="input-field" value={batchClassId} onChange={e => setBatchClassId(e.target.value)}>
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: '4px' }}>MẬT KHẨU MẶC ĐỊNH</label>
                <input
                  type="text"
                  className="input-field"
                  value={batchDefaultPassword}
                  onChange={e => setBatchDefaultPassword(e.target.value)}
                />
              </div>
            </div>

            {/* Method 1: Range Generation */}
            <div style={{ padding: '14px', background: 'var(--bg-app)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-medium)', marginBottom: '16px' }}>
              <strong style={{ fontSize: '0.86rem', display: 'block', marginBottom: '8px' }}>
                Cách 1: Tạo Tự Động Theo Dải Số (hs01 - hs40)
              </strong>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '90px' }}>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Tiền tố</label>
                  <input
                    type="text"
                    className="input-field"
                    value={batchPrefix}
                    onChange={e => setBatchPrefix(e.target.value)}
                    style={{ height: '34px' }}
                  />
                </div>
                <div style={{ width: '80px' }}>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Từ số</label>
                  <input
                    type="number"
                    className="input-field"
                    value={batchFrom}
                    onChange={e => setBatchFrom(Number(e.target.value))}
                    style={{ height: '34px' }}
                  />
                </div>
                <div style={{ width: '80px' }}>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Đến số</label>
                  <input
                    type="number"
                    className="input-field"
                    value={batchTo}
                    onChange={e => setBatchTo(Number(e.target.value))}
                    style={{ height: '34px' }}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ alignSelf: 'flex-end', height: '34px' }}
                  onClick={handleBatchGenerate}
                >
                  Tạo {batchTo - batchFrom + 1} Tài Khoản
                </button>
              </div>
            </div>

            {/* Method 2: Paste from Excel */}
            <div style={{ padding: '14px', background: 'var(--bg-app)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-medium)', marginBottom: '16px' }}>
              <strong style={{ fontSize: '0.86rem', display: 'block', marginBottom: '4px' }}>
                Cách 2: Dán Danh Sách Từ Excel
              </strong>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                Định dạng mỗi dòng: Họ Và Tên [Tab] TênĐăngNhập
              </div>
              <textarea
                className="input-field"
                style={{ height: '110px', fontSize: '0.82rem', fontFamily: 'var(--font-mono)' }}
                placeholder="Nguyễn Văn A	hs01&#10;Trần Thị B	hs02"
                value={pasteInput}
                onChange={e => setPasteInput(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ marginTop: '8px', width: '100%' }}
                onClick={handleBatchPasteImport}
              >
                Nhập Danh Sách Này
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL: RESET MẬT KHẨU
          ═══════════════════════════════════════════════════════════════════ */}
      {/* ═══════════════════════════════════════════════════════════════════
          MODAL: CHỈNH SỬA PHÂN LỚP HỌC SINH
          ═══════════════════════════════════════════════════════════════════ */}
      {editingClassStudent && (
        <div className="modal-overlay" onClick={() => setEditingClassStudent(null)}>
          <div className="glass-panel" role="dialog" aria-modal="true" style={{ width: '100%', maxWidth: '460px', padding: '24px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <GraduationCap size={22} color="var(--accent-cyan)" />
                <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0 }}>Chỉnh Sửa Lớp Học</h3>
              </div>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setEditingClassStudent(null)}><X size={15} /></button>
            </div>

            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '14px' }}>
              Học sinh: <strong style={{ color: 'var(--text-main)' }}>{editingClassStudent.fullName}</strong> (@{editingClassStudent.username})
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'block', marginBottom: '6px', fontWeight: 600 }}>
                DANH SÁCH LỚP / NHÓM HỌC TẬP (CÓ THỂ CHỌN NHIỀU LỚP):
              </label>
              <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '8px 12px', background: 'var(--bg-app)' }}>
                {classes.length === 0 ? (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '10px 0' }}>
                    Chưa có lớp học nào trong hệ thống.
                  </div>
                ) : (
                  classes.map(clsItem => {
                    const isChecked = selectedClassesForStudent.includes(clsItem.id);
                    return (
                      <label key={clsItem.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 0', cursor: 'pointer', fontSize: '0.82rem', borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={e => {
                            if (e.target.checked) {
                              setSelectedClassesForStudent([...selectedClassesForStudent, clsItem.id]);
                            } else {
                              setSelectedClassesForStudent(selectedClassesForStudent.filter(x => x !== clsItem.id));
                            }
                          }}
                        />
                        <span style={{ fontWeight: isChecked ? 600 : 400, color: isChecked ? 'var(--accent-cyan)' : 'var(--text-main)' }}>
                          {clsItem.name} {clsItem.grade ? `(Khối ${clsItem.grade})` : ''}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditingClassStudent(null)}>Hủy</button>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveStudentClasses} disabled={isSavingClasses}>
                {isSavingClasses ? 'Đang lưu...' : 'Lưu Thay Đổi'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showPasswordResetModal && (
        <div className="modal-overlay" onClick={() => setShowPasswordResetModal(null)}>
          <div className="glass-panel" role="dialog" aria-modal="true" style={{ width: '100%', maxWidth: '380px', padding: '24px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Key size={20} color="var(--accent-amber)" />
                <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0 }}>Đổi Mật Khẩu Học Sinh</h3>
              </div>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setShowPasswordResetModal(null)}><X size={15} /></button>
            </div>

            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '14px' }}>
              Học sinh: <strong>{showPasswordResetModal.fullName}</strong> (@{showPasswordResetModal.username})
            </div>

            <form noValidate onSubmit={handleResetPassword}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>MẬT KHẨU MỚI</label>
                <input
                  autoFocus
                  type="text"
                  className="input-field"
                  value={newPasswordInput}
                  onChange={e => setNewPasswordInput(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowPasswordResetModal(null)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm">Lưu Mật Khẩu</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmDialog && (
        <div className="modal-overlay" onClick={() => !confirmBusy && setConfirmDialog(null)} style={{ zIndex: 10000 }}>
          <div className="glass-panel" role="dialog" aria-modal="true" style={{ width: '100%', maxWidth: '440px', padding: '22px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>{confirmDialog.title}</h3>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" disabled={confirmBusy} onClick={() => setConfirmDialog(null)}>
                <X size={14} />
              </button>
            </div>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '18px', lineHeight: 1.5 }}>
              {confirmDialog.message}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="btn btn-outline" disabled={confirmBusy} onClick={() => setConfirmDialog(null)}>Hủy</button>
              <button
                type="button"
                className="btn btn-primary"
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

      {promptDialog && (
        <div className="modal-overlay" onClick={() => !confirmBusy && setPromptDialog(null)} style={{ zIndex: 10000 }}>
          <div className="glass-panel" role="dialog" aria-modal="true" style={{ width: '100%', maxWidth: '460px', padding: '22px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>{promptDialog.title}</h3>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" disabled={confirmBusy} onClick={() => setPromptDialog(null)}>
                <X size={14} />
              </button>
            </div>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '10px' }}>{promptDialog.message}</p>
            <input
              autoFocus
              type="text"
              className="input-field"
              value={promptDialog.value}
              onChange={e => setPromptDialog(prev => prev ? { ...prev, value: e.target.value } : null)}
              style={{ marginBottom: '16px' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="btn btn-outline" disabled={confirmBusy} onClick={() => setPromptDialog(null)}>Hủy</button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await promptDialog.onConfirm(promptDialog.value);
                    setPromptDialog(null);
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
            zIndex: 10001,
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
