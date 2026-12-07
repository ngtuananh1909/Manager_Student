import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { apiFetch, getAccessToken } from '../../lib/api';
import { useCacheRevalidate } from '../../lib/apiCache';
import {
  RoadmapStage,
  RoadmapLesson,
  RoadmapTopic,
  RoadmapClassMatrixResponse,
  RoadmapClassMatrixStudentRow,
  Problem,
  ClassGroup,
  User
} from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import { MathText } from '../../components/MathText';
import { AppModal } from '../../components/ui';
import { ProblemStatementReader } from '../../components/shared';
import {
  RoadmapOverviewVideoModal,
  RoadmapVideoItem,
  RoadmapVideoScopeType
} from '../../components/RoadmapOverviewVideoModal';
import {
  Compass,
  Play,
  Plus,
  Trash2,
  Edit3,
  X,
  Search,
  Check,
  BookOpen,
  Code2,
  Trophy,
  Clock,
  Users,
  Eye,
  Copy,
  Download,
  AlertTriangle,
  Flag,
  Pin,
  HelpCircle,
  RefreshCw,
  CheckCircle2,
  Layers,
  GitBranch,
  Film,
  Upload,
  FolderOpen,
  HardDrive,
  Lightbulb
} from 'lucide-react';

interface ClassPacingEntry {
  targetWeek: number;
  note?: string;
  updatedAt?: string;
}

interface AntiRoteFlagItem {
  id: string | number;
  userId: string;
  topicId?: string;
  loaiCo?: string;
  mau?: 'do' | 'vang' | string;
  lyDo?: string;
  trangThai?: string;
  taoLuc?: string;
  fullName?: string;
  username?: string;
}

interface UnregisteredVideoFile {
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  modifiedAt: string;
}

function formatVideoSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

const MAX_ROADMAP_WEEK = 26;

function inferGradeFromClass(cls?: ClassGroup | null): number | null {
  if (!cls) return null;
  if (typeof cls.grade === 'number' && !Number.isNaN(cls.grade) && cls.grade > 0) {
    return cls.grade;
  }
  const m = (cls.name || '').trim().match(/^(\d{1,2})/);
  if (m) {
    const g = Number(m[1]);
    if (g >= 1 && g <= 12) return g;
  }
  return null;
}

function escapeCsvCell(raw: unknown): string {
  let str = raw === null || raw === undefined ? '' : String(raw);
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const RoadmapManager: React.FC = () => {
  const { serverUrl } = useNetwork();

  // Tab mode
  const [activeTab, setActiveTab] = useState<'curriculum' | 'matrix' | 'topics' | 'videos'>('curriculum');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  // 1. Curriculum State
  const [stages, setStages] = useState<RoadmapStage[]>([]);
  const [selectedStageId, setSelectedStageId] = useState<string>('stage-1');
  const [lessons, setLessons] = useState<RoadmapLesson[]>([]);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [cloningLessonId, setCloningLessonId] = useState<string | null>(null);

  // Search & filter for curriculum lessons
  const [lessonSearch, setLessonSearch] = useState('');
  const [filterWeek, setFilterWeek] = useState<number | 'all'>('all');
  const [filterPriority, setFilterPriority] = useState<'all' | 'MUST' | 'NICE_TO_HAVE'>('all');

  // Stage edit modal
  const [isStageModalOpen, setIsStageModalOpen] = useState(false);
  const [stageForm, setStageForm] = useState<Partial<RoadmapStage>>({});

  // Lesson create/edit modal
  const [isLessonModalOpen, setIsLessonModalOpen] = useState(false);
  const [lessonForm, setLessonForm] = useState<Partial<RoadmapLesson>>({});
  const [explanationStepInput, setExplanationStepInput] = useState('');
  const [hintInput, setHintInput] = useState('');

  // Student Preview modal
  const [previewLesson, setPreviewLesson] = useState<Partial<RoadmapLesson> | null>(null);
  const [previewProblemCode, setPreviewProblemCode] = useState<string | null>(null);
  const closePreviewModal = useCallback(() => {
    setPreviewLesson(null);
    setPreviewProblemCode(null);
  }, []);

  // Roadmap Video Library & Player modal state
  const [roadmapVideos, setRoadmapVideos] = useState<RoadmapVideoItem[]>([]);
  const [unregisteredVideoFiles, setUnregisteredVideoFiles] = useState<UnregisteredVideoFile[]>([]);
  const [videoDirPath, setVideoDirPath] = useState<string>('');
  const [videosLoading, setVideosLoading] = useState<boolean>(false);
  const [videoScopeFilter, setVideoScopeFilter] = useState<'all' | RoadmapVideoScopeType>('all');
  const [videoSearch, setVideoSearch] = useState<string>('');
  const [previewVideo, setPreviewVideo] = useState<RoadmapVideoItem | null>(null);

  // Add / Edit Video modal state
  const [isVideoModalOpen, setIsVideoModalOpen] = useState<boolean>(false);
  const [videoModalMode, setVideoModalMode] = useState<'upload' | 'local' | 'edit'>('upload');
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [videoTitleInput, setVideoTitleInput] = useState<string>('');
  const [videoDescInput, setVideoDescInput] = useState<string>('');
  const [videoScopeInput, setVideoScopeInput] = useState<RoadmapVideoScopeType>('week');
  const [videoStageInput, setVideoStageInput] = useState<string>('stage-1');
  const [videoWeekInput, setVideoWeekInput] = useState<number>(1);
  const [videoLessonInput, setVideoLessonInput] = useState<string>('');
  const [videoSelectedFile, setVideoSelectedFile] = useState<File | null>(null);
  const [videoLocalFileName, setVideoLocalFileName] = useState<string>('');
  const [videoDragActive, setVideoDragActive] = useState<boolean>(false);
  const [videoSaving, setVideoSaving] = useState<boolean>(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState<{ loaded: number; total: number; percent: number } | null>(null);
  const videoUploadXhrRef = useRef<XMLHttpRequest | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);

  // Delete Video confirmation modal
  const [deleteVideoTarget, setDeleteVideoTarget] = useState<RoadmapVideoItem | null>(null);
  const [deletePhysicalFile, setDeletePhysicalFile] = useState<boolean>(false);
  const [deletingVideo, setDeletingVideo] = useState<boolean>(false);

  const fetchRoadmapVideos = useCallback(async (showSpinner = false) => {
    if (!serverUrl) return;
    if (showSpinner) setVideosLoading(true);
    try {
      const [listRes, unregRes] = await Promise.all([
        apiFetch(`${serverUrl}/api/roadmap/videos?includeMissing=1`, { cache: 'no-store' }),
        apiFetch(`${serverUrl}/api/roadmap/videos/unregistered`, { cache: 'no-store' })
      ]);
      if (listRes.ok) {
        const data = await listRes.json();
        setRoadmapVideos(Array.isArray(data?.videos) ? data.videos : []);
      }
      if (unregRes.ok) {
        const data = await unregRes.json();
        setUnregisteredVideoFiles(Array.isArray(data?.files) ? data.files : []);
        if (typeof data?.videoDir === 'string') setVideoDirPath(data.videoDir);
      }
    } catch {
      // keep previous video list on transient network errors
    } finally {
      if (showSpinner) setVideosLoading(false);
    }
  }, [serverUrl]);

  useEffect(() => {
    void fetchRoadmapVideos(false);
  }, [fetchRoadmapVideos]);

  useEffect(() => {
    return () => {
      if (videoUploadXhrRef.current) {
        try {
          videoUploadXhrRef.current.abort();
        } catch {}
        videoUploadXhrRef.current = null;
      }
    };
  }, []);

  const activeOverviewVideo = useMemo(() => {
    const overviews = roadmapVideos.filter((v) => v.scopeType === 'overview' && v.fileExists !== false);
    if (overviews.length === 0) return null;
    const sorted = [...overviews].sort((a, b) => {
      if (Boolean(a.isBuiltin) !== Boolean(b.isBuiltin)) return a.isBuiltin ? 1 : -1;
      return String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt));
    });
    return sorted[0];
  }, [roadmapVideos]);

  const maxVideoWeek = useMemo(() => {
    return Math.max(42, ...lessons.map((l) => Number(l.week) || 1));
  }, [lessons]);

  const lessonsInSelectedVideoWeek = useMemo(() => {
    return lessons.filter((l) => Number(l.week) === videoWeekInput);
  }, [lessons, videoWeekInput]);

  const filteredRoadmapVideos = useMemo(() => {
    const q = videoSearch.trim().toLowerCase();
    return roadmapVideos.filter((v) => {
      if (videoScopeFilter !== 'all' && v.scopeType !== videoScopeFilter) return false;
      if (!q) return true;
      const haystack = `${v.title} ${v.description} ${v.fileName} ${v.originalFileName} ${v.stageId || ''} ${v.lessonId || ''} ${v.week ? `tuan ${v.week} tuần ${v.week}` : ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [roadmapVideos, videoScopeFilter, videoSearch]);

  const getVideoScopeBadge = useCallback(
    (v: RoadmapVideoItem): { label: string; bg: string; color: string; border: string } => {
      if (v.scopeType === 'overview') {
        return {
          label: 'Tổng quan Lộ trình',
          bg: 'var(--primary-subtle)',
          color: 'var(--primary)',
          border: 'var(--primary)'
        };
      }
      if (v.scopeType === 'week') {
        return {
          label: `Tuần ${v.week || 1}`,
          bg: 'rgba(6, 182, 212, 0.12)',
          color: 'var(--accent-cyan)',
          border: 'rgba(6, 182, 212, 0.4)'
        };
      }
      if (v.scopeType === 'stage') {
        const stg = stages.find((s) => s.id === v.stageId);
        return {
          label: stg ? `Giai đoạn ${stg.order}: ${stg.title}` : `Giai đoạn ${v.stageId || ''}`,
          bg: 'rgba(16, 185, 129, 0.12)',
          color: 'var(--accent-emerald)',
          border: 'rgba(16, 185, 129, 0.4)'
        };
      }
      const les = lessons.find((l) => l.id === v.lessonId);
      return {
        label: les ? `Bài ${les.id}: ${les.title}` : `Bài ${v.lessonId || ''}`,
        bg: 'rgba(245, 158, 11, 0.12)',
        color: 'var(--accent-amber)',
        border: 'rgba(245, 158, 11, 0.4)'
      };
    },
    [stages, lessons]
  );

  const openAddVideoModal = useCallback(
    (mode: 'upload' | 'local' = 'upload', preselectedFileName?: string) => {
      setVideoModalMode(mode);
      setEditingVideoId(null);
      const defaultTitle = preselectedFileName
        ? preselectedFileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim()
        : '';
      setVideoTitleInput(defaultTitle);
      setVideoDescInput('');
      setVideoScopeInput('week');
      setVideoStageInput(stages[0]?.id || 'stage-1');
      setVideoWeekInput(1);
      setVideoLessonInput(lessons[0]?.id || '');
      setVideoSelectedFile(null);
      setVideoLocalFileName(preselectedFileName || unregisteredVideoFiles[0]?.fileName || '');
      setVideoUploadProgress(null);
      setIsVideoModalOpen(true);
    },
    [stages, lessons, unregisteredVideoFiles]
  );

  const openEditVideoModal = useCallback(
    (v: RoadmapVideoItem) => {
      setVideoModalMode('edit');
      setEditingVideoId(v.id);
      setVideoTitleInput(v.title);
      setVideoDescInput(v.description || '');
      setVideoScopeInput(v.scopeType);
      setVideoStageInput(v.stageId || stages[0]?.id || 'stage-1');
      setVideoWeekInput(v.week || 1);
      setVideoLessonInput(v.lessonId || lessons[0]?.id || '');
      setVideoSelectedFile(null);
      setVideoLocalFileName(v.fileName);
      setVideoUploadProgress(null);
      setIsVideoModalOpen(true);
    },
    [stages, lessons]
  );

  const handleCloseVideoModal = useCallback(() => {
    if (videoSaving) return;
    setIsVideoModalOpen(false);
    setVideoSelectedFile(null);
    setVideoUploadProgress(null);
  }, [videoSaving]);

  const handlePickVideoFile = useCallback((file: File | null) => {
    if (!file) return;
    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!['.mp4', '.webm', '.m4v', '.mov'].includes(ext)) {
      showToast('error', 'Chỉ hỗ trợ video định dạng .mp4, .webm, .m4v hoặc .mov.');
      return;
    }
    setVideoSelectedFile(file);
    setVideoTitleInput((prev) => {
      if (prev.trim()) return prev;
      return file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
    });
  }, [showToast]);

  const handleAbortVideoUpload = useCallback(() => {
    if (videoUploadXhrRef.current) {
      try {
        videoUploadXhrRef.current.abort();
      } catch {}
      videoUploadXhrRef.current = null;
    }
    setVideoSaving(false);
    setVideoUploadProgress(null);
    showToast('error', 'Đã hủy tải video lên.');
  }, [showToast]);

  const handleSubmitVideoModal = useCallback(async () => {
    const trimmedTitle = videoTitleInput.trim();
    if (!trimmedTitle) {
      showToast('error', 'Vui lòng nhập tiêu đề cho video.');
      return;
    }
    if (videoScopeInput === 'stage' && !videoStageInput) {
      showToast('error', 'Vui lòng chọn Giai đoạn gắn video.');
      return;
    }
    if (videoScopeInput === 'lesson' && !videoLessonInput) {
      showToast('error', 'Vui lòng chọn Bài học gắn video.');
      return;
    }

    const metaPayload = {
      title: trimmedTitle,
      description: videoDescInput.trim(),
      scopeType: videoScopeInput,
      stageId: videoScopeInput === 'stage' ? videoStageInput : null,
      week: videoScopeInput === 'week' ? videoWeekInput : null,
      lessonId: videoScopeInput === 'lesson' ? videoLessonInput : null
    };

    if (videoModalMode === 'edit' && editingVideoId) {
      setVideoSaving(true);
      try {
        const res = await apiFetch(`${serverUrl}/api/roadmap/videos/${encodeURIComponent(editingVideoId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(metaPayload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast('error', data?.error || 'Không thể cập nhật thông tin video.');
          return;
        }
        showToast('success', 'Đã cập nhật thông tin video.');
        setIsVideoModalOpen(false);
        await fetchRoadmapVideos(false);
      } catch (err: any) {
        showToast('error', err?.message || 'Lỗi kết nối khi cập nhật video.');
      } finally {
        setVideoSaving(false);
      }
      return;
    }

    if (videoModalMode === 'local') {
      if (!videoLocalFileName) {
        showToast('error', 'Vui lòng chọn file video có sẵn trong thư mục video/.');
        return;
      }
      setVideoSaving(true);
      try {
        const res = await apiFetch(`${serverUrl}/api/roadmap/videos/register-local`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...metaPayload,
            fileName: videoLocalFileName
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast('error', data?.error || 'Không thể gắn file video có sẵn.');
          return;
        }
        showToast('success', 'Đã thêm video vào thư viện lộ trình!');
        setIsVideoModalOpen(false);
        await fetchRoadmapVideos(false);
      } catch (err: any) {
        showToast('error', err?.message || 'Lỗi kết nối khi gắn video.');
      } finally {
        setVideoSaving(false);
      }
      return;
    }

    // Upload mode (raw binary streaming via XHR for real progress + zero RAM bloat)
    if (!videoSelectedFile) {
      showToast('error', 'Vui lòng chọn file video (.mp4 / .webm / .m4v / .mov) để tải lên.');
      return;
    }

    setVideoSaving(true);
    setVideoUploadProgress({ loaded: 0, total: videoSelectedFile.size, percent: 0 });

    const params = new URLSearchParams();
    params.set('fileName', videoSelectedFile.name);
    params.set('title', metaPayload.title);
    params.set('description', metaPayload.description);
    params.set('scopeType', metaPayload.scopeType);
    if (metaPayload.stageId) params.set('stageId', metaPayload.stageId);
    if (metaPayload.week !== null) params.set('week', String(metaPayload.week));
    if (metaPayload.lessonId) params.set('lessonId', metaPayload.lessonId);

    const uploadUrl = `${serverUrl}/api/roadmap/videos/upload?${params.toString()}`;

    await new Promise<void>((resolve) => {
      const xhr = new XMLHttpRequest();
      videoUploadXhrRef.current = xhr;
      xhr.open('POST', uploadUrl, true);
      const token = getAccessToken();
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.setRequestHeader('X-Access-Token', token);
      }
      xhr.setRequestHeader('Content-Type', videoSelectedFile.type || 'application/octet-stream');

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const pct = Math.min(100, Math.round((ev.loaded / ev.total) * 100));
          setVideoUploadProgress({ loaded: ev.loaded, total: ev.total, percent: pct });
        }
      };

      xhr.onload = async () => {
        videoUploadXhrRef.current = null;
        let data: any = {};
        try {
          data = JSON.parse(xhr.responseText || '{}');
        } catch {}
        if (xhr.status >= 200 && xhr.status < 300) {
          showToast('success', 'Đã tải video lên máy chủ và xuất bản cho học sinh!');
          setIsVideoModalOpen(false);
          setVideoSelectedFile(null);
          setVideoUploadProgress(null);
          setVideoSaving(false);
          await fetchRoadmapVideos(false);
        } else {
          showToast('error', data?.error || `Tải video thất bại (HTTP ${xhr.status}).`);
          setVideoSaving(false);
          setVideoUploadProgress(null);
        }
        resolve();
      };

      xhr.onerror = () => {
        videoUploadXhrRef.current = null;
        showToast('error', 'Mất kết nối tới máy chủ trong khi tải video lên.');
        setVideoSaving(false);
        setVideoUploadProgress(null);
        resolve();
      };

      xhr.onabort = () => {
        videoUploadXhrRef.current = null;
        resolve();
      };

      xhr.send(videoSelectedFile);
    });
  }, [
    videoTitleInput,
    videoDescInput,
    videoScopeInput,
    videoStageInput,
    videoWeekInput,
    videoLessonInput,
    videoModalMode,
    editingVideoId,
    videoLocalFileName,
    videoSelectedFile,
    serverUrl,
    showToast,
    fetchRoadmapVideos
  ]);

  const handleConfirmDeleteVideo = useCallback(async () => {
    if (!deleteVideoTarget) return;
    setDeletingVideo(true);
    try {
      const qs = deletePhysicalFile ? '?deleteFile=1' : '';
      const res = await apiFetch(
        `${serverUrl}/api/roadmap/videos/${encodeURIComponent(deleteVideoTarget.id)}${qs}`,
        { method: 'DELETE' }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', data?.error || 'Không thể xóa video.');
        return;
      }
      showToast(
        'success',
        data?.deletedFile ? 'Đã xóa video khỏi danh sách và ổ cứng máy chủ.' : 'Đã gỡ video khỏi danh sách hiển thị.'
      );
      setDeleteVideoTarget(null);
      await fetchRoadmapVideos(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Lỗi kết nối khi xóa video.');
    } finally {
      setDeletingVideo(false);
    }
  }, [deleteVideoTarget, deletePhysicalFile, serverUrl, showToast, fetchRoadmapVideos]);

  // Problem assign modal (for lesson or topic or checkpoint)
  const [assignTarget, setAssignTarget] = useState<{ type: 'lesson' | 'topic' | 'checkpoint'; id: string; title: string } | null>(null);
  const [selectedProblemCodes, setSelectedProblemCodes] = useState<string[]>([]);
  const [problemSearchQuery, setProblemSearchQuery] = useState('');

  // 2. Class Matrix, Classes, Users, Anti-Rote Flags, Class Pacing
  const [matrixData, setMatrixData] = useState<RoadmapClassMatrixResponse | null>(null);
  const [matrixLoading, setMatrixLoading] = useState(false);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [antiRoteFlags, setAntiRoteFlags] = useState<AntiRoteFlagItem[]>([]);
  const [classPacing, setClassPacing] = useState<Record<string, ClassPacingEntry>>({});

  // Matrix Filters
  const [filterGrade, setFilterGrade] = useState<string>('all');
  const [filterClassId, setFilterClassId] = useState<string>('all');
  const [matrixAlertFilter, setMatrixAlertFilter] = useState<'all' | 'attention' | 'stuck' | 'flagged'>('all');
  const [matrixSearch, setMatrixSearch] = useState<string>('');

  // Class Pacing Form
  const [pacingClassId, setPacingClassId] = useState<string>('');
  const [pacingTargetWeek, setPacingTargetWeek] = useState<number>(1);
  const [pacingNote, setPacingNote] = useState<string>('');
  const [savingPacing, setSavingPacing] = useState<boolean>(false);

  // 3. Legacy Topics State
  const [legacyTopics, setLegacyTopics] = useState<RoadmapTopic[]>([]);
  const [isTopicModalOpen, setIsTopicModalOpen] = useState(false);
  const [currentTopic, setCurrentTopic] = useState<Partial<RoadmapTopic>>({
    title: '',
    description: '',
    guide: '',
    level: 'Cơ bản',
    order: 1,
    problemCodes: []
  });

  const fetchPacingAndClasses = useCallback(async () => {
    try {
      const [resClasses, resPacing] = await Promise.all([
        apiFetch(`${serverUrl}/api/classes`).catch(() => null),
        apiFetch(`${serverUrl}/api/roadmap/class-pacing`).catch(() => null)
      ]);
      if (resClasses && resClasses.ok) {
        const clsList: ClassGroup[] = await resClasses.json();
        const validClasses = Array.isArray(clsList) ? clsList : [];
        setClasses(validClasses);
        setPacingClassId(prev => prev || validClasses[0]?.id || '');
      }
      if (resPacing && resPacing.ok) {
        const pJson = await resPacing.json();
        const pacingMap = (pJson && typeof pJson.pacing === 'object' && pJson.pacing) ? pJson.pacing : {};
        setClassPacing(pacingMap);
      }
    } catch (err) {
      console.error('Error loading classes/pacing:', err);
    }
  }, [serverUrl]);

  const fetchInitialData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [resStages, resLessons, resProbs, resTopics] = await Promise.all([
        apiFetch(`${serverUrl}/api/roadmap/stages`),
        apiFetch(`${serverUrl}/api/roadmap/lessons`),
        apiFetch(`${serverUrl}/api/problems`),
        apiFetch(`${serverUrl}/api/roadmap`)
      ]);

      if (resStages.ok) {
        const sData = await resStages.json();
        setStages(Array.isArray(sData) ? sData : []);
        setSelectedStageId(prev => {
          if (prev && Array.isArray(sData) && sData.some((s: RoadmapStage) => s.id === prev)) return prev;
          return sData[0]?.id || 'stage-1';
        });
      }
      if (resLessons.ok) {
        setLessons(await resLessons.json());
      }
      if (resProbs.ok) {
        setProblems(await resProbs.json());
      }
      if (resTopics.ok) {
        setLegacyTopics(await resTopics.json());
      }
      await fetchPacingAndClasses();
    } catch (err) {
      console.error('Error fetching roadmap manager data:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [serverUrl, fetchPacingAndClasses]);

  const fetchMatrix = useCallback(async (silent = false) => {
    try {
      if (!silent) setMatrixLoading(true);
      const [resMatrix, resClasses, resUsers, resFlags, resPacing] = await Promise.all([
        apiFetch(`${serverUrl}/api/roadmap/class-matrix`),
        apiFetch(`${serverUrl}/api/classes`).catch(() => null),
        apiFetch(`${serverUrl}/api/users`).catch(() => null),
        apiFetch(`${serverUrl}/api/anti-rote/flags?trangThai=mo`).catch(() => null),
        apiFetch(`${serverUrl}/api/roadmap/class-pacing`).catch(() => null)
      ]);

      if (resMatrix.ok) {
        setMatrixData(await resMatrix.json());
      }
      if (resClasses && resClasses.ok) {
        const clsList = await resClasses.json();
        const validClasses = Array.isArray(clsList) ? clsList : [];
        setClasses(validClasses);
        setPacingClassId(prev => prev || validClasses[0]?.id || '');
      }
      if (resUsers && resUsers.ok) {
        const uList = await resUsers.json();
        setUsersList(Array.isArray(uList) ? uList : []);
      }
      if (resFlags && resFlags.ok) {
        const fList = await resFlags.json();
        setAntiRoteFlags(Array.isArray(fList) ? fList : []);
      }
      if (resPacing && resPacing.ok) {
        const pJson = await resPacing.json();
        setClassPacing(pJson && typeof pJson.pacing === 'object' && pJson.pacing ? pJson.pacing : {});
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (!silent) setMatrixLoading(false);
    }
  }, [serverUrl]);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  // Sync pacing form fields when selected pacing class or classPacing map changes
  useEffect(() => {
    if (!pacingClassId) return;
    const existing = classPacing[pacingClassId];
    if (existing) {
      setPacingTargetWeek(existing.targetWeek || 1);
      setPacingNote(existing.note || '');
    } else {
      setPacingTargetWeek(1);
      setPacingNote('');
    }
  }, [pacingClassId, classPacing]);

  useCacheRevalidate(
    ['/api/roadmap', '/api/classes', '/api/anti-rote/flags'],
    () => {
      fetchInitialData(true);
      if (activeTab === 'matrix') {
        fetchMatrix(true);
      }
    },
    '/teacher/roadmap'
  );

  // Reload helpers
  const reloadLessons = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/roadmap/lessons`);
      if (res.ok) setLessons(await res.json());
    } catch (e) {
      console.error(e);
    }
  };

  const reloadStages = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/roadmap/stages`);
      if (res.ok) setStages(await res.json());
    } catch (e) {
      console.error(e);
    }
  };

  // Lookups
  const classById = useMemo(() => new Map(classes.map(c => [c.id, c])), [classes]);
  const userById = useMemo(() => new Map(usersList.map(u => [u.id, u])), [usersList]);
  const lessonById = useMemo(() => new Map(lessons.map(l => [l.id, l])), [lessons]);
  const stageById = useMemo(() => new Map(stages.map(s => [s.id, s])), [stages]);
  const problemByCode = useMemo(() => {
    const map = new Map<string, Problem>();
    problems.forEach(p => {
      if (p.code) map.set(p.code.toUpperCase(), p);
    });
    return map;
  }, [problems]);

  // Available Grades sorted numerically
  const availableGrades = useMemo(() => {
    const set = new Set<number>();
    classes.forEach(c => {
      const g = inferGradeFromClass(c);
      if (g !== null) set.add(g);
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [classes]);

  // Classes filtered by selected Grade dropdown
  const classesForGrade = useMemo(() => {
    if (filterGrade === 'all') return classes;
    const gNum = Number(filterGrade);
    return classes.filter(c => inferGradeFromClass(c) === gNum);
  }, [classes, filterGrade]);

  // Reset filterClassId if it no longer belongs to selected grade
  useEffect(() => {
    if (filterClassId !== 'all' && filterGrade !== 'all') {
      const cls = classById.get(filterClassId);
      if (!cls || inferGradeFromClass(cls) !== Number(filterGrade)) {
        setFilterClassId('all');
      }
    }
  }, [filterGrade, filterClassId, classById]);

  // Group active Anti-Rote flags by userId
  const flagsByUserId = useMemo(() => {
    const map = new Map<string, AntiRoteFlagItem[]>();
    antiRoteFlags.forEach(flag => {
      if (!flag || !flag.userId) return;
      if (flag.trangThai && flag.trangThai !== 'mo') return;
      const arr = map.get(flag.userId) || [];
      arr.push(flag);
      map.set(flag.userId, arr);
    });
    return map;
  }, [antiRoteFlags]);

  // Active stage
  const activeStage = useMemo(() => {
    return stages.find(s => s.id === selectedStageId) || stages[0];
  }, [stages, selectedStageId]);

  // Lessons belonging to active stage
  const stageLessons = useMemo(() => {
    if (!activeStage) return [];
    return lessons
      .filter(l => l.stageId === activeStage.id)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [lessons, activeStage]);

  // Weeks in active stage
  const stageWeeks = useMemo(() => {
    const set = new Set<number>();
    stageLessons.forEach(l => { if (l.week) set.add(l.week); });
    return Array.from(set).sort((a, b) => a - b);
  }, [stageLessons]);

  // Filtered lessons
  const filteredLessons = useMemo(() => {
    return stageLessons.filter(l => {
      const matchWeek = filterWeek === 'all' || l.week === filterWeek;
      const matchPriority = filterPriority === 'all' || l.priority === filterPriority;
      const q = lessonSearch.trim().toLowerCase();
      const matchSearch = !q ||
        l.title.toLowerCase().includes(q) ||
        l.id.toLowerCase().includes(q) ||
        (l.problemIds || []).some(id => id.toLowerCase().includes(q)) ||
        (l.newSkills || []).some(s => s.toLowerCase().includes(q));
      return matchWeek && matchPriority && matchSearch;
    });
  }, [stageLessons, filterWeek, filterPriority, lessonSearch]);

  // Enriched Matrix rows with multi-class resolution, pacing comparison, stuck detection, and Anti-Rote flags
  interface EnrichedMatrixRow {
    student: RoadmapClassMatrixStudentRow;
    enrolledClassIds: string[];
    enrolledClassNames: string[];
    grades: number[];
    effectiveWeek: number;
    targetWeek: number | null;
    targetWeekNote: string;
    weeksBehind: number;
    isBehindPacing: boolean;
    isStuck: boolean;
    stuckReasons: string[];
    activeFlags: AntiRoteFlagItem[];
    hasRedFlag: boolean;
    needsAttention: boolean;
  }

  const enrichedMatrixRows = useMemo<EnrichedMatrixRow[]>(() => {
    if (!matrixData?.students) return [];
    const avgProgress = matrixData.averageProgressPercent || 0;

    return matrixData.students.map(st => {
      const userObj = userById.get(st.userId);
      const classIdSet = new Set<string>();
      if (st.classId) classIdSet.add(st.classId);
      if (userObj?.classId) classIdSet.add(userObj.classId);
      if (Array.isArray(userObj?.classes)) {
        userObj.classes.forEach(cid => { if (cid) classIdSet.add(cid); });
      }
      const enrolledClassIds = Array.from(classIdSet);
      const enrolledClassNames = enrolledClassIds
        .map(cid => classById.get(cid)?.name)
        .filter((n): n is string => Boolean(n));
      if (enrolledClassNames.length === 0 && st.className) {
        enrolledClassNames.push(st.className);
      }

      const gradeSet = new Set<number>();
      enrolledClassIds.forEach(cid => {
        const g = inferGradeFromClass(classById.get(cid));
        if (g !== null) gradeSet.add(g);
      });
      if (gradeSet.size === 0 && st.className) {
        const m = st.className.trim().match(/^(\d{1,2})/);
        if (m) {
          const g = Number(m[1]);
          if (g >= 1 && g <= 12) gradeSet.add(g);
        }
      }

      // Compute student's effective week from nextUp lesson or currentStage weekRange
      let effectiveWeek = 1;
      if (st.nextUpLessonId && lessonById.get(st.nextUpLessonId)?.week) {
        effectiveWeek = Number(lessonById.get(st.nextUpLessonId)!.week);
      } else if (st.overallProgressPercent >= 100) {
        effectiveWeek = MAX_ROADMAP_WEEK;
      } else if (st.currentStageId && stageById.get(st.currentStageId)?.weekRange) {
        const m = stageById.get(st.currentStageId)!.weekRange.match(/\d+/);
        if (m) effectiveWeek = Number(m[0]);
      }

      // Resolve highest pinned targetWeek across student's classes (or active class filter)
      let targetWeek: number | null = null;
      let targetWeekNote = '';
      if (filterClassId !== 'all' && classPacing[filterClassId]?.targetWeek) {
        targetWeek = classPacing[filterClassId].targetWeek;
        targetWeekNote = classPacing[filterClassId].note || '';
      } else {
        enrolledClassIds.forEach(cid => {
          const p = classPacing[cid];
          if (p && p.targetWeek > 0 && (targetWeek === null || p.targetWeek > targetWeek)) {
            targetWeek = p.targetWeek;
            targetWeekNote = p.note || '';
          }
        });
      }

      const weeksBehind = targetWeek !== null && st.overallProgressPercent < 100
        ? Math.max(0, targetWeek - effectiveWeek)
        : 0;
      const isBehindPacing = weeksBehind > 0;

      const stuckReasons: string[] = [];
      if (isBehindPacing) {
        stuckReasons.push(`Chậm ${weeksBehind} tuần (mục tiêu Tuần ${targetWeek})`);
      }
      if (st.stuckProblems && st.stuckProblems.length > 0) {
        stuckReasons.push(`Kẹt ${st.stuckProblems.length} bài tập`);
      }
      if (
        (st.overallProgressPercent || 0) < 15 &&
        (avgProgress >= 25 || (st.weakSkills && st.weakSkills.length >= 2))
      ) {
        stuckReasons.push('Tiến độ thấp / dừng chân');
      }

      const isStuck = stuckReasons.length > 0;
      const activeFlags = flagsByUserId.get(st.userId) || [];
      const hasRedFlag = activeFlags.some(f => f.mau === 'do');
      const needsAttention = isStuck || activeFlags.length > 0;

      return {
        student: st,
        enrolledClassIds,
        enrolledClassNames,
        grades: Array.from(gradeSet).sort((a, b) => a - b),
        effectiveWeek,
        targetWeek,
        targetWeekNote,
        weeksBehind,
        isBehindPacing,
        isStuck,
        stuckReasons,
        activeFlags,
        hasRedFlag,
        needsAttention
      };
    });
  }, [matrixData, userById, classById, lessonById, stageById, classPacing, flagsByUserId, filterClassId]);

  // Filtered Matrix rows
  const filteredMatrixRows = useMemo(() => {
    const q = matrixSearch.trim().toLowerCase();
    return enrichedMatrixRows.filter(row => {
      if (filterGrade !== 'all') {
        const gNum = Number(filterGrade);
        if (!row.grades.includes(gNum)) return false;
      }
      if (filterClassId !== 'all') {
        const clsName = classById.get(filterClassId)?.name;
        const matchById = row.enrolledClassIds.includes(filterClassId);
        const matchByName = clsName ? row.enrolledClassNames.includes(clsName) : false;
        if (!matchById && !matchByName) return false;
      }
      if (matrixAlertFilter === 'attention' && !row.needsAttention) return false;
      if (matrixAlertFilter === 'stuck' && !row.isStuck) return false;
      if (matrixAlertFilter === 'flagged' && row.activeFlags.length === 0) return false;
      if (q) {
        const matchQ =
          (row.student.fullName || '').toLowerCase().includes(q) ||
          (row.student.username || '').toLowerCase().includes(q) ||
          row.enrolledClassNames.some(c => c.toLowerCase().includes(q));
        if (!matchQ) return false;
      }
      return true;
    });
  }, [enrichedMatrixRows, filterGrade, filterClassId, matrixAlertFilter, matrixSearch, classById]);

  // Matrix summary KPIs (for filtered scope)
  const matrixSummary = useMemo(() => {
    const total = filteredMatrixRows.length;
    const avg = total > 0
      ? Math.round(filteredMatrixRows.reduce((s, r) => s + (r.student.overallProgressPercent || 0), 0) / total)
      : 0;
    const stuckCount = filteredMatrixRows.filter(r => r.isStuck).length;
    const flaggedStudentsCount = filteredMatrixRows.filter(r => r.activeFlags.length > 0).length;
    const totalOpenFlags = filteredMatrixRows.reduce((s, r) => s + r.activeFlags.length, 0);
    return { total, avg, stuckCount, flaggedStudentsCount, totalOpenFlags };
  }, [filteredMatrixRows]);

  // ── CLASS PACING SAVE / CLEAR ──
  const handleSaveClassPacing = async (clear = false) => {
    if (!pacingClassId) {
      showToast('error', 'Vui lòng chọn lớp học để điều tốc');
      return;
    }
    try {
      setSavingPacing(true);
      const payload = {
        classId: pacingClassId,
        targetWeek: clear ? 0 : Math.max(1, Math.min(MAX_ROADMAP_WEEK, Number(pacingTargetWeek) || 1)),
        note: clear ? '' : pacingNote.trim()
      };
      const res = await apiFetch(`${serverUrl}/api/roadmap/class-pacing`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data.pacing === 'object') {
          setClassPacing(data.pacing);
        } else {
          await fetchPacingAndClasses();
        }
        const clsName = classById.get(pacingClassId)?.name || pacingClassId;
        showToast(
          'success',
          clear
            ? `Đã bỏ ghim mục tiêu tuần cho lớp ${clsName}`
            : `Đã ghim mục tiêu Tuần ${payload.targetWeek} cho lớp ${clsName}`
        );
      } else {
        const err = await res.json().catch(() => ({}));
        showToast('error', err.error || 'Không thể lưu điều tốc theo lớp');
      }
    } catch (err: any) {
      showToast('error', 'Lỗi lưu điều tốc: ' + (err?.message || 'Unknown error'));
    } finally {
      setSavingPacing(false);
    }
  };

  // ── CSV EXPORT (UTF-8 BOM) ──
  const handleExportMatrixCsv = () => {
    if (filteredMatrixRows.length === 0) {
      showToast('error', 'Không có dữ liệu học sinh để xuất CSV');
      return;
    }
    const headers = [
      'STT',
      'Họ và tên',
      'Tài khoản',
      'Lớp',
      'Khối',
      'Chặng hiện tại',
      'Tuần ước tính',
      'Mục tiêu tuần lớp',
      'Bài tiếp theo',
      'Bài hoàn thành',
      'Tổng số bài',
      'Tiến độ (%)',
      'Cảnh báo tiến độ',
      'Cờ Anti-Rote đang mở',
      'Bài tập đang kẹt'
    ];

    const lines = [headers.map(escapeCsvCell).join(',')];
    filteredMatrixRows.forEach((row, index) => {
      const st = row.student;
      const stuckProbsStr = (st.stuckProblems || [])
        .map(sp => `${sp.code} (${sp.failedAttempts} lần sai)`)
        .join('; ');
      const flagsStr = row.activeFlags
        .map(f => `[${f.mau === 'do' ? 'Đỏ' : 'Vàng'}] ${f.lyDo || f.loaiCo || 'Anti-Rote'}`)
        .join('; ');

      const cols = [
        index + 1,
        st.fullName || st.username,
        st.username,
        row.enrolledClassNames.join(' / ') || 'Tự do',
        row.grades.length > 0 ? row.grades.map(g => `Khối ${g}`).join(' / ') : '',
        st.currentStageTitle || 'Stage 1',
        `Tuần ${row.effectiveWeek}`,
        row.targetWeek ? `Tuần ${row.targetWeek}` : 'Chưa ghim',
        st.nextUpLessonTitle || 'Đã hoàn thành',
        st.completedLessonsCount || 0,
        st.totalLessonsCount || lessons.length || 0,
        st.overallProgressPercent || 0,
        row.stuckReasons.length > 0 ? row.stuckReasons.join(' | ') : 'Đúng tiến độ',
        flagsStr || 'Không có',
        stuckProbsStr || 'Không có'
      ];
      lines.push(cols.map(escapeCsvCell).join(','));
    });

    const bom = '\uFEFF';
    const csvContent = bom + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const scopeSlug = filterClassId !== 'all'
      ? (classById.get(filterClassId)?.name || filterClassId).replace(/[^a-zA-Z0-9_-]/g, '_')
      : filterGrade !== 'all'
      ? `Khoi_${filterGrade}`
      : 'ToanTruong';
    const dateStr = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BaoCao_LoTrinh_${scopeSlug}_${dateStr}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('success', `Đã xuất báo cáo CSV (${filteredMatrixRows.length} học sinh)`);
  };

  // ── STAGE ACTIONS ──
  const handleOpenEditStage = (stage: RoadmapStage) => {
    setStageForm({ ...stage });
    setIsStageModalOpen(true);
  };

  const handleSaveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageForm.id) return;
    try {
      const res = await apiFetch(`${serverUrl}/api/roadmap/stages/${stageForm.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stageForm)
      });
      if (res.ok) {
        setIsStageModalOpen(false);
        reloadStages();
        showToast('success', 'Đã cập nhật thông tin giai đoạn');
      } else {
        const err = await res.json();
        showToast('error', err.error || 'Không thể lưu chặng');
      }
    } catch (err: any) {
      showToast('error', 'Lỗi: ' + err.message);
    }
  };

  // ── LESSON ACTIONS ──
  const handleOpenCreateLesson = () => {
    const nextOrder = stageLessons.length + 1;
    setLessonForm({
      id: `L${activeStage ? activeStage.order : 1}_${String(nextOrder).padStart(2, '0')}`,
      stageId: activeStage ? activeStage.id : 'stage-1',
      order: nextOrder,
      week: stageWeeks[0] || 1,
      priority: 'MUST',
      title: '',
      difficulty: 'Dễ',
      estimatedMinutes: 45,
      completionType: 'solve',
      shortTheoryNote: '',
      theoryNote: '',
      workedExample: {
        statement: '',
        sampleInput: '',
        sampleOutput: '',
        solutionCode: '#include <iostream>\nusing namespace std;\n\nint main() {\n    // Code giải mẫu\n    return 0;\n}\n',
        explanationSteps: [],
        reviewStatus: 'reviewed'
      },
      problemIds: [],
      hints: [],
      newSkills: [],
      prerequisiteIds: []
    });
    setExplanationStepInput('');
    setHintInput('');
    setIsLessonModalOpen(true);
  };

  const handleOpenEditLesson = (lesson: RoadmapLesson) => {
    setLessonForm({
      ...lesson,
      workedExample: lesson.workedExample || {
        statement: '',
        sampleInput: '',
        sampleOutput: '',
        solutionCode: '',
        explanationSteps: [],
        reviewStatus: 'reviewed'
      }
    });
    setExplanationStepInput('');
    setHintInput('');
    setIsLessonModalOpen(true);
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonForm.title?.trim()) {
      showToast('error', 'Vui lòng nhập tiêu đề bài học');
      return;
    }

    try {
      const isUpdate = lessons.some(l => l.id === lessonForm.id);
      const url = isUpdate
        ? `${serverUrl}/api/roadmap/lessons/${lessonForm.id}`
        : `${serverUrl}/api/roadmap/lessons`;
      const method = isUpdate ? 'PUT' : 'POST';

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(lessonForm)
      });

      if (res.ok) {
        setIsLessonModalOpen(false);
        await reloadLessons();
        showToast('success', isUpdate ? 'Đã lưu thay đổi bài học' : 'Đã tạo bài học mới');
      } else {
        const err = await res.json();
        showToast('error', err.error || 'Không thể lưu bài học');
      }
    } catch (err: any) {
      showToast('error', 'Lỗi: ' + err.message);
    }
  };

  // ── CLONE LESSON ──
  const handleCloneLesson = async (lesson: RoadmapLesson) => {
    try {
      setCloningLessonId(lesson.id);
      const sameStageLessons = lessons.filter(l => l.stageId === lesson.stageId);
      const maxOrder = sameStageLessons.reduce((m, l) => Math.max(m, l.order || 0), 0);
      const suffix = Date.now().toString(36).slice(-4).toUpperCase();
      let candidateId = `${lesson.id}_COPY_${suffix}`;
      while (lessons.some(l => l.id === candidateId)) {
        candidateId = `${lesson.id}_COPY_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      }

      const clonedPayload: Partial<RoadmapLesson> = {
        id: candidateId,
        stageId: lesson.stageId,
        order: maxOrder + 1,
        week: lesson.week || 1,
        priority: lesson.priority || 'MUST',
        title: `${lesson.title} (Bản sao)`,
        difficulty: lesson.difficulty || 'Dễ',
        estimatedMinutes: lesson.estimatedMinutes || 45,
        completionType: lesson.completionType || 'solve',
        shortTheoryNote: lesson.shortTheoryNote || '',
        theoryNote: lesson.theoryNote || lesson.shortTheoryNote || '',
        workedExample: lesson.workedExample
          ? {
              statement: lesson.workedExample.statement || '',
              sampleInput: lesson.workedExample.sampleInput || '',
              sampleOutput: lesson.workedExample.sampleOutput || '',
              solutionCode: lesson.workedExample.solutionCode || '',
              explanationSteps: [...(lesson.workedExample.explanationSteps || [])],
              reviewStatus: lesson.workedExample.reviewStatus || 'reviewed'
            }
          : {
              statement: '',
              sampleInput: '',
              sampleOutput: '',
              solutionCode: '',
              explanationSteps: [],
              reviewStatus: 'reviewed'
            },
        newSkills: [...(lesson.newSkills || [])],
        reviewSkills: [...(lesson.reviewSkills || [])],
        prerequisiteIds: [...(lesson.prerequisiteIds || [])],
        hints: [...(lesson.hints || [])],
        problemIds: [...(lesson.problemIds || [])]
      };

      const res = await apiFetch(`${serverUrl}/api/roadmap/lessons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clonedPayload)
      });

      if (res.ok) {
        await reloadLessons();
        showToast('success', `Đã nhân bản "${lesson.title}" -> "${clonedPayload.title}"`);
      } else {
        const err = await res.json().catch(() => ({}));
        showToast('error', err.error || 'Không thể nhân bản bài học');
      }
    } catch (err: any) {
      showToast('error', 'Lỗi nhân bản bài học: ' + (err?.message || 'Unknown error'));
    } finally {
      setCloningLessonId(null);
    }
  };

  const handleDeleteLesson = async (id: string) => {
    if (!confirm(`Bạn có chắc muốn xóa bài học [${id}] khỏi lộ trình?`)) return;
    try {
      const res = await apiFetch(`${serverUrl}/api/roadmap/lessons/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await reloadLessons();
        showToast('success', `Đã xóa bài học [${id}]`);
      } else {
        const err = await res.json();
        showToast('error', err.error || 'Không thể xóa bài học');
      }
    } catch (err: any) {
      showToast('error', 'Lỗi xóa bài học: ' + err.message);
    }
  };

  // ── LEGACY TOPIC SAVE ──
  const handleSaveTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTopic.title?.trim()) {
      showToast('error', 'Vui lòng nhập tên chủ đề');
      return;
    }
    try {
      const isEdit = Boolean(currentTopic.id);
      const url = isEdit ? `${serverUrl}/api/roadmap/${currentTopic.id}` : `${serverUrl}/api/roadmap`;
      const res = await apiFetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentTopic)
      });
      if (res.ok) {
        setIsTopicModalOpen(false);
        const r = await apiFetch(`${serverUrl}/api/roadmap`);
        if (r.ok) setLegacyTopics(await r.json());
        showToast('success', isEdit ? 'Đã cập nhật chủ đề' : 'Đã thêm chủ đề mới');
      } else {
        const err = await res.json().catch(() => ({}));
        showToast('error', err.error || 'Không thể lưu chủ đề');
      }
    } catch (err: any) {
      showToast('error', 'Lỗi lưu chủ đề: ' + err.message);
    }
  };

  // ── ASSIGN PROBLEMS MODAL ──
  const handleOpenAssignToLesson = (lesson: RoadmapLesson) => {
    setAssignTarget({ type: 'lesson', id: lesson.id, title: lesson.title });
    setSelectedProblemCodes([...(lesson.problemIds || [])]);
    setProblemSearchQuery('');
  };

  const handleOpenAssignToCheckpoints = (stage: RoadmapStage) => {
    setAssignTarget({ type: 'checkpoint', id: stage.id, title: `${stage.title} (Checkpoints)` });
    setSelectedProblemCodes([...(stage.checkpointProblemIds || [])]);
    setProblemSearchQuery('');
  };

  const handleOpenAssignToTopic = (topic: RoadmapTopic) => {
    setAssignTarget({ type: 'topic', id: topic.id, title: topic.title });
    setSelectedProblemCodes([...(topic.problemCodes || [])]);
    setProblemSearchQuery('');
  };

  const handleToggleProblemCode = (code: string) => {
    setSelectedProblemCodes(prev => {
      if (prev.includes(code)) return prev.filter(c => c !== code);
      return [...prev, code];
    });
  };

  const handleSaveAssignedProblems = async () => {
    if (!assignTarget) return;
    try {
      if (assignTarget.type === 'lesson') {
        const res = await apiFetch(`${serverUrl}/api/roadmap/lessons/${assignTarget.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ problemIds: selectedProblemCodes })
        });
        if (res.ok) {
          setAssignTarget(null);
          reloadLessons();
          showToast('success', 'Đã lưu danh sách bài tập cho bài học');
        }
      } else if (assignTarget.type === 'checkpoint') {
        const res = await apiFetch(`${serverUrl}/api/roadmap/stages/${assignTarget.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ checkpointProblemIds: selectedProblemCodes })
        });
        if (res.ok) {
          setAssignTarget(null);
          reloadStages();
          showToast('success', 'Đã lưu bài thi Checkpoint');
        }
      } else if (assignTarget.type === 'topic') {
        const res = await apiFetch(`${serverUrl}/api/roadmap/${assignTarget.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ problemCodes: selectedProblemCodes })
        });
        if (res.ok) {
          setAssignTarget(null);
          const r = await apiFetch(`${serverUrl}/api/roadmap`);
          if (r.ok) setLegacyTopics(await r.json());
          showToast('success', 'Đã lưu bài tập cho chủ đề');
        }
      }
    } catch (e: any) {
      showToast('error', 'Lỗi lưu bài tập: ' + e.message);
    }
  };

  const pinnedPacingEntries = useMemo(() => {
    return Object.entries(classPacing)
      .filter(([, v]) => v && Number(v.targetWeek) > 0)
      .sort((a, b) => (a[1].targetWeek || 0) - (b[1].targetWeek || 0));
  }, [classPacing]);

  return (
    <div style={{ flex: 1, padding: '24px 32px', overflowY: 'auto' }}>
      {/* ── Toast Notification ── */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 1400,
            padding: '10px 16px',
            borderRadius: 'var(--radius-md)',
            background: toast.type === 'success' ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
            border: `1px solid ${toast.type === 'success' ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`,
            color: toast.type === 'success' ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
            fontSize: '0.84rem',
            fontWeight: 600,
            boxShadow: 'var(--shadow-md)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* ── Top Header ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--primary-subtle)',
              border: '1px solid var(--border-medium)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-cyan)'
            }}>
              <Compass size={22} />
            </div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 600, fontFamily: 'var(--font-display)', margin: 0, color: 'var(--ccj-on-surface, var(--text-main))' }}>
              Quản Trị Lộ Trình & Giáo Trình Thuật Toán
            </h2>
          </div>
          <p style={{ color: 'var(--ccj-on-surface-variant, var(--text-secondary))', fontSize: '0.86rem', margin: '4px 0 0 48px' }}>
            Biên tập giáo trình 9 giai đoạn, xem trước góc nhìn học sinh, nhân bản bài học, điều tốc theo lớp & theo dõi ma trận cảnh báo.
          </p>
        </div>

        {/* Right Actions: Overview Video + Tab Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {activeOverviewVideo && (
            <button
              type="button"
              data-testid="btn-teacher-roadmap-overview-video"
              onClick={() => setPreviewVideo(activeOverviewVideo)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '7px 14px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--ccj-primary, var(--primary))',
                background: 'var(--primary-subtle)',
                color: 'var(--ccj-primary, var(--primary))',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
              title="Xem hoặc trình chiếu video tổng quan Lộ trình Thuật toán C++17"
            >
              <Play size={14} fill="currentColor" />
              <span>Video Tổng Quan</span>
            </button>
          )}

          {/* Tab Switcher */}
          <div style={{ display: 'flex', background: 'var(--ccj-surface-low, var(--bg-surface-elevated))', padding: '3px', borderRadius: 'var(--radius-md)', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))', flexWrap: 'wrap' }}>
          <button
            onClick={() => setActiveTab('curriculum')}
            style={{
              padding: '6px 14px',
              fontSize: '0.82rem',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: activeTab === 'curriculum' ? 'var(--primary)' : 'transparent',
              color: activeTab === 'curriculum' ? '#fff' : 'var(--text-secondary)',
              transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
            }}
          >
            9 Giai Đoạn & Bài Học
          </button>
          <button
            onClick={() => {
              setActiveTab('matrix');
              fetchMatrix();
            }}
            style={{
              padding: '6px 14px',
              fontSize: '0.82rem',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: activeTab === 'matrix' ? 'var(--primary)' : 'transparent',
              color: activeTab === 'matrix' ? '#fff' : 'var(--text-secondary)',
              transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            Ma Trận & Điều Tốc
            {pinnedPacingEntries.length > 0 && (
              <span style={{
                fontSize: '0.68rem',
                padding: '1px 6px',
                borderRadius: '999px',
                background: activeTab === 'matrix' ? 'rgba(255,255,255,0.22)' : 'var(--primary-subtle)',
                color: activeTab === 'matrix' ? '#fff' : 'var(--primary-light, var(--primary))'
              }}>
                {pinnedPacingEntries.length}
              </span>
            )}
          </button>
          <button
            data-testid="tab-teacher-roadmap-videos"
            onClick={() => {
              setActiveTab('videos');
              void fetchRoadmapVideos(true);
            }}
            style={{
              padding: '6px 14px',
              fontSize: '0.82rem',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: activeTab === 'videos' ? 'var(--primary)' : 'transparent',
              color: activeTab === 'videos' ? '#fff' : 'var(--text-secondary)',
              transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Film size={14} />
            Thư Viện Video
            <span style={{
              fontSize: '0.68rem',
              padding: '1px 6px',
              borderRadius: '999px',
              background: activeTab === 'videos' ? 'rgba(255,255,255,0.22)' : 'var(--primary-subtle)',
              color: activeTab === 'videos' ? '#fff' : 'var(--primary-light, var(--primary))'
            }}>
              {roadmapVideos.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('topics')}
            style={{
              padding: '6px 14px',
              fontSize: '0.82rem',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: activeTab === 'topics' ? 'var(--primary)' : 'transparent',
              color: activeTab === 'topics' ? '#fff' : 'var(--text-secondary)',
              transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
            }}
          >
            Chủ Đề Tự Do
          </button>
          </div>
        </div>
      </div>

      {/* ── TAB 1: 9 STAGES & CURRICULUM LESSONS ── */}
      {activeTab === 'curriculum' && (
        <div>
          {/* Compact Class Pacing Quick Summary Strip */}
          {pinnedPacingEntries.length > 0 && (
            <div
              className="glass-card"
              style={{
                padding: '10px 16px',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-medium)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Pin size={14} /> Điều tốc đang ghim:
                </span>
                {pinnedPacingEntries.map(([cid, entry]) => (
                  <span
                    key={cid}
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      padding: '2px 9px',
                      borderRadius: '999px',
                      background: 'var(--primary-subtle)',
                      color: 'var(--text-main)',
                      border: '1px solid var(--border-medium)'
                    }}
                  >
                    {classById.get(cid)?.name || cid}: Tuần {entry.targetWeek}
                  </span>
                ))}
              </div>
              <button
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                onClick={() => {
                  setActiveTab('matrix');
                  fetchMatrix();
                }}
              >
                Quản lý điều tốc & Ma trận
              </button>
            </div>
          )}

          {/* Stage Selector Bar */}
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '8px', marginBottom: '18px' }}>
            {stages.map((stg, idx) => {
              const isSelected = stg.id === selectedStageId;
              const count = lessons.filter(l => l.stageId === stg.id).length;

              return (
                <button
                  key={stg.id}
                  onClick={() => {
                    setSelectedStageId(stg.id);
                    setFilterWeek('all');
                  }}
                  style={{
                    flex: '0 0 auto',
                    minWidth: '158px',
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: isSelected ? '1.5px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
                    background: isSelected ? 'var(--primary-subtle)' : 'var(--bg-surface-elevated)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ fontSize: '0.72rem', color: isSelected ? 'var(--accent-cyan)' : 'var(--text-muted)', fontWeight: 600 }}>
                      GIAI ĐOẠN {idx + 1}
                    </span>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', padding: '1px 6px', borderRadius: '4px' }}>
                      {count} bài
                    </span>
                  </div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 600, color: isSelected ? 'var(--text-main)' : 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {stg.title.replace(/^Stage \d+:\s*/, '')}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    {stg.weekRange} ({stg.estimatedHours || stg.estimatedTotalHours || 24}h)
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Stage Header & Actions */}
          {activeStage && (
            <div
              className="glass-panel"
              style={{
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-medium)',
                padding: '18px 22px',
                marginBottom: '18px',
                background: 'var(--bg-surface)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
                <div style={{ flex: 1, minWidth: '280px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '1.2rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                      {activeStage.title}
                    </h3>
                    <span className="badge diff-tag-medium" style={{ fontSize: '0.72rem' }}>
                      {activeStage.monthRange} • {activeStage.weekRange}
                    </span>
                    <span className="badge diff-tag-easy" style={{ fontSize: '0.72rem' }}>
                      Đạt chuẩn: ≥{activeStage.passScore || 70}%
                    </span>
                  </div>

                  <div style={{ marginTop: '8px', fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    <strong style={{ color: 'var(--text-main)' }}>Mục tiêu:</strong> {activeStage.goal}
                  </div>
                  <div style={{ marginTop: '3px', fontSize: '0.82rem', color: 'var(--accent-cyan)', lineHeight: 1.5 }}>
                    <strong>Chuẩn đầu ra:</strong> {activeStage.skillGained || activeStage.skillGainedAtEnd}
                  </div>

                  {activeStage.checkpointProblemIds && activeStage.checkpointProblemIds.length > 0 && (
                    <div style={{ marginTop: '6px', fontSize: '0.78rem', color: 'var(--accent-amber)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <Trophy size={14} />
                      <strong>Bài thi Checkpoints ({activeStage.checkpointProblemIds.length}):</strong>
                      {activeStage.checkpointProblemIds.map(cp => (
                        <span key={cp} style={{ fontFamily: 'var(--font-mono)', background: 'var(--status-tle-bg)', color: 'var(--status-tle-text)', border: '1px solid var(--status-tle-border)', padding: '1px 6px', borderRadius: '4px' }}>
                          {cp}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleOpenAssignToCheckpoints(activeStage)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem' }}
                  >
                    <Trophy size={13} color="var(--accent-amber)" /> Gán Checkpoints
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleOpenEditStage(activeStage)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem' }}
                  >
                    <Edit3 size={13} /> Sửa Giai Đoạn
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={handleOpenCreateLesson}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', fontWeight: 600 }}
                  >
                    <Plus size={14} /> Thêm Bài Học Mới
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Lessons Filter Toolbar */}
          <div
            className="glass-card"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 16px',
              marginBottom: '16px',
              flexWrap: 'wrap',
              gap: '12px',
              background: 'var(--bg-surface)'
            }}
          >
            <div style={{ position: 'relative', width: '260px' }}>
              <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="input-field"
                placeholder="Tìm bài học, mã bài tập, kỹ năng"
                value={lessonSearch}
                onChange={(e) => setLessonSearch(e.target.value)}
                style={{ paddingLeft: '34px', fontSize: '0.82rem' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              {/* Week filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Tuần:</span>
                <button
                  onClick={() => setFilterWeek('all')}
                  style={{
                    background: filterWeek === 'all' ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                    color: filterWeek === 'all' ? '#fff' : 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                    padding: '3px 9px',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Tất cả
                </button>
                {stageWeeks.map(w => (
                  <button
                    key={w}
                    onClick={() => setFilterWeek(w)}
                    style={{
                      background: filterWeek === w ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                      color: filterWeek === w ? '#fff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      padding: '3px 9px',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Tuần {w}
                  </button>
                ))}
              </div>

              {/* Priority filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Ưu tiên:</span>
                {[
                  { key: 'all', label: 'Tất cả' },
                  { key: 'MUST', label: 'Bắt buộc' },
                  { key: 'NICE_TO_HAVE', label: 'Mở rộng' }
                ].map(p => (
                  <button
                    key={p.key}
                    onClick={() => setFilterPriority(p.key as any)}
                    style={{
                      background: filterPriority === p.key ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                      color: filterPriority === p.key ? '#fff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      padding: '3px 9px',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Lessons Table */}
          {loading ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              Đang tải dữ liệu lộ trình...
            </div>
          ) : filteredLessons.length === 0 ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              Không tìm thấy bài học nào phù hợp. Bấm &quot;+ Thêm Bài Học Mới&quot; để tạo bài học.
            </div>
          ) : (
            <div className="glass-panel" style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '12px 14px', width: '50px' }}>#</th>
                    <th style={{ padding: '12px 14px', width: '96px' }}>Mã / Tuần</th>
                    <th style={{ padding: '12px 14px' }}>Tiêu Đề Bài Học</th>
                    <th style={{ padding: '12px 14px', width: '96px' }}>Ưu Tiên</th>
                    <th style={{ padding: '12px 14px', width: '92px' }}>Độ Khó</th>
                    <th style={{ padding: '12px 14px', width: '82px' }}>Thời Lượng</th>
                    <th style={{ padding: '12px 14px' }}>Bài Tập Đính Kèm</th>
                    <th style={{ padding: '12px 14px', width: '190px', textAlign: 'right' }}>Thao Tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLessons.map((l, idx) => (
                    <tr
                      key={l.id}
                      style={{ borderBottom: '1px solid var(--border-subtle)', transition: 'background 0.15s ease' }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-surface-hover)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <td style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--text-muted)' }}>
                        {l.order || idx + 1}
                      </td>

                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--accent-cyan)', fontWeight: 600 }}>
                          {l.id}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          Tuần {l.week}
                        </div>
                      </td>

                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                          {l.title}
                        </div>
                        {l.newSkills && l.newSkills.length > 0 && (
                          <div style={{ display: 'flex', gap: '4px', marginTop: '3px', flexWrap: 'wrap' }}>
                            {l.newSkills.map(sk => (
                              <span key={sk} style={{ fontSize: '0.68rem', color: 'var(--accent-cyan)', background: 'var(--primary-subtle)', padding: '1px 5px', borderRadius: '3px' }}>
                                #{sk}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '12px 14px' }}>
                        <span className={`badge ${l.priority === 'MUST' ? 'diff-tag-easy' : 'diff-tag-hard'}`} style={{ fontSize: '0.7rem' }}>
                          {l.priority === 'MUST' ? 'Bắt buộc' : 'Mở rộng'}
                        </span>
                      </td>

                      <td style={{ padding: '12px 14px' }}>
                        <span className={`badge ${
                          l.difficulty === 'Dễ' ? 'diff-tag-easy' :
                          l.difficulty === 'Trung bình' ? 'diff-tag-medium' : 'diff-tag-hard'
                        }`} style={{ fontSize: '0.7rem' }}>
                          {l.difficulty}
                        </span>
                      </td>

                      <td style={{ padding: '12px 14px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                        {l.estimatedMinutes}p
                      </td>

                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          {(!l.problemIds || l.problemIds.length === 0) ? (
                            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                              Chưa gán bài tập
                            </span>
                          ) : (
                            l.problemIds.map(pid => (
                              <span
                                key={pid}
                                style={{
                                  fontFamily: 'var(--font-mono)',
                                  fontSize: '0.74rem',
                                  fontWeight: 600,
                                  color: 'var(--status-ac-text)',
                                  background: 'var(--status-ac-bg)',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  border: '1px solid var(--status-ac-border)'
                                }}
                              >
                                {pid}
                              </span>
                            ))
                          )}
                          <button
                            onClick={() => handleOpenAssignToLesson(l)}
                            style={{
                              background: 'transparent',
                              border: '1px dashed var(--border-medium)',
                              borderRadius: '4px',
                              padding: '2px 6px',
                              fontSize: '0.7rem',
                              color: 'var(--text-secondary)',
                              cursor: 'pointer'
                            }}
                          >
                            + Gán
                          </button>
                        </div>
                      </td>

                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '5px', alignItems: 'center' }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.74rem', color: 'var(--accent-cyan)' }}
                            onClick={() => setPreviewLesson(l)}
                            title="Xem trước như Học sinh"
                            aria-label="Xem trước như Học sinh"
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                            onClick={() => handleCloneLesson(l)}
                            disabled={cloningLessonId === l.id}
                            title="Nhân bản bài học"
                            aria-label="Nhân bản bài học"
                          >
                            <Copy size={13} />
                          </button>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                            onClick={() => handleOpenEditLesson(l)}
                            title="Chỉnh sửa bài học"
                            aria-label="Chỉnh sửa bài học"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.74rem', color: 'var(--status-wa-text)', borderColor: 'var(--status-wa-border)' }}
                            onClick={() => handleDeleteLesson(l.id)}
                            title="Xóa bài học"
                            aria-label="Xóa bài học"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: CLASS PROGRESS MATRIX & CLASS PACING ── */}
      {activeTab === 'matrix' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Class Pacing Control Panel */}
          <div
            className="glass-panel"
            style={{
              padding: '16px 20px',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-surface)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '8px',
                  background: 'var(--primary-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--accent-cyan)'
                }}>
                  <Pin size={16} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    Điều Tốc Theo Lớp (Class Pacing)
                  </h3>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    Ghim tuần mục tiêu cho từng lớp — hiển thị ngay trên trang Lộ Trình của học sinh & tự động cảnh báo học sinh chậm tiến độ.
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(160px, 210px) minmax(120px, 145px) 1fr auto', gap: '10px', alignItems: 'end' }}>
              <div>
                <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Chọn lớp học
                </label>
                <select
                  className="input-field"
                  value={pacingClassId}
                  onChange={e => setPacingClassId(e.target.value)}
                  style={{ width: '100%', fontSize: '0.82rem' }}
                >
                  {classes.length === 0 && <option value="">Chưa có lớp</option>}
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name}{inferGradeFromClass(c) ? ` (Khối ${inferGradeFromClass(c)})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Tuần mục tiêu
                </label>
                <select
                  className="input-field"
                  value={pacingTargetWeek}
                  onChange={e => setPacingTargetWeek(Number(e.target.value))}
                  style={{ width: '100%', fontSize: '0.82rem' }}
                >
                  {Array.from({ length: MAX_ROADMAP_WEEK }, (_, i) => i + 1).map(w => (
                    <option key={w} value={w}>Tuần {w}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Ghi chú nhắc nhở (tùy chọn)
                </label>
                <input
                  type="text"
                  className="input-field"
                  value={pacingNote}
                  onChange={e => setPacingNote(e.target.value)}
                  placeholder="VD: Hoàn thành bài tập vòng lặp trước thứ 6"
                  style={{ width: '100%', fontSize: '0.82rem' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => handleSaveClassPacing(false)}
                  disabled={savingPacing || !pacingClassId}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600, whiteSpace: 'nowrap' }}
                >
                  <Pin size={13} /> {savingPacing ? 'Đang lưu...' : 'Ghim mục tiêu'}
                </button>
                {pacingClassId && classPacing[pacingClassId]?.targetWeek > 0 && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleSaveClassPacing(true)}
                    disabled={savingPacing}
                    title="Bỏ ghim mục tiêu tuần của lớp này"
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    Bỏ ghim
                  </button>
                )}
              </div>
            </div>

            {/* Active pinned pacing chips */}
            {pinnedPacingEntries.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>Đang áp dụng:</span>
                {pinnedPacingEntries.map(([cid, entry]) => {
                  const clsName = classById.get(cid)?.name || cid;
                  const isActiveFilter = filterClassId === cid;
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => {
                        setPacingClassId(cid);
                        setFilterClassId(isActiveFilter ? 'all' : cid);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '3px 10px',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: isActiveFilter ? '1.5px solid var(--primary)' : '1px solid var(--border-medium)',
                        background: isActiveFilter ? 'var(--primary-subtle)' : 'var(--bg-surface-elevated)',
                        color: 'var(--text-main)'
                      }}
                      title={entry.note || `Lọc ma trận theo lớp ${clsName}`}
                    >
                      <span>{clsName}</span>
                      <span style={{ color: 'var(--accent-cyan)' }}>Tuần {entry.targetWeek}</span>
                      {entry.note && (
                        <span style={{ color: 'var(--text-muted)', fontWeight: 500, maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          • {entry.note}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Summary KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
            <div className="glass-card" style={{ padding: '14px 16px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Học sinh trong bộ lọc</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={18} color="var(--accent-cyan)" /> {matrixSummary.total}
              </div>
            </div>
            <div className="glass-card" style={{ padding: '14px 16px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Tiến độ trung bình</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 600, color: 'var(--accent-emerald)', marginTop: '4px' }}>
                {matrixSummary.avg}%
              </div>
            </div>
            <div className="glass-card" style={{ padding: '14px 16px', background: 'var(--bg-surface)', border: `1px solid ${matrixSummary.stuckCount > 0 ? 'var(--status-tle-border)' : 'var(--border-subtle)'}` }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Chậm / Kẹt tiến độ</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 600, color: matrixSummary.stuckCount > 0 ? 'var(--status-tle-text)' : 'var(--text-main)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertTriangle size={18} /> {matrixSummary.stuckCount}
              </div>
            </div>
            <div className="glass-card" style={{ padding: '14px 16px', background: 'var(--bg-surface)', border: `1px solid ${matrixSummary.totalOpenFlags > 0 ? 'var(--status-wa-border)' : 'var(--border-subtle)'}` }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Cờ Anti-Rote đang mở</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 600, color: matrixSummary.totalOpenFlags > 0 ? 'var(--status-wa-text)' : 'var(--text-main)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Flag size={18} /> {matrixSummary.totalOpenFlags}
                {matrixSummary.flaggedStudentsCount > 0 && (
                  <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    ({matrixSummary.flaggedStudentsCount} HS)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Matrix Filter Toolbar + CSV Export */}
          <div
            className="glass-card"
            style={{
              padding: '12px 16px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: 1 }}>
              {/* Search */}
              <div style={{ position: 'relative', width: '210px' }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  className="input-field"
                  placeholder="Tìm học sinh"
                  value={matrixSearch}
                  onChange={e => setMatrixSearch(e.target.value)}
                  style={{ width: '100%', paddingLeft: '30px', fontSize: '0.8rem' }}
                />
              </div>

              {/* Grade Filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Khối:</label>
                <select
                  className="input-field"
                  value={filterGrade}
                  onChange={e => setFilterGrade(e.target.value)}
                  style={{ fontSize: '0.8rem', minWidth: '115px' }}
                >
                  <option value="all">Tất cả khối</option>
                  {availableGrades.map(g => (
                    <option key={g} value={String(g)}>Khối {g}</option>
                  ))}
                </select>
              </div>

              {/* Class Filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Lớp:</label>
                <select
                  className="input-field"
                  value={filterClassId}
                  onChange={e => setFilterClassId(e.target.value)}
                  style={{ fontSize: '0.8rem', minWidth: '135px' }}
                >
                  <option value="all">Tất cả lớp</option>
                  {classesForGrade.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              {/* Attention Filter Pills */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                {[
                  { key: 'all', label: 'Tất cả' },
                  { key: 'attention', label: 'Cần chú ý' },
                  { key: 'stuck', label: 'Kẹt tiến độ' },
                  { key: 'flagged', label: 'Cờ Anti-Rote' }
                ].map(item => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setMatrixAlertFilter(item.key as any)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: '1px solid var(--border-subtle)',
                      background: matrixAlertFilter === item.key ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                      color: matrixAlertFilter === item.key ? '#fff' : 'var(--text-secondary)'
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                className="btn btn-primary btn-sm"
                onClick={handleExportMatrixCsv}
                disabled={filteredMatrixRows.length === 0}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600, fontSize: '0.78rem' }}
              >
                <Download size={14} /> Xuất Excel / CSV
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => fetchMatrix()}
                disabled={matrixLoading}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem' }}
              >
                <RefreshCw size={13} /> {matrixLoading ? 'Đang tải...' : 'Làm mới'}
              </button>
            </div>
          </div>

          {/* Matrix Table */}
          {matrixLoading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Đang tải dữ liệu ma trận...</div>
          ) : filteredMatrixRows.length === 0 ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', background: 'var(--bg-surface)' }}>
              Không có học sinh nào khớp với bộ lọc hiện tại.
            </div>
          ) : (
            <div className="glass-panel" style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '12px 14px' }}>Học Sinh</th>
                    <th style={{ padding: '12px 14px' }}>Lớp / Khối</th>
                    <th style={{ padding: '12px 14px' }}>Chặng & Tuần</th>
                    <th style={{ padding: '12px 14px' }}>Hoàn Thành</th>
                    <th style={{ padding: '12px 14px' }}>Tiến Độ Tổng</th>
                    <th style={{ padding: '12px 14px' }}>Cảnh Báo & Cờ Anti-Rote</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMatrixRows.map((row) => {
                    const st = row.student;
                    const rowTint = row.hasRedFlag
                      ? 'var(--status-wa-bg)'
                      : row.needsAttention
                      ? 'var(--status-tle-bg)'
                      : 'transparent';

                    return (
                      <tr
                        key={st.userId}
                        style={{
                          borderBottom: '1px solid var(--border-subtle)',
                          background: rowTint
                        }}
                      >
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                            {st.fullName || st.username}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                            @{st.username}
                          </div>
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            {row.enrolledClassNames.length > 0 ? row.enrolledClassNames.map(cn => (
                              <span
                                key={cn}
                                style={{
                                  fontSize: '0.73rem',
                                  fontWeight: 600,
                                  color: 'var(--accent-cyan)',
                                  background: 'var(--primary-subtle)',
                                  padding: '2px 7px',
                                  borderRadius: '4px'
                                }}
                              >
                                {cn}
                              </span>
                            )) : (
                              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Tự do</span>
                            )}
                          </div>
                          {row.grades.length > 0 && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                              {row.grades.map(g => `Khối ${g}`).join(', ')}
                            </div>
                          )}
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <span className="badge diff-tag-medium" style={{ fontSize: '0.71rem' }}>
                            {st.currentStageTitle || 'Stage 1'}
                          </span>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                            Đang ở: <strong>Tuần {row.effectiveWeek}</strong>
                            {row.targetWeek !== null && (
                              <span style={{ color: row.isBehindPacing ? 'var(--status-wa-text)' : 'var(--status-ac-text)', marginLeft: '6px', fontWeight: 600 }}>
                                / Mục tiêu T{row.targetWeek}
                              </span>
                            )}
                          </div>
                        </td>

                        <td style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--text-main)' }}>
                          {st.completedLessonsCount}
                          <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                            {' '}/ {st.totalLessonsCount || lessons.length || 0}
                          </span>
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{ width: '96px', height: '7px', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '999px', overflow: 'hidden' }}>
                              <div
                                style={{
                                  height: '100%',
                                  width: `${st.overallProgressPercent || 0}%`,
                                  background: row.isStuck ? 'var(--accent-amber)' : 'var(--accent-emerald)',
                                  borderRadius: '999px'
                                }}
                              />
                            </div>
                            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: row.isStuck ? 'var(--status-tle-text)' : 'var(--status-ac-text)' }}>
                              {st.overallProgressPercent || 0}%
                            </span>
                          </div>
                        </td>

                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {!row.needsAttention && (
                              <span style={{ fontSize: '0.74rem', color: 'var(--status-ac-text)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <CheckCircle2 size={13} /> Đúng tiến độ
                              </span>
                            )}
                            {row.stuckReasons.map((reason, rIdx) => (
                              <span
                                key={rIdx}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  width: 'fit-content',
                                  background: 'var(--status-tle-bg)',
                                  color: 'var(--status-tle-text)',
                                  border: '1px solid var(--status-tle-border)'
                                }}
                              >
                                <AlertTriangle size={12} /> {reason}
                              </span>
                            ))}
                            {row.activeFlags.map((fl) => (
                              <span
                                key={String(fl.id)}
                                title={fl.lyDo || fl.loaiCo || 'Cảnh báo Anti-Rote'}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  width: 'fit-content',
                                  background: fl.mau === 'do' ? 'var(--status-wa-bg)' : 'var(--status-tle-bg)',
                                  color: fl.mau === 'do' ? 'var(--status-wa-text)' : 'var(--status-tle-text)',
                                  border: `1px solid ${fl.mau === 'do' ? 'var(--status-wa-border)' : 'var(--status-tle-border)'}`
                                }}
                              >
                                <Flag size={12} /> Anti-Rote: {fl.lyDo || fl.loaiCo || 'Cần kiểm tra'}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: LEGACY TOPICS VIEW ── */}
      {activeTab === 'topics' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                Quản Lý Chủ Đề Tự Do (Legacy Topics)
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                Tạo và chỉnh sửa các danh mục chủ đề tự do ngoài khung giáo trình 9 giai đoạn.
              </p>
            </div>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                setCurrentTopic({
                  title: '',
                  description: '',
                  guide: '',
                  level: 'Cơ bản',
                  order: legacyTopics.length + 1,
                  problemCodes: []
                });
                setIsTopicModalOpen(true);
              }}
            >
              <Plus size={14} /> Thêm Chủ Đề Mới
            </button>
          </div>

          <div className="glass-panel" style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '12px 16px', width: '60px' }}>Thứ tự</th>
                  <th style={{ padding: '12px 16px' }}>Tên Chủ Đề</th>
                  <th style={{ padding: '12px 16px', width: '120px' }}>Cấp Độ</th>
                  <th style={{ padding: '12px 16px' }}>Bài Tập Gán Kèm</th>
                  <th style={{ padding: '12px 16px', width: '110px', textAlign: 'right' }}>Thao Tác</th>
                </tr>
              </thead>
              <tbody>
                {legacyTopics.map((t, idx) => (
                  <tr key={t.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--text-muted)' }}>
                      {t.order || idx + 1}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{t.title}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{t.description}</div>
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span className={`badge ${t.level === 'Cơ bản' ? 'diff-tag-easy' : t.level === 'Trung cấp' ? 'diff-tag-medium' : 'diff-tag-hard'}`}>
                        {t.level}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        {(t.problemCodes || []).map(c => (
                          <span key={c} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', background: 'var(--primary-subtle)', color: 'var(--accent-cyan)', padding: '2px 6px', borderRadius: '4px' }}>
                            {c}
                          </span>
                        ))}
                        <button
                          onClick={() => handleOpenAssignToTopic(t)}
                          style={{
                            background: 'transparent',
                            border: '1px dashed var(--border-medium)',
                            borderRadius: '4px',
                            padding: '2px 6px',
                            fontSize: '0.7rem',
                            color: 'var(--text-secondary)',
                            cursor: 'pointer'
                          }}
                        >
                          + Gán ({t.problemCodes?.length || 0})
                        </button>
                      </div>
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px' }}
                        onClick={() => {
                          setCurrentTopic({ ...t });
                          setIsTopicModalOpen(true);
                        }}
                      >
                        <Edit3 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 4: ROADMAP VIDEO LIBRARY ── */}
      {activeTab === 'videos' && (
        <div data-testid="teacher-roadmap-videos-panel">
          {/* Header Row */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                Thư Viện Video Hướng Dẫn Lộ Trình
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '3px 0 0 0' }}>
                Tải lên hoặc gắn video theo Tổng quan, Tuần học (Tuần 1 → {maxVideoWeek}), Giai đoạn hoặc Bài học. Video được stream trực tiếp qua LAN, học sinh thấy ngay tại vị trí tương ứng.
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void fetchRoadmapVideos(true)}
                disabled={videosLoading}
                title="Quét lại danh sách video & thư mục video/ trên máy chủ"
              >
                <RefreshCw size={14} /> Quét Lại
              </button>
              <button
                type="button"
                data-testid="btn-add-roadmap-video"
                className="btn btn-primary btn-sm"
                onClick={() => openAddVideoModal('upload')}
                style={{ fontWeight: 600 }}
              >
                <Upload size={14} /> Thêm Video Mới
              </button>
            </div>
          </div>

          {/* Server Video Folder Hint + Quick-Attach Unregistered Files */}
          <div
            className="glass-panel"
            style={{
              padding: '12px 16px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              marginBottom: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-secondary)', minWidth: 0 }}>
                <HardDrive size={15} color="var(--accent-cyan)" style={{ flexShrink: 0 }} />
                <span>Thư mục lưu video máy chủ:</span>
                <code
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.76rem',
                    padding: '2px 8px',
                    borderRadius: '6px',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-main)',
                    wordBreak: 'break-all'
                  }}
                >
                  {videoDirPath || 'video/'}
                </code>
              </div>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Hỗ trợ .mp4, .webm, .m4v, .mov · Tối đa 1.5 GB/video
              </span>
            </div>

            {unregisteredVideoFiles.length > 0 && (
              <div
                data-testid="unregistered-video-files-bar"
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: 'var(--primary-subtle)',
                  border: '1px dashed var(--primary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 600, color: 'var(--primary)' }}>
                  <FolderOpen size={15} />
                  <span>
                    Phát hiện {unregisteredVideoFiles.length} file video sẵn có trong thư mục máy chủ chưa được gắn vào lộ trình:
                  </span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {unregisteredVideoFiles.map((uf) => (
                    <button
                      key={uf.fileName}
                      type="button"
                      data-testid={`btn-quick-attach-${uf.fileName}`}
                      onClick={() => openAddVideoModal('local', uf.fileName)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '5px 10px',
                        borderRadius: '7px',
                        border: '1px solid var(--border-medium)',
                        background: 'var(--bg-surface)',
                        color: 'var(--text-main)',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                      title="Bấm để gắn file này vào Tổng quan, Tuần, Giai đoạn hoặc Bài học mà không cần tải lại"
                    >
                      <Plus size={13} color="var(--primary)" />
                      <span>{uf.fileName}</span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                        ({formatVideoSize(uf.sizeBytes)})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Filter & Search Bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'all', label: `Tất cả (${roadmapVideos.length})` },
                  { id: 'overview', label: `Tổng quan (${roadmapVideos.filter((v) => v.scopeType === 'overview').length})` },
                  { id: 'week', label: `Theo Tuần (${roadmapVideos.filter((v) => v.scopeType === 'week').length})` },
                  { id: 'stage', label: `Theo Giai đoạn (${roadmapVideos.filter((v) => v.scopeType === 'stage').length})` },
                  { id: 'lesson', label: `Theo Bài học (${roadmapVideos.filter((v) => v.scopeType === 'lesson').length})` }
                ] as const
              ).map((chip) => {
                const active = videoScopeFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setVideoScopeFilter(chip.id)}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '999px',
                      border: `1px solid ${active ? 'var(--primary)' : 'var(--border-subtle)'}`,
                      background: active ? 'var(--primary)' : 'var(--bg-surface)',
                      color: active ? '#fff' : 'var(--text-secondary)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <div style={{ position: 'relative', minWidth: '240px', flex: '0 1 300px' }}>
              <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
              <input
                type="text"
                className="form-input"
                placeholder="Tìm theo tên video, tuần, file"
                value={videoSearch}
                onChange={(e) => setVideoSearch(e.target.value)}
                style={{ width: '100%', padding: '6px 12px 6px 34px', fontSize: '0.82rem', height: '36px', borderRadius: '9px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)' }}
              />
            </div>
          </div>

          {/* Videos List */}
          {videosLoading ? (
            <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', borderRadius: 'var(--radius-lg)' }}>
              Đang tải danh sách video lộ trình...
            </div>
          ) : filteredRoadmapVideos.length === 0 ? (
            <div
              className="glass-panel"
              style={{
                padding: '44px 24px',
                textAlign: 'center',
                borderRadius: 'var(--radius-lg)',
                border: '1px dashed var(--border-medium)',
                background: 'var(--bg-surface)'
              }}
            >
              <Film size={32} color="var(--text-muted)" style={{ marginBottom: '10px' }} />
              <div style={{ fontSize: '0.96rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '4px' }}>
                {roadmapVideos.length === 0 ? 'Chưa có video nào trong thư viện lộ trình' : 'Không tìm thấy video phù hợp với bộ lọc'}
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0 0 14px 0' }}>
                Bấm “Thêm Video Mới” để tải file .mp4 / .webm từ máy tính hoặc gắn file có sẵn trong thư mục video/.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openAddVideoModal('upload')}
              >
                <Upload size={14} /> Thêm Video Đầu Tiên
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '14px' }}>
              {filteredRoadmapVideos.map((vid) => {
                const badge = getVideoScopeBadge(vid);
                const isMissing = vid.fileExists === false;
                return (
                  <div
                    key={vid.id}
                    data-testid={`teacher-video-card-${vid.id}`}
                    className="glass-panel"
                    style={{
                      padding: '16px',
                      borderRadius: 'var(--radius-lg)',
                      border: `1px solid ${isMissing ? 'var(--status-wa-border, #f59e0b)' : 'var(--border-subtle)'}`,
                      background: 'var(--bg-surface)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '12px'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            padding: '3px 9px',
                            borderRadius: '999px',
                            background: badge.bg,
                            color: badge.color,
                            border: `1px solid ${badge.border}`
                          }}
                        >
                          {badge.label}
                        </span>
                        <span style={{ fontSize: '0.73rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', fontWeight: 600 }}>
                          {formatVideoSize(vid.sizeBytes)}
                        </span>
                      </div>

                      <div style={{ fontSize: '0.96rem', fontWeight: 600, color: 'var(--text-main)', lineHeight: 1.35, marginBottom: '4px' }}>
                        {vid.title}
                      </div>

                      {vid.description && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.45, marginBottom: '8px' }}>
                          {vid.description}
                        </div>
                      )}

                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', wordBreak: 'break-all' }}>
                        {vid.fileName}
                      </div>

                      {isMissing && (
                        <div style={{ marginTop: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', fontWeight: 600, color: 'var(--status-wa-text, #f59e0b)' }}>
                          <AlertTriangle size={13} /> Không tìm thấy file gốc trên ổ cứng máy chủ
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                      <button
                        type="button"
                        data-testid={`btn-preview-video-${vid.id}`}
                        disabled={isMissing}
                        onClick={() => setPreviewVideo(vid)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '8px',
                          border: '1px solid var(--primary)',
                          background: isMissing ? 'var(--bg-surface-elevated)' : 'var(--primary-subtle)',
                          color: isMissing ? 'var(--text-muted)' : 'var(--primary)',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: isMissing ? 'not-allowed' : 'pointer'
                        }}
                      >
                        <Play size={13} fill="currentColor" /> Xem Thử
                      </button>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          data-testid={`btn-edit-video-${vid.id}`}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 10px', fontSize: '0.76rem' }}
                          onClick={() => openEditVideoModal(vid)}
                        >
                          <Edit3 size={13} /> Sửa
                        </button>
                        <button
                          type="button"
                          data-testid={`btn-delete-video-${vid.id}`}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 10px', fontSize: '0.76rem', color: 'var(--status-wa-text, #ef4444)' }}
                          onClick={() => {
                            setDeleteVideoTarget(vid);
                            setDeletePhysicalFile(!vid.isBuiltin);
                          }}
                        >
                          <Trash2 size={13} /> Xóa
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── MODAL: STUDENT PREVIEW (XEM TRƯỚC NHƯ HỌC SINH) ── */}
      <AppModal
        isOpen={Boolean(previewLesson)}
        onClose={closePreviewModal}
        maxWidth={860}
        maxHeight="90vh"
        icon={<Eye size={18} />}
        title={previewLesson?.title || '(Chưa đặt tiêu đề bài học)'}
        subtitle={
          previewLesson ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
              <span className="badge diff-tag-medium" style={{ fontSize: '0.72rem' }}>
                Tuần {previewLesson.week || 1}
              </span>
              <span className={`badge ${previewLesson.priority === 'MUST' ? 'diff-tag-easy' : 'diff-tag-hard'}`} style={{ fontSize: '0.72rem' }}>
                {previewLesson.priority === 'MUST' ? 'Bắt buộc' : 'Mở rộng'}
              </span>
              <span className="badge diff-tag-easy" style={{ fontSize: '0.72rem' }}>
                {previewLesson.difficulty || 'Dễ'}
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Clock size={12} /> {previewLesson.estimatedMinutes || 45} phút
              </span>
            </div>
          ) : undefined
        }
        headerExtra={
          previewLesson ? (
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--accent-cyan)', whiteSpace: 'nowrap' }}>
              XEM TRƯỚC HỌC SINH • {previewLesson.id || 'Mới'}
            </span>
          ) : undefined
        }
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={closePreviewModal}>
              Đóng xem trước
            </button>
          </div>
        }
      >
        {previewLesson && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Skills & Prerequisites */}
              {((previewLesson.newSkills && previewLesson.newSkills.length > 0) ||
                (previewLesson.prerequisiteIds && previewLesson.prerequisiteIds.length > 0)) && (
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                  {previewLesson.prerequisiteIds && previewLesson.prerequisiteIds.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <GitBranch size={12} /> Tiên quyết:
                      </span>
                      {previewLesson.prerequisiteIds.map(pid => (
                        <span key={pid} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '4px', background: 'var(--status-tle-bg)', color: 'var(--status-tle-text)', border: '1px solid var(--status-tle-border)' }}>
                          {lessonById.get(pid)?.title || pid}
                        </span>
                      ))}
                    </div>
                  )}
                  {previewLesson.newSkills && previewLesson.newSkills.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      {previewLesson.newSkills.map(sk => (
                        <span key={sk} style={{ fontSize: '0.72rem', padding: '2px 7px', borderRadius: '4px', background: 'var(--primary-subtle)', color: 'var(--accent-cyan)', fontWeight: 600 }}>
                          #{sk}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Theory */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: 'var(--accent-cyan)', fontWeight: 600, fontSize: '0.92rem' }}>
                  <BookOpen size={17} /> Lý Thuyết Trọng Tâm
                </div>
                <div style={{
                  background: 'var(--bg-app)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '16px',
                  fontSize: '0.86rem',
                  lineHeight: 1.65,
                  color: 'var(--text-main)'
                }}>
                  {(previewLesson.theoryNote || previewLesson.shortTheoryNote) ? (
                    <MathText content={previewLesson.theoryNote || previewLesson.shortTheoryNote} />
                  ) : (
                    <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Chưa có nội dung lý thuyết.</span>
                  )}
                </div>
              </div>

              {/* Worked Example */}
              {previewLesson.workedExample && (previewLesson.workedExample.statement || previewLesson.workedExample.solutionCode) && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: 'var(--accent-emerald)', fontWeight: 600, fontSize: '0.92rem' }}>
                    <Code2 size={17} /> Ví Dụ Mẫu & Lời Giải Hoàn Chỉnh
                  </div>
                  <div style={{
                    background: 'var(--bg-app)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px'
                  }}>
                    {previewLesson.workedExample.statement && (
                      <div>
                        <strong style={{ color: 'var(--text-main)', fontSize: '0.85rem' }}>Đề bài ví dụ:</strong>
                        <div style={{ marginTop: '4px', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                          <MathText content={previewLesson.workedExample.statement} />
                        </div>
                      </div>
                    )}

                    {(previewLesson.workedExample.sampleInput || previewLesson.workedExample.sampleOutput) && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div>
                          <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>INPUT MẪU:</span>
                          <pre style={{
                            background: 'var(--bg-code, var(--bg-surface-elevated))',
                            border: '1px solid var(--border-subtle)',
                            padding: '8px 12px',
                            borderRadius: '6px',
                            fontSize: '0.8rem',
                            fontFamily: 'var(--font-mono)',
                            margin: '4px 0 0 0',
                            color: 'var(--accent-cyan)',
                            overflowX: 'auto'
                          }}>
                            {previewLesson.workedExample.sampleInput || '(trống)'}
                          </pre>
                        </div>
                        <div>
                          <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>OUTPUT MẪU:</span>
                          <pre style={{
                            background: 'var(--bg-code, var(--bg-surface-elevated))',
                            border: '1px solid var(--border-subtle)',
                            padding: '8px 12px',
                            borderRadius: '6px',
                            fontSize: '0.8rem',
                            fontFamily: 'var(--font-mono)',
                            margin: '4px 0 0 0',
                            color: 'var(--accent-emerald)',
                            overflowX: 'auto'
                          }}>
                            {previewLesson.workedExample.sampleOutput || '(trống)'}
                          </pre>
                        </div>
                      </div>
                    )}

                    {previewLesson.workedExample.solutionCode && (
                      <div>
                        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>MÃ NGUỒN C++17 CHUẨN:</span>
                        <pre style={{
                          background: 'var(--bg-code, var(--bg-surface-elevated))',
                          border: '1px solid var(--border-medium)',
                          padding: '12px 14px',
                          borderRadius: '8px',
                          fontSize: '0.8rem',
                          fontFamily: 'var(--font-mono)',
                          lineHeight: 1.5,
                          color: 'var(--text-main)',
                          overflowX: 'auto',
                          margin: '4px 0 0 0'
                        }}>
                          {previewLesson.workedExample.solutionCode}
                        </pre>
                      </div>
                    )}

                    {previewLesson.workedExample.explanationSteps && previewLesson.workedExample.explanationSteps.length > 0 && (
                      <div>
                        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>CÁC BƯỚC TƯ DUY GIẢI THUẬT:</span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                          {previewLesson.workedExample.explanationSteps.map((step, sIdx) => (
                            <div key={sIdx} style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                              <span style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}>•</span>
                              <MathText content={step} style={{ display: 'inline', flex: 1 }} />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Hints */}
              {previewLesson.hints && previewLesson.hints.length > 0 && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: 'var(--accent-amber)', fontWeight: 600, fontSize: '0.88rem' }}>
                    <HelpCircle size={16} /> Gợi Ý Tư Duy Làm Bài
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {previewLesson.hints.map((h, hIdx) => (
                      <div key={hIdx} style={{
                        fontSize: '0.82rem',
                        color: 'var(--text-main)',
                        background: 'var(--status-tle-bg)',
                        border: '1px solid var(--status-tle-border)',
                        padding: '8px 12px',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: '6px'
                      }}>
                        <Lightbulb size={14} style={{ color: 'var(--accent-amber)', flexShrink: 0, marginTop: '2px' }} />
                        <MathText content={h} style={{ display: 'inline', flex: 1 }} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Attached Practice Exercises */}
              {previewLesson.problemIds && previewLesson.problemIds.length > 0 && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-main)', fontWeight: 600, fontSize: '0.88rem' }}>
                      <Layers size={16} color="var(--accent-cyan)" /> Bài Tập Thực Hành Đính Kèm ({previewLesson.problemIds.length})
                    </div>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      Nhấp vào bài tập để xem trước đề bài
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px' }}>
                    {previewLesson.problemIds.map(pid => {
                      const prob = problemByCode.get(pid.toUpperCase());
                      const isSelected = previewProblemCode === pid;
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => setPreviewProblemCode(isSelected ? null : pid)}
                          style={{
                            textAlign: 'left',
                            padding: '10px 12px',
                            borderRadius: '6px',
                            background: isSelected ? 'var(--primary-subtle)' : 'var(--bg-app)',
                            border: `1px solid ${isSelected ? 'var(--accent-cyan)' : 'var(--border-subtle)'}`,
                            cursor: 'pointer'
                          }}
                        >
                          <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.8rem', color: 'var(--accent-cyan)' }}>{pid}</div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>{prob?.title || 'Bài tập kho đề'}</div>
                        </button>
                      );
                    })}
                  </div>
                  {previewProblemCode && (() => {
                    const selectedProb = problemByCode.get(previewProblemCode.toUpperCase());
                    if (!selectedProb) return null;
                    return (
                      <div style={{ marginTop: '12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-medium)', overflow: 'hidden', maxHeight: '380px', display: 'flex', flexDirection: 'column' }}>
                        <ProblemStatementReader
                          code={selectedProb.code}
                          title={selectedProb.title}
                          description={selectedProb.description || selectedProb.statement || ''}
                          inputFormat={selectedProb.inputDescription}
                          outputFormat={selectedProb.outputDescription}
                          constraints={selectedProb.constraints}
                          samples={selectedProb.samples || []}
                          timeLimitMs={selectedProb.timeLimit}
                          memoryLimitMb={selectedProb.memoryLimit}
                          documentUrl={selectedProb.pdfUrl ? `${serverUrl}${selectedProb.pdfUrl}` : undefined}
                          documentFileName={selectedProb.pdfFileName}
                          serverUrl={serverUrl}
                          fallbackHtml={selectedProb.statementHtml}
                        />
                      </div>
                    );
                  })()}
                </div>
              )}
          </div>
        )}
      </AppModal>

      {/* ── MODAL: EDIT STAGE ── */}
      {isStageModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--bg-overlay, rgba(0,0,0,0.7))', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div className="glass-panel" style={{ width: '640px', maxWidth: '95vw', maxHeight: '90vh', background: 'var(--bg-surface-elevated)', borderRadius: 'var(--radius-lg)', display: 'flex', flexDirection: 'column', overflow: 'hidden', border: '1px solid var(--border-medium)' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-surface)' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-main)' }}>Chỉnh Sửa Giai Đoạn</h3>
              <button onClick={() => setIsStageModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            <form onSubmit={handleSaveStage} style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Tiêu Đề Giai Đoạn</label>
                <input
                  type="text"
                  className="input-field"
                  value={stageForm.title || ''}
                  onChange={e => setStageForm({ ...stageForm, title: e.target.value })}
                  style={{ width: '100%', marginTop: '4px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Phạm Vi Tuần</label>
                  <input
                    type="text"
                    className="input-field"
                    value={stageForm.weekRange || ''}
                    onChange={e => setStageForm({ ...stageForm, weekRange: e.target.value })}
                    placeholder="VD: Tuần 1–3"
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Tháng</label>
                  <input
                    type="text"
                    className="input-field"
                    value={stageForm.monthRange || ''}
                    onChange={e => setStageForm({ ...stageForm, monthRange: e.target.value })}
                    placeholder="VD: Tháng 1"
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Điểm Chuẩn Vượt (%)</label>
                  <input
                    type="number"
                    className="input-field"
                    value={stageForm.passScore ?? 70}
                    onChange={e => setStageForm({ ...stageForm, passScore: Number(e.target.value) })}
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Mục Tiêu Giai Đoạn</label>
                <textarea
                  className="input-field"
                  rows={3}
                  value={stageForm.goal || ''}
                  onChange={e => setStageForm({ ...stageForm, goal: e.target.value })}
                  style={{ width: '100%', marginTop: '4px', resize: 'vertical' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Chuẩn Kỹ Năng Đầu Ra</label>
                <textarea
                  className="input-field"
                  rows={2}
                  value={stageForm.skillGained || stageForm.skillGainedAtEnd || ''}
                  onChange={e => setStageForm({ ...stageForm, skillGained: e.target.value, skillGainedAtEnd: e.target.value })}
                  style={{ width: '100%', marginTop: '4px', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsStageModalOpen(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm" style={{ fontWeight: 600 }}>Lưu Thay Đổi</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: CREATE/EDIT LESSON ── */}
      {isLessonModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--bg-overlay, rgba(0,0,0,0.75))', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div className="glass-panel" style={{ width: '880px', maxWidth: '95vw', maxHeight: '92vh', background: 'var(--bg-surface-elevated)', borderRadius: 'var(--radius-lg)', display: 'flex', flexDirection: 'column', overflow: 'hidden', border: '1px solid var(--border-medium)' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-surface)' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-main)' }}>
                {lessons.some(l => l.id === lessonForm.id) ? `Chỉnh Sửa Bài Học [${lessonForm.id}]` : 'Thêm Bài Học Mới'}
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setPreviewLesson(lessonForm)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.76rem', color: 'var(--accent-cyan)' }}
                >
                  <Eye size={13} /> Xem trước như Học sinh
                </button>
                <button onClick={() => setIsLessonModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
              </div>
            </div>

            <form onSubmit={handleSaveLesson} style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Row 1: ID, Title, Stage, Week */}
              <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 140px 90px', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Mã Bài Học</label>
                  <input
                    type="text"
                    className="input-field"
                    value={lessonForm.id || ''}
                    onChange={e => setLessonForm({ ...lessonForm, id: e.target.value })}
                    style={{ width: '100%', marginTop: '4px', fontFamily: 'var(--font-mono)' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Tiêu Đề Bài Học *</label>
                  <input
                    type="text"
                    className="input-field"
                    value={lessonForm.title || ''}
                    onChange={e => setLessonForm({ ...lessonForm, title: e.target.value })}
                    placeholder="VD: Cấu trúc chương trình C++ & Fast I/O"
                    style={{ width: '100%', marginTop: '4px' }}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Giai Đoạn</label>
                  <select
                    className="input-field"
                    value={lessonForm.stageId || 'stage-1'}
                    onChange={e => setLessonForm({ ...lessonForm, stageId: e.target.value })}
                    style={{ width: '100%', marginTop: '4px' }}
                  >
                    {stages.map(stg => (
                      <option key={stg.id} value={stg.id}>Stage {stg.order}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Tuần</label>
                  <input
                    type="number"
                    className="input-field"
                    value={lessonForm.week || 1}
                    onChange={e => setLessonForm({ ...lessonForm, week: Number(e.target.value) })}
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
              </div>

              {/* Row 2: Priority, Difficulty, Estimated Minutes, Order */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Độ Ưu Tiên</label>
                  <select
                    className="input-field"
                    value={lessonForm.priority || 'MUST'}
                    onChange={e => setLessonForm({ ...lessonForm, priority: e.target.value as any })}
                    style={{ width: '100%', marginTop: '4px' }}
                  >
                    <option value="MUST">Bắt buộc (MUST)</option>
                    <option value="NICE_TO_HAVE">Mở rộng (NICE_TO_HAVE)</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Độ Khó</label>
                  <select
                    className="input-field"
                    value={lessonForm.difficulty || 'Dễ'}
                    onChange={e => setLessonForm({ ...lessonForm, difficulty: e.target.value as any })}
                    style={{ width: '100%', marginTop: '4px' }}
                  >
                    <option value="Dễ">Dễ</option>
                    <option value="Trung bình">Trung bình</option>
                    <option value="Khó">Khó</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Thời Lượng (Phút)</label>
                  <input
                    type="number"
                    className="input-field"
                    value={lessonForm.estimatedMinutes || 45}
                    onChange={e => setLessonForm({ ...lessonForm, estimatedMinutes: Number(e.target.value) })}
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Thứ Tự Bài</label>
                  <input
                    type="number"
                    className="input-field"
                    value={lessonForm.order || 1}
                    onChange={e => setLessonForm({ ...lessonForm, order: Number(e.target.value) })}
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
              </div>

              {/* Theory Note */}
              <div>
                <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <BookOpen size={14} /> Tóm Tắt Lý Thuyết Trọng Tâm (Markdown & C++ Code)
                </label>
                <textarea
                  className="input-field"
                  rows={5}
                  value={lessonForm.theoryNote || lessonForm.shortTheoryNote || ''}
                  onChange={e => setLessonForm({ ...lessonForm, theoryNote: e.target.value, shortTheoryNote: e.target.value })}
                  style={{ width: '100%', marginTop: '4px', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', resize: 'vertical' }}
                  placeholder="### Kiến thức trọng tâm&#10;Giải thích ngắn gọn lý thuyết và đoạn code mẫu"
                />
                {(lessonForm.theoryNote || lessonForm.shortTheoryNote) && (
                  <div style={{ marginTop: '8px', padding: '10px 14px', background: 'var(--bg-app)', borderRadius: '6px', border: '1px dashed var(--border-medium)', fontSize: '0.82rem' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--accent-cyan)', marginBottom: '4px' }}>XEM TRƯỚC HIỂN THỊ CÔNG THỨC TOÁN (KATEX):</div>
                    <MathText content={lessonForm.theoryNote || lessonForm.shortTheoryNote} />
                  </div>
                )}
              </div>

              {/* Worked Example */}
              <div style={{ background: 'var(--bg-app)', padding: '14px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent-emerald)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Code2 size={16} /> Ví Dụ Minh Họa & Lời Giải Mẫu C++17
                </div>

                <div style={{ marginBottom: '10px' }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Đề Bài Ví Dụ Minh Họa</label>
                  <input
                    type="text"
                    className="input-field"
                    value={lessonForm.workedExample?.statement || ''}
                    onChange={e => setLessonForm({
                      ...lessonForm,
                      workedExample: {
                        ...(lessonForm.workedExample as any),
                        statement: e.target.value
                      }
                    })}
                    placeholder="VD: Cho hai số A và B. Tính và in ra tổng A + B"
                    style={{ width: '100%', marginTop: '3px' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Input Mẫu</label>
                    <textarea
                      className="input-field"
                      rows={2}
                      value={lessonForm.workedExample?.sampleInput || ''}
                      onChange={e => setLessonForm({
                        ...lessonForm,
                        workedExample: {
                          ...(lessonForm.workedExample as any),
                          sampleInput: e.target.value
                        }
                      })}
                      style={{ width: '100%', marginTop: '3px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Output Mẫu</label>
                    <textarea
                      className="input-field"
                      rows={2}
                      value={lessonForm.workedExample?.sampleOutput || ''}
                      onChange={e => setLessonForm({
                        ...lessonForm,
                        workedExample: {
                          ...(lessonForm.workedExample as any),
                          sampleOutput: e.target.value
                        }
                      })}
                      style={{ width: '100%', marginTop: '3px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Mã Nguồn C++17 Giải Mẫu</label>
                  <textarea
                    className="input-field"
                    rows={6}
                    value={lessonForm.workedExample?.solutionCode || ''}
                    onChange={e => setLessonForm({
                      ...lessonForm,
                      workedExample: {
                        ...(lessonForm.workedExample as any),
                        solutionCode: e.target.value
                      }
                    })}
                    style={{ width: '100%', marginTop: '3px', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', resize: 'vertical' }}
                  />
                </div>

                {/* Explanation Steps quick add */}
                <div style={{ marginTop: '10px' }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Các bước giải thích thuật toán</label>
                  <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                    <input
                      type="text"
                      className="input-field"
                      value={explanationStepInput}
                      onChange={e => setExplanationStepInput(e.target.value)}
                      placeholder="Thêm bước giải thích"
                      style={{ flex: 1, fontSize: '0.8rem' }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        if (!explanationStepInput.trim()) return;
                        const prevSteps = lessonForm.workedExample?.explanationSteps || [];
                        setLessonForm({
                          ...lessonForm,
                          workedExample: {
                            ...(lessonForm.workedExample as any),
                            explanationSteps: [...prevSteps, explanationStepInput.trim()]
                          }
                        });
                        setExplanationStepInput('');
                      }}
                    >
                      + Thêm
                    </button>
                  </div>
                  {(lessonForm.workedExample?.explanationSteps || []).length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}>
                      {(lessonForm.workedExample?.explanationSteps || []).map((st, idx) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem', padding: '4px 8px', background: 'var(--bg-surface)', borderRadius: '4px', border: '1px solid var(--border-subtle)' }}>
                          <span>• {st}</span>
                          <button
                            type="button"
                            onClick={() => {
                              const next = (lessonForm.workedExample?.explanationSteps || []).filter((_, i) => i !== idx);
                              setLessonForm({
                                ...lessonForm,
                                workedExample: { ...(lessonForm.workedExample as any), explanationSteps: next }
                              });
                            }}
                            style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Hints quick add */}
              <div>
                <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--accent-amber)' }}>Gợi Ý Tư Duy (Hints)</label>
                <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                  <input
                    type="text"
                    className="input-field"
                    value={hintInput}
                    onChange={e => setHintInput(e.target.value)}
                    placeholder="Thêm gợi ý ngắn cho học sinh"
                    style={{ flex: 1, fontSize: '0.8rem' }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      if (!hintInput.trim()) return;
                      setLessonForm({ ...lessonForm, hints: [...(lessonForm.hints || []), hintInput.trim()] });
                      setHintInput('');
                    }}
                  >
                    + Thêm
                  </button>
                </div>
                {(lessonForm.hints || []).length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}>
                    {(lessonForm.hints || []).map((h, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem', padding: '4px 8px', background: 'var(--status-tle-bg)', borderRadius: '4px', border: '1px solid var(--status-tle-border)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <Lightbulb size={13} style={{ color: 'var(--accent-amber)', flexShrink: 0 }} /> {h}
                        </span>
                        <button
                          type="button"
                          onClick={() => setLessonForm({ ...lessonForm, hints: (lessonForm.hints || []).filter((_, i) => i !== idx) })}
                          style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsLessonModalOpen(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm" style={{ fontWeight: 600 }}>Lưu Bài Học</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: LEGACY TOPIC CREATE/EDIT ── */}
      {isTopicModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--bg-overlay, rgba(0,0,0,0.75))', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div className="glass-panel" style={{ width: '580px', maxWidth: '95vw', background: 'var(--bg-surface-elevated)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-medium)', overflow: 'hidden' }}>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-surface)' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)' }}>
                {currentTopic.id ? 'Chỉnh Sửa Chủ Đề Tự Do' : 'Thêm Chủ Đề Tự Do Mới'}
              </h3>
              <button onClick={() => setIsTopicModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <form onSubmit={handleSaveTopic} style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Tên Chủ Đề *</label>
                <input
                  type="text"
                  className="input-field"
                  value={currentTopic.title || ''}
                  onChange={e => setCurrentTopic({ ...currentTopic, title: e.target.value })}
                  required
                  style={{ width: '100%', marginTop: '4px' }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Cấp Độ</label>
                  <select
                    className="input-field"
                    value={currentTopic.level || 'Cơ bản'}
                    onChange={e => setCurrentTopic({ ...currentTopic, level: e.target.value })}
                    style={{ width: '100%', marginTop: '4px' }}
                  >
                    <option value="Cơ bản">Cơ bản</option>
                    <option value="Trung cấp">Trung cấp</option>
                    <option value="Nâng cao">Nâng cao</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Thứ Tự</label>
                  <input
                    type="number"
                    className="input-field"
                    value={currentTopic.order || 1}
                    onChange={e => setCurrentTopic({ ...currentTopic, order: Number(e.target.value) })}
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
              </div>
              <div>
                <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Mô Tả Ngắn</label>
                <textarea
                  className="input-field"
                  rows={2}
                  value={currentTopic.description || ''}
                  onChange={e => setCurrentTopic({ ...currentTopic, description: e.target.value })}
                  style={{ width: '100%', marginTop: '4px' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Hướng Dẫn / Lý Thuyết</label>
                <textarea
                  className="input-field"
                  rows={4}
                  value={currentTopic.guide || ''}
                  onChange={e => setCurrentTopic({ ...currentTopic, guide: e.target.value })}
                  style={{ width: '100%', marginTop: '4px' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsTopicModalOpen(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm" style={{ fontWeight: 600 }}>Lưu Chủ Đề</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: ASSIGN PROBLEMS (TO LESSON, STAGE CHECKPOINT, OR TOPIC) ── */}
      {assignTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--bg-overlay, rgba(0,0,0,0.75))', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div className="glass-panel" style={{ width: '720px', maxWidth: '95vw', maxHeight: '88vh', background: 'var(--bg-surface-elevated)', borderRadius: 'var(--radius-lg)', display: 'flex', flexDirection: 'column', overflow: 'hidden', border: '1px solid var(--border-medium)' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-surface)' }}>
              <div>
                <span style={{ fontSize: '0.74rem', color: 'var(--accent-cyan)', fontWeight: 600, textTransform: 'uppercase' }}>
                  GÁN BÀI TẬP VÀO:
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  {assignTarget.title}
                </h3>
              </div>
              <button onClick={() => setAssignTarget(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  className="input-field"
                  placeholder="Tìm mã hoặc tên bài tập trong kho"
                  value={problemSearchQuery}
                  onChange={e => setProblemSearchQuery(e.target.value)}
                  style={{ width: '100%', paddingLeft: '32px', fontSize: '0.82rem' }}
                />
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--accent-emerald)', fontWeight: 600 }}>
                Đã chọn: {selectedProblemCodes.length} bài
              </span>
            </div>

            <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '8px' }}>
              {problems
                .filter(p => {
                  if (!problemSearchQuery) return true;
                  const q = problemSearchQuery.toLowerCase();
                  return p.code.toLowerCase().includes(q) || p.title.toLowerCase().includes(q);
                })
                .map(p => {
                  const isChecked = selectedProblemCodes.includes(p.code);
                  return (
                    <div
                      key={p.id}
                      onClick={() => handleToggleProblemCode(p.code)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '6px',
                        border: isChecked ? '1.5px solid var(--accent-emerald)' : '1px solid var(--border-subtle)',
                        background: isChecked ? 'var(--status-ac-bg)' : 'var(--bg-app)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.82rem', color: isChecked ? 'var(--status-ac-text)' : 'var(--accent-cyan)' }}>
                            {p.code}
                          </span>
                          <span className={`badge ${p.difficulty === 'Dễ' ? 'diff-tag-easy' : p.difficulty === 'Trung bình' ? 'diff-tag-medium' : 'diff-tag-hard'}`} style={{ fontSize: '0.64rem', padding: '1px 5px' }}>
                            {p.difficulty}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '2px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {p.title}
                        </div>
                      </div>

                      <div style={{ width: '18px', height: '18px', borderRadius: '4px', border: `1.5px solid ${isChecked ? 'var(--accent-emerald)' : 'var(--border-medium)'}`, background: isChecked ? 'var(--accent-emerald)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {isChecked && <Check size={12} color="#fff" strokeWidth={3} />}
                      </div>
                    </div>
                  );
                })}
            </div>

            <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: 'var(--bg-surface)' }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setAssignTarget(null)}>Hủy</button>
              <button className="btn btn-primary btn-sm" onClick={handleSaveAssignedProblems} style={{ fontWeight: 600 }}>
                Lưu Danh Sách Bài Tập
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: ADD / EDIT ROADMAP VIDEO ── */}
      {isVideoModalOpen && (
        <div
          data-testid="roadmap-video-editor-modal"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--bg-overlay, rgba(0, 0, 0, 0.72))',
            zIndex: 1300,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
          onClick={handleCloseVideoModal}
        >
          <div
            className="glass-panel"
            style={{
              width: '620px',
              maxWidth: '95vw',
              maxHeight: '90vh',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-surface-elevated)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-lg)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-surface)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '34px', height: '34px', borderRadius: '9px', background: 'var(--primary-subtle)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Film size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    {videoModalMode === 'edit' ? 'Chỉnh Sửa Thông Tin Video' : 'Thêm Video Vào Lộ Trình'}
                  </h3>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    Học sinh trong mạng LAN sẽ xem trực tiếp từ máy chủ mà không cần tải lại app
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseVideoModal}
                disabled={videoSaving}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: videoSaving ? 'not-allowed' : 'pointer', padding: '4px' }}
                aria-label="Đóng"
              >
                <X size={20} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '18px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Source mode switcher when adding */}
              {videoModalMode !== 'edit' && (
                <div style={{ display: 'flex', gap: '8px', background: 'var(--bg-surface)', padding: '4px', borderRadius: '9px', border: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    disabled={videoSaving}
                    onClick={() => setVideoModalMode('upload')}
                    style={{
                      flex: 1,
                      padding: '7px 12px',
                      borderRadius: '7px',
                      border: 'none',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      background: videoModalMode === 'upload' ? 'var(--primary)' : 'transparent',
                      color: videoModalMode === 'upload' ? '#fff' : 'var(--text-secondary)'
                    }}
                  >
                    <Upload size={14} /> Tải File Từ Máy Tính
                  </button>
                  <button
                    type="button"
                    disabled={videoSaving}
                    onClick={() => setVideoModalMode('local')}
                    style={{
                      flex: 1,
                      padding: '7px 12px',
                      borderRadius: '7px',
                      border: 'none',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      background: videoModalMode === 'local' ? 'var(--primary)' : 'transparent',
                      color: videoModalMode === 'local' ? '#fff' : 'var(--text-secondary)'
                    }}
                  >
                    <FolderOpen size={14} /> Chọn File Sẵn Trong Thư Mục video/ ({unregisteredVideoFiles.length})
                  </button>
                </div>
              )}

              {/* Upload Dropzone */}
              {videoModalMode === 'upload' && (
                <div>
                  <input
                    ref={videoFileInputRef}
                    data-testid="input-roadmap-video-file"
                    type="file"
                    accept=".mp4,.webm,.m4v,.mov,video/mp4,video/webm,video/quicktime"
                    style={{ display: 'none' }}
                    onChange={(e) => handlePickVideoFile(e.target.files?.[0] || null)}
                  />
                  <div
                    onClick={() => !videoSaving && videoFileInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!videoSaving) setVideoDragActive(true);
                    }}
                    onDragLeave={() => setVideoDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setVideoDragActive(false);
                      if (!videoSaving) handlePickVideoFile(e.dataTransfer.files?.[0] || null);
                    }}
                    style={{
                      padding: '22px 16px',
                      borderRadius: '10px',
                      border: `2px dashed ${videoDragActive || videoSelectedFile ? 'var(--primary)' : 'var(--border-medium)'}`,
                      background: videoDragActive ? 'var(--primary-subtle)' : 'var(--bg-surface)',
                      textAlign: 'center',
                      cursor: videoSaving ? 'not-allowed' : 'pointer',
                      transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
                    }}
                  >
                    {videoSelectedFile ? (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                        <CheckCircle2 size={24} color="var(--accent-emerald)" />
                        <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-main)', wordBreak: 'break-all' }}>
                          {videoSelectedFile.name}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                          Dung lượng: <strong>{formatVideoSize(videoSelectedFile.size)}</strong> · Bấm để chọn file khác
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                        <Upload size={24} color="var(--primary)" />
                        <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-main)' }}>
                          Kéo thả file video vào đây hoặc bấm để chọn từ máy tính
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          Định dạng hỗ trợ: MP4, WebM, M4V, MOV (stream thẳng xuống đĩa, tối đa 1.5 GB)
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Local File Picker */}
              {videoModalMode === 'local' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                    Chọn file có sẵn trong thư mục video/ của máy chủ
                  </label>
                  {unregisteredVideoFiles.length === 0 ? (
                    <div style={{ padding: '12px', borderRadius: '8px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Hiện không có file video mới nào chưa gắn trong <code>{videoDirPath || 'video/'}</code>. Hãy chép file `.mp4` vào thư mục đó rồi bấm “Quét Lại”, hoặc dùng tab “Tải File Từ Máy Tính”.
                    </div>
                  ) : (
                    <select
                      data-testid="select-local-roadmap-video"
                      className="form-input"
                      value={videoLocalFileName}
                      onChange={(e) => {
                        const fn = e.target.value;
                        setVideoLocalFileName(fn);
                        if (!videoTitleInput.trim() && fn) {
                          setVideoTitleInput(fn.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim());
                        }
                      }}
                      style={{ width: '100%', fontSize: '0.84rem', padding: '9px 12px', borderRadius: '9px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)' }}
                    >
                      {unregisteredVideoFiles.map((f) => (
                        <option key={f.fileName} value={f.fileName}>
                          {f.fileName} ({formatVideoSize(f.sizeBytes)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {/* Title */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                  Tiêu đề hiển thị *
                </label>
                <input
                  data-testid="input-roadmap-video-title"
                  type="text"
                  className="form-input"
                  value={videoTitleInput}
                  disabled={videoSaving}
                  onChange={(e) => setVideoTitleInput(e.target.value)}
                  placeholder="VD: Tổng quan Tuần 1 — Làm quen C++17, Biến & Nhập Xuất"
                  style={{ width: '100%', fontSize: '0.86rem', padding: '9px 12px', borderRadius: '9px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)' }}
                />
              </div>

              {/* Description */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                  Mô tả ngắn (tùy chọn)
                </label>
                <textarea
                  data-testid="input-roadmap-video-desc"
                  className="form-input"
                  rows={2}
                  value={videoDescInput}
                  disabled={videoSaving}
                  onChange={(e) => setVideoDescInput(e.target.value)}
                  placeholder="Tóm tắt nội dung chính học sinh sẽ nắm được sau khi xem video này"
                  style={{ width: '100%', fontSize: '0.83rem', resize: 'vertical', padding: '9px 12px', borderRadius: '9px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', lineHeight: 1.45 }}
                />
              </div>

              {/* Scope Selector */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Vị trí hiển thị trong Lộ trình *
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                  {(
                    [
                      { id: 'overview', label: 'Tổng quan' },
                      { id: 'week', label: 'Theo Tuần' },
                      { id: 'stage', label: 'Giai đoạn' },
                      { id: 'lesson', label: 'Bài học' }
                    ] as const
                  ).map((opt) => {
                    const active = videoScopeInput === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`btn-video-scope-${opt.id}`}
                        disabled={videoSaving}
                        onClick={() => setVideoScopeInput(opt.id)}
                        style={{
                          padding: '8px 6px',
                          borderRadius: '8px',
                          border: `1.5px solid ${active ? 'var(--primary)' : 'var(--border-subtle)'}`,
                          background: active ? 'var(--primary-subtle)' : 'var(--bg-surface)',
                          color: active ? 'var(--primary)' : 'var(--text-secondary)',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Scope Target */}
              {videoScopeInput === 'week' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Chọn Tuần học (1 → {maxVideoWeek})
                  </label>
                  <select
                    data-testid="select-roadmap-video-week"
                    className="form-input"
                    value={videoWeekInput}
                    disabled={videoSaving}
                    onChange={(e) => setVideoWeekInput(Number(e.target.value))}
                    style={{ width: '100%', fontSize: '0.84rem', padding: '9px 12px', borderRadius: '9px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)' }}
                  >
                    {Array.from({ length: maxVideoWeek }, (_, i) => i + 1).map((w) => (
                      <option key={w} value={w}>
                        Tuần {w}
                      </option>
                    ))}
                  </select>
                  {lessonsInSelectedVideoWeek.length > 0 && (
                    <div style={{ marginTop: '6px', fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                      Các bài trong Tuần {videoWeekInput}:{' '}
                      {lessonsInSelectedVideoWeek.map((l) => `${l.id} (${l.title})`).join(' · ')}
                    </div>
                  )}
                </div>
              )}

              {videoScopeInput === 'stage' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Chọn Giai đoạn
                  </label>
                  <select
                    data-testid="select-roadmap-video-stage"
                    className="form-input"
                    value={videoStageInput}
                    disabled={videoSaving}
                    onChange={(e) => setVideoStageInput(e.target.value)}
                    style={{ width: '100%', fontSize: '0.84rem', padding: '9px 12px', borderRadius: '9px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)' }}
                  >
                    {stages.map((st) => (
                      <option key={st.id} value={st.id}>
                        Giai đoạn {st.order}: {st.title} ({st.weekRange})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {videoScopeInput === 'lesson' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '5px' }}>
                    Chọn Bài học cụ thể
                  </label>
                  <select
                    data-testid="select-roadmap-video-lesson"
                    className="form-input"
                    value={videoLessonInput}
                    disabled={videoSaving}
                    onChange={(e) => setVideoLessonInput(e.target.value)}
                    style={{ width: '100%', fontSize: '0.84rem', padding: '9px 12px', borderRadius: '9px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)' }}
                  >
                    {lessons.map((les) => (
                      <option key={les.id} value={les.id}>
                        [Tuần {les.week}] {les.id} — {les.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Upload Progress Bar */}
              {videoUploadProgress && (
                <div style={{ padding: '12px 14px', borderRadius: '9px', background: 'var(--bg-surface)', border: '1px solid var(--primary)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', fontWeight: 600, marginBottom: '6px' }}>
                    <span style={{ color: 'var(--primary)' }}>
                      Đang tải video lên máy chủ... {videoUploadProgress.percent}%
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                      {formatVideoSize(videoUploadProgress.loaded)} / {formatVideoSize(videoUploadProgress.total)}
                    </span>
                  </div>
                  <div style={{ width: '100%', height: '8px', borderRadius: '999px', background: 'var(--bg-surface-elevated)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${videoUploadProgress.percent}%`,
                        height: '100%',
                        background: 'var(--primary)',
                        transition: 'width 0.15s ease'
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '10px', background: 'var(--bg-surface)' }}>
              {videoSaving && videoModalMode === 'upload' ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleAbortVideoUpload}>
                  Hủy Tải Lên
                </button>
              ) : (
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleCloseVideoModal} disabled={videoSaving}>
                  Đóng
                </button>
              )}
              <button
                type="button"
                data-testid="btn-submit-roadmap-video"
                className="btn btn-primary btn-sm"
                disabled={videoSaving}
                onClick={() => void handleSubmitVideoModal()}
                style={{ fontWeight: 600 }}
              >
                {videoSaving
                  ? 'Đang xử lý...'
                  : videoModalMode === 'edit'
                    ? 'Lưu Thay Đổi'
                    : videoModalMode === 'local'
                      ? 'Gắn Vào Lộ Trình'
                      : 'Tải Lên & Xuất Bản'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: CONFIRM DELETE ROADMAP VIDEO ── */}
      {deleteVideoTarget && (
        <div
          data-testid="roadmap-video-delete-modal"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--bg-overlay, rgba(0, 0, 0, 0.72))',
            zIndex: 1350,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
          onClick={() => !deletingVideo && setDeleteVideoTarget(null)}
        >
          <div
            className="glass-panel"
            style={{
              width: '460px',
              maxWidth: '94vw',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-surface-elevated)',
              padding: '20px',
              boxShadow: 'var(--shadow-lg)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
              <AlertTriangle size={20} color="#ef4444" />
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: 'var(--text-main)' }}>
                Gỡ Video Khỏi Lộ Trình?
              </h3>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: '0 0 12px 0', lineHeight: 1.5 }}>
              Video <strong>{deleteVideoTarget.title}</strong> sẽ không còn hiển thị trên trang Lộ trình của học sinh.
            </p>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-main)', cursor: 'pointer', marginBottom: '16px', padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
              <input
                type="checkbox"
                checked={deletePhysicalFile}
                disabled={deletingVideo}
                onChange={(e) => setDeletePhysicalFile(e.target.checked)}
              />
              <span>Xóa luôn tệp <code>{deleteVideoTarget.fileName}</code> khỏi ổ cứng máy chủ</span>
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={deletingVideo}
                onClick={() => setDeleteVideoTarget(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                data-testid="btn-confirm-delete-roadmap-video"
                className="btn btn-sm"
                disabled={deletingVideo}
                onClick={() => void handleConfirmDeleteVideo()}
                style={{ background: '#ef4444', color: '#fff', border: 'none', fontWeight: 600 }}
              >
                {deletingVideo ? 'Đang xóa...' : 'Xác Nhận Xóa'}
              </button>
            </div>
          </div>
        </div>
      )}

      <RoadmapOverviewVideoModal
        isOpen={Boolean(previewVideo)}
        serverUrl={serverUrl}
        streamUrl={previewVideo?.streamUrl}
        title={previewVideo?.title}
        subtitle={previewVideo?.description || ''}
        badgeText={previewVideo ? getVideoScopeBadge(previewVideo).label : undefined}
        onClose={() => setPreviewVideo(null)}
      />
    </div>
  );
};
