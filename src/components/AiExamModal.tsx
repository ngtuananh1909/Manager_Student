import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, 
  X, 
  Upload, 
  FileText, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  Download, 
  Plus, 
  Cpu, 
  Key, 
  Check, 
  Layers, 
  Eye, 
  Play, 
  ArrowRight,
  FolderArchive,
  ChevronDown,
  ChevronUp,
  FileCode,
  Sliders,
  HelpCircle
} from 'lucide-react';
import { apiFetch } from '../lib/api';

export interface AiProblemItem {
  order: number;
  code: string;
  title: string;
  timeLimit: number;
  memoryLimit: number;
  points: number;
  description: string;
  rawDescription?: string;
  inputFormat?: string;
  outputFormat?: string;
  constraints?: string;
  samples?: Array<{ input: string; output: string; explanation?: string }>;
  testCases?: Array<{
    id: string;
    testIndex?: number;
    input: string;
    output: string;
    score?: number;
    isHidden?: boolean;
  }>;
  solutionCpp?: string;
  generatorPy?: string;
}

interface AiExamModalProps {
  isOpen: boolean;
  onClose: () => void;
  serverUrl: string;
  onApplyToContest: (data: { contestTitle: string; problems: AiProblemItem[] }) => void;
}

// Safe helper to resolve AI endpoint: Ollama and local testcase generation always run on the host machine
const getAiEndpointUrl = (serverUrl: string, endpoint: string) => {
  let base = serverUrl ? serverUrl.trim().replace(/\/+$/, '') : '';
  if (!base || base.includes('chaucaojudge.xyz')) {
    if (typeof window !== 'undefined' && window.location?.origin && window.location.origin.startsWith('http') && window.location.port !== '5173') {
      base = window.location.origin;
    } else {
      base = 'http://localhost:4000';
    }
  }
  return `${base}${endpoint}`;
};

// Robust fetcher that parses JSON safely and catches HTML error pages (e.g. <!DOCTYPE html>)
const postAiJson = async (url: string, bodyObj: any, signal?: AbortSignal): Promise<{ ok: boolean; status: number; data: any }> => {
  const res = await apiFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyObj),
    signal
  });

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await res.json();
    return { ok: res.ok, status: res.status, data };
  } else {
    const text = await res.text();
    throw new Error(`Máy chủ trả về định dạng không phải JSON (${res.status}): ${text.slice(0, 160)}...`);
  }
};

// Helper to calculate subtask testcase allocation
interface SubtaskSplitItem {
  num: number | string;
  name: string;
  pct: number;
  testRange: string;
  count: number;
  desc: string;
}

function computeSubtaskSplits(constraintsText: string, totalTests: number): { hasSubtasks: boolean; plan: SubtaskSplitItem[] } {
  const text = constraintsText || '';
  const subtaskRegex = /(?:Subtask\s*(\d+)|\bSub\s*(\d+))(?:\s*[:\-\(\.]\s*(?:chiếm\s*)?(\d+(?:\.\d+)?)\s*(?:%|điểm|đ)?)?[:\)\s\-]+([^\n]+)/gi;
  const matches = [...text.matchAll(subtaskRegex)];

  if (matches.length >= 2) {
    let rawTotal = 0;
    const items = matches.map((m, idx) => {
      const num = m[1] || m[2] || (idx + 1);
      const pct = m[3] ? parseFloat(m[3]) : 0;
      const desc = (m[4] || '').trim();
      rawTotal += pct;
      return { num, pct, desc };
    });

    if (rawTotal < 80 || rawTotal > 120) {
      const even = Math.floor(100 / items.length);
      items.forEach((item, i) => {
        item.pct = (i === items.length - 1) ? (100 - even * (items.length - 1)) : even;
      });
    }

    let remaining = totalTests;
    let curIdx = 1;
    const plan: SubtaskSplitItem[] = [];
    items.forEach((it, idx) => {
      const count = (idx === items.length - 1)
        ? Math.max(1, remaining)
        : Math.max(1, Math.round((it.pct / 100) * totalTests));
      remaining -= count;
      const start = curIdx;
      const end = curIdx + count - 1;
      curIdx = end + 1;
      plan.push({
        num: it.num,
        name: `Subtask ${it.num}`,
        pct: it.pct,
        testRange: `${start}..${end}`,
        count,
        desc: it.desc
      });
    });
    return { hasSubtasks: true, plan };
  }

  const t1 = Math.max(1, Math.round(totalTests * 0.2));
  const t2 = Math.max(1, Math.round(totalTests * 0.3));
  const t3 = Math.max(1, totalTests - t1 - t2);
  return {
    hasSubtasks: false,
    plan: [
      { num: 1, name: 'Tầng 1 (Test nhỏ/mẫu)', pct: 20, testRange: `1..${t1}`, count: t1, desc: 'Test ví dụ mẫu và số liệu nhỏ ngẫu nhiên' },
      { num: 2, name: 'Tầng 2 (Bẫy biên & đặc biệt)', pct: 30, testRange: `${t1 + 1}..${t1 + t2}`, count: t2, desc: 'Bẫy biên (0, âm, 1 phần tử, cực đại long long)' },
      { num: 3, name: 'Tầng 3 (Kịch trần tối đa)', pct: 50, testRange: `${t1 + t2 + 1}..${totalTests}`, count: t3, desc: 'Test lớn ngẫu nhiên chạm kịch trần giới hạn đề' }
    ]
  };
}

export const AiExamModal: React.FC<AiExamModalProps> = ({
  isOpen,
  onClose,
  serverUrl,
  onApplyToContest
}) => {
  // Step state: 'setup' | 'review'
  const [step, setStep] = useState<'setup' | 'review'>('setup');

  // Ollama connection states (saved in localStorage)
  const [ollamaHost, setOllamaHost] = useState<string>(() => localStorage.getItem('ccj_ollama_host') || 'http://127.0.0.1:11434');
  const [ollamaToken, setOllamaToken] = useState<string>(() => localStorage.getItem('ccj_ollama_token') || '');
  const [ollamaModel, setOllamaModel] = useState<string>(() => localStorage.getItem('ccj_ollama_model') || 'qwen3.5:4b');
  
  const [showConfig, setShowConfig] = useState(false);
  const [connStatus, setConnStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingConn, setTestingConn] = useState(false);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [isFreeingMemory, setIsFreeingMemory] = useState(false);
  const activeAbortControllerRef = useRef<AbortController | null>(null);

  // File & text input states
  const [contestTitle, setContestTitle] = useState('');
  const [uploadedFile, setUploadedFile] = useState<{ name: string; base64: string } | null>(null);
  const [rawText, setRawText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Parsing states
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [problems, setProblems] = useState<AiProblemItem[]>([]);
  const [parseSeconds, setParseSeconds] = useState(0);

  useEffect(() => {
    let interval: any = null;
    if (isParsing) {
      setParseSeconds(0);
      interval = setInterval(() => {
        setParseSeconds(prev => prev + 1);
      }, 1000);
    } else {
      setParseSeconds(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isParsing]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const remainSec = sec % 60;
    return String(m).padStart(2, "0") + ":" + String(remainSec).padStart(2, "0");
  };

  // Testcase generation states
  const [testCountMap, setTestCountMap] = useState<Record<string, number>>({});
  const [globalTestCount, setGlobalTestCount] = useState<number>(10);
  const [generatingCode, setGeneratingCode] = useState<string | null>(null);
  const [generatingAll, setGeneratingAll] = useState(false);
  const [genSeconds, setGenSeconds] = useState(0);
  const [probErrorMap, setProbErrorMap] = useState<Record<string, string>>({});
  const [previewTcCode, setPreviewTcCode] = useState<string | null>(null);

  useEffect(() => {
    let interval: any = null;
    if (generatingCode || generatingAll) {
      setGenSeconds(0);
      interval = setInterval(() => {
        setGenSeconds(prev => prev + 1);
      }, 1000);
    } else {
      setGenSeconds(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [generatingCode, generatingAll]);

  // Zip export state
  const [exportingZip, setExportingZip] = useState(false);
  const [zipFormat, setZipFormat] = useState<'schooljudge' | 'themis'>('schooljudge');

  useEffect(() => {
    localStorage.setItem('ccj_ollama_host', ollamaHost);
  }, [ollamaHost]);

  useEffect(() => {
    localStorage.setItem('ccj_ollama_token', ollamaToken);
  }, [ollamaToken]);

  useEffect(() => {
    localStorage.setItem('ccj_ollama_model', ollamaModel);
  }, [ollamaModel]);

  // Test connection to Ollama
  const handleTestConnection = async (targetModel?: string) => {
    setTestingConn(true);
    setConnStatus(null);
    try {
      const url = getAiEndpointUrl(serverUrl, '/api/ai/test-connection');
      const { data } = await postAiJson(url, {
        host: ollamaHost,
        token: ollamaToken,
        model: (typeof targetModel === 'string' && targetModel.trim()) ? targetModel.trim() : ollamaModel
      });
      if (data.ok) {
        if (Array.isArray(data.availableModels)) {
          setAvailableModels(data.availableModels);
          if (!targetModel && !data.hasTargetModel && data.availableModels.length > 0) {
            const preferred = data.availableModels.find((m: string) => m.toLowerCase().includes('qwen')) || data.availableModels[0];
            if (preferred) {
              setOllamaModel(preferred);
            }
          }
        }
        setConnStatus({ ok: true, message: data.message || 'Kết nối Ollama thành công!' });
      } else {
        setConnStatus({ ok: false, message: data.error || 'Không kết nối được Ollama' });
      }
    } catch (e: any) {
      setConnStatus({ ok: false, message: e.message });
    } finally {
      setTestingConn(false);
    }
  };

  // Unload LLM model from RAM / VRAM
  const handleUnloadModel = async () => {
    setIsFreeingMemory(true);
    try {
      const url = getAiEndpointUrl(serverUrl, '/api/ai/unload-model');
      await postAiJson(url, {
        host: ollamaHost,
        token: ollamaToken,
        model: ollamaModel
      });
      setConnStatus(prev => prev ? { ...prev, message: 'Đã giải phóng bộ nhớ RAM của AI!' } : null);
    } catch (e: any) {
      console.warn('Lỗi giải phóng RAM:', e);
    } finally {
      setIsFreeingMemory(false);
    }
  };

  // Cancel any active AI processing and immediately free CPU/RAM
  const handleCancelOngoing = async () => {
    if (activeAbortControllerRef.current) {
      activeAbortControllerRef.current.abort();
      activeAbortControllerRef.current = null;
    }
    setIsParsing(false);
    setGeneratingCode(null);
    setGeneratingAll(false);
    await handleUnloadModel();
  };

  // Close modal with safety cleanup
    const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (isParsing || generatingAll || generatingCode !== null) return;
    handleCloseModal();
  };

  const handleCloseModal = () => {
    if (activeAbortControllerRef.current) {
      activeAbortControllerRef.current.abort();
      activeAbortControllerRef.current = null;
    }
    handleUnloadModel().catch(() => {});
    onClose();
  };

  useEffect(() => {
    if (isOpen) {
      handleTestConnection();
    }
    return () => {
      if (activeAbortControllerRef.current) {
        activeAbortControllerRef.current.abort();
        activeAbortControllerRef.current = null;
      }
      handleUnloadModel().catch(() => {});
    };
  }, [isOpen]);

  if (!isOpen) return null;

  // Handle file upload selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!contestTitle.trim()) {
      const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_\\-]/g, ' ');
      setContestTitle(baseName);
    }

    const reader = new FileReader();
    reader.onload = () => {
      setUploadedFile({
        name: file.name,
        base64: reader.result as string
      });
    };
    reader.readAsDataURL(file);
  };

  // Trigger parsing with DeepSeek R1
  const handleStartParsing = async () => {
    if (!uploadedFile && !rawText.trim()) {
      alert('Vui lòng tải lên file đề thi (.docx / .pdf / .txt) hoặc dán nội dung văn bản đề!');
      return;
    }

    const abortController = new AbortController();
    activeAbortControllerRef.current = abortController;
    setIsParsing(true);
    setParseError(null);
    try {
      const url = getAiEndpointUrl(serverUrl, '/api/ai/parse-exam');
      const { ok, data } = await postAiJson(url, {
        fileBase64: uploadedFile?.base64,
        fileName: uploadedFile?.name,
        rawText: rawText.trim(),
        host: ollamaHost,
        token: ollamaToken,
        model: ollamaModel
      }, abortController.signal);

      if (!ok || !data.success) {
        throw new Error(data.error || 'Lỗi bóc tách đề thi.');
      }

      const parsed: AiProblemItem[] = data.problems || [];
      if (parsed.length === 0) {
        throw new Error('Không tìm thấy bài tập nào trong đề thi.');
      }

      setProblems(parsed);
      // Init test counts to 10 by default
      const initialCounts: Record<string, number> = {};
      parsed.forEach(p => {
        initialCounts[p.code] = 10;
      });
      setTestCountMap(initialCounts);
      setStep('review');
    } catch (e: any) {
      if (!abortController.signal.aborted) {
        setParseError(e.message);
      }
    } finally {
      setIsParsing(false);
      if (activeAbortControllerRef.current === abortController) {
        activeAbortControllerRef.current = null;
      }
    }
  };

  // Generate testcases for a single problem
  const handleGenerateTestcasesForProb = async (prob: AiProblemItem, signal?: AbortSignal): Promise<boolean> => {
    const count = testCountMap[prob.code] || 10;
    setGeneratingCode(prob.code);
    setProbErrorMap(prev => ({ ...prev, [prob.code]: '' }));
    let localAbort = false;
    if (!signal) {
      const abortController = new AbortController();
      activeAbortControllerRef.current = abortController;
      signal = abortController.signal;
      localAbort = true;
    }

    try {
      const url = getAiEndpointUrl(serverUrl, '/api/ai/generate-testcases');
      const { ok, data } = await postAiJson(url, {
        problem: prob,
        testCount: count,
        host: ollamaHost,
        token: ollamaToken,
        model: ollamaModel
      }, signal);

      if (!ok || !data.success) {
        throw new Error(data.error || 'Lỗi sinh testcase.');
      }

      // Update problem with generated testcases
      setProblems(prev => prev.map(p => {
        if (p.code === prob.code) {
          return {
            ...p,
            testCases: data.testCases,
            solutionCpp: data.solutionCpp,
            generatorPy: data.generatorPy
          };
        }
        return p;
      }));
      return true;
    } catch (e: any) {
      if (!signal?.aborted) {
        setProbErrorMap(prev => ({ ...prev, [prob.code]: e.message }));
      }
      return false;
    } finally {
      setGeneratingCode(null);
      if (localAbort && activeAbortControllerRef.current?.signal === signal) {
        activeAbortControllerRef.current = null;
      }
    }
  };

  // Generate testcases for ALL problems sequentially
  const handleGenerateAllTestcases = async () => {
    const abortController = new AbortController();
    activeAbortControllerRef.current = abortController;
    setGeneratingAll(true);
    try {
      for (const prob of problems) {
        if (abortController.signal.aborted) break;
        const success = await handleGenerateTestcasesForProb(prob, abortController.signal);
        if (!success) {
          // Stop on first failure to prevent cascading alerts
          break;
        }
      }
    } catch (e: any) {
      if (!abortController.signal.aborted) {
        alert('Lỗi sinh testcase: ' + e.message);
      }
    } finally {
      setGeneratingAll(false);
      if (activeAbortControllerRef.current === abortController) {
        activeAbortControllerRef.current = null;
      }
    }
  };

  // Export contest package into ZIP file
  const handleExportZip = async () => {
    const title = contestTitle.trim() || 'Ky_Thi';
    setExportingZip(true);
    try {
      const url = getAiEndpointUrl(serverUrl, '/api/ai/export-zip');
      const res = await apiFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contestTitle: title,
          originalFileName: uploadedFile?.name || `${title}.docx`,
          originalFileBase64: uploadedFile?.base64,
          problems,
          formatStyle: zipFormat
        })
      });

      if (!res.ok) {
        const contentType = res.headers.get('content-type') || '';
        let errMsg = 'Lỗi tạo file ZIP.';
        if (contentType.includes('application/json')) {
          const errJson = await res.json().catch(() => ({}));
          errMsg = errJson.error || errMsg;
        } else {
          errMsg = `Lỗi (${res.status}): ${await res.text()}`;
        }
        throw new Error(errMsg);
      }

      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${title.replace(/[<>:"/\\|?*]/g, '_')}_${zipFormat.toUpperCase()}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (e: any) {
      alert('Lỗi xuất file ZIP: ' + e.message);
    } finally {
      setExportingZip(false);
    }
  };

  // Apply directly to contest creation
  const handleApply = () => {
    onApplyToContest({
      contestTitle: contestTitle.trim() || 'Kỳ Thi AI',
      problems
    });
    handleCloseModal();
  };

  return (
    <div className="modal-overlay" onClick={handleOverlayClick} style={{ zIndex: 9999, animation: 'none' }}>
      <div 
        className="glass-panel"
        style={{
          width: '95%',
          maxWidth: '1000px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          padding: '22px 24px',
          borderRadius: '16px',
          background: 'var(--bg-card, #131a29)',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.85)',
          border: '1px solid rgba(6, 182, 212, 0.25)'
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header & Steps Indicator */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ background: 'linear-gradient(135deg, #06b6d4, #2563eb)', padding: '10px', borderRadius: '10px', color: '#fff', display: 'flex', boxShadow: '0 4px 12px rgba(6,182,212,0.3)' }}>
              <Sparkles size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, color: 'var(--text-main, #fff)' }}>
                  Nhập Đề Bằng AI & Sinh Testcase
                </h3>
                <span className="badge" style={{ background: 'rgba(6,182,212,0.18)', color: '#38bdf8', fontSize: '0.72rem', padding: '2px 8px', borderRadius: '6px', fontWeight: 700, border: '1px solid rgba(6,182,212,0.3)' }}>
                  {ollamaModel}
                </span>
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary, #94a3b8)', margin: '3px 0 0 0' }}>
                Khớp chuẩn tên bài trong đề • AI viết generator Python sinh test • Biên dịch C++17 đối chuẩn
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            {/* Step Pills */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(0,0,0,0.3)', padding: '4px 10px', borderRadius: '20px', border: '1px solid var(--border-subtle)' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: step === 'setup' ? 700 : 500, color: step === 'setup' ? '#38bdf8' : 'var(--text-muted)' }}>
                1. Tải Đề
              </span>
              <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>→</span>
              <span style={{ fontSize: '0.74rem', fontWeight: step === 'review' ? 700 : 500, color: step === 'review' ? '#38bdf8' : 'var(--text-muted)' }}>
                2. Kiểm Tra & Sinh Test
              </span>
            </div>

            <button className="btn btn-outline btn-sm" onClick={handleCloseModal} style={{ padding: '6px', borderRadius: '8px' }}>
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div style={{ flex: 1, overflowY: 'auto', paddingRight: '6px' }}>
          {step === 'setup' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Ollama Config Bar (Collapsible) */}
              <div style={{ background: 'var(--bg-surface, #1e293b)', borderRadius: '10px', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
                <div 
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px', cursor: 'pointer', userSelect: 'none' }}
                  onClick={() => setShowConfig(!showConfig)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 600 }}>
                    <Cpu size={15} color="#06b6d4" />
                    <span>Cấu hình Ollama AI (Offline)</span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                      ({ollamaModel} • {ollamaHost})
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {connStatus && (
                      <span style={{ fontSize: '0.75rem', color: connStatus.ok ? '#10b981' : '#f87171', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {connStatus.ok ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                        {connStatus.ok ? 'Ollama OK' : 'Lỗi kết nối'}
                      </span>
                    )}
                    {showConfig ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </div>
                </div>

                {showConfig && (
                  <div style={{ padding: '14px 16px', borderTop: '1px solid var(--border-subtle)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', background: 'rgba(0,0,0,0.15)' }}>
                    <div>
                      <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                        Ollama Base URL:
                      </label>
                      <input 
                        type="text" 
                        className="input-field" 
                        value={ollamaHost} 
                        onChange={e => setOllamaHost(e.target.value)}
                        placeholder="http://127.0.0.1:11434"
                        style={{ fontSize: '0.8rem', height: '32px' }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                        Tên Model:
                      </label>
                      <input 
                        type="text" 
                        className="input-field" 
                        value={ollamaModel} 
                        onChange={e => setOllamaModel(e.target.value)}
                        placeholder="deepseek-r1:8b"
                        list="available-ollama-models"
                        style={{ fontSize: '0.8rem', height: '32px', width: '100%' }}
                      />
                      <datalist id="available-ollama-models">
                        {availableModels.map(m => <option key={m} value={m} />)}
                      </datalist>
                      {availableModels.length > 0 && (
                        <div style={{ marginTop: '5px', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                          <span style={{ color: 'var(--text-muted)' }}>Có sẵn:</span>
                          {availableModels.map(m => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => {
                                setOllamaModel(m);
                                handleTestConnection(m);
                              }}
                              style={{
                                background: ollamaModel === m ? 'rgba(6,182,212,0.25)' : 'rgba(255,255,255,0.06)',
                                color: ollamaModel === m ? '#38bdf8' : 'var(--text-secondary)',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: '4px',
                                padding: '1px 6px',
                                cursor: 'pointer',
                                fontSize: '0.7rem',
                                fontWeight: 600
                              }}
                              title="Bấm để chọn model này"
                            >
                              {m}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                        Token Auth (Nếu có proxy):
                      </label>
                      <input 
                        type="password" 
                        className="input-field" 
                        value={ollamaToken} 
                        onChange={e => setOllamaToken(e.target.value)}
                        placeholder="Bearer token (tùy chọn)"
                        style={{ fontSize: '0.8rem', height: '32px' }}
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px' }}>
                      <button 
                        type="button" 
                        className="btn btn-secondary btn-sm" 
                        onClick={() => handleTestConnection()}
                        disabled={testingConn}
                        style={{ height: '32px', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                      >
                        {testingConn ? <RefreshCw size={13} className="spin" /> : <Check size={13} />}
                        Kiểm Tra Kết Nối
                      </button>
                      <button 
                        type="button" 
                        className="btn btn-outline btn-sm" 
                        onClick={handleUnloadModel}
                        disabled={isFreeingMemory}
                        title="Giải phóng ngay lập tức model AI khỏi RAM/VRAM"
                        style={{ height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: '#f59e0b', borderColor: 'rgba(245, 158, 11, 0.4)' }}
                      >
                        <Cpu size={13} />
                        {isFreeingMemory ? 'Đang giải phóng...' : 'Giải Phóng RAM'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Contest Title */}
              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: 700, display: 'block', marginBottom: '6px', color: 'var(--text-main)' }}>
                  Tên Thư Mục Kỳ Thi / Đợt Khảo Sát:
                </label>
                <input 
                  type="text"
                  className="input-field"
                  placeholder="Ví dụ: HSG_K9_19_09_2026 hoặc Kỳ Thi Khảo Sát Đợt 1"
                  value={contestTitle}
                  onChange={e => setContestTitle(e.target.value)}
                  style={{ width: '100%', fontSize: '0.92rem', height: '40px', fontWeight: 600 }}
                />
              </div>

              {/* Upload Drop Area */}
              <div 
                style={{
                  border: '2px dashed rgba(6,182,212,0.4)',
                  borderRadius: '12px',
                  padding: '30px 20px',
                  textAlign: 'center',
                  background: 'rgba(6,182,212,0.03)',
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <input 
                  ref={fileInputRef} 
                  type="file" 
                  accept=".docx,.doc,.pdf,.txt" 
                  style={{ display: 'none' }} 
                  onChange={handleFileChange}
                />
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                  <div style={{ background: 'rgba(6,182,212,0.12)', padding: '14px', borderRadius: '50%', color: '#38bdf8' }}>
                    <Upload size={30} />
                  </div>
                  {uploadedFile ? (
                    <div>
                      <span style={{ fontWeight: 700, color: '#38bdf8', fontSize: '1rem' }}>{uploadedFile.name}</span>
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '4px 0 0 0' }}>
                        Đã sẵn sàng! Bấm để chọn file đề thi khác nếu muốn.
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p style={{ fontWeight: 700, margin: '0 0 4px 0', fontSize: '0.95rem', color: 'var(--text-main)' }}>
                        Kéo thả file đề thi vào đây, hoặc bấm để duyệt file
                      </p>
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
                        Hỗ trợ file Word (<strong>.docx</strong>), <strong>.pdf</strong>, hoặc tệp văn bản <strong>.txt</strong>
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Or paste raw text */}
              <div>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  Hoặc dán trực tiếp nội dung văn bản đề thi:
                </label>
                <textarea 
                  className="input-field"
                  rows={4}
                  placeholder="Dán toàn bộ nội dung đề thi (Bài 1: TỔNG NGUYÊN TỐ..., Bài 2: ...) nếu không dùng file tải lên..."
                  value={rawText}
                  onChange={e => setRawText(e.target.value)}
                  style={{ width: '100%', fontSize: '0.82rem', fontFamily: 'var(--font-mono)' }}
                />
              </div>

              {isParsing && (
                <div style={{
                  background: 'rgba(6, 182, 212, 0.08)',
                  border: '1px solid rgba(6, 182, 212, 0.3)',
                  borderRadius: '10px',
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 700, color: 'var(--text-main)', fontSize: '0.92rem' }}>
                      <RefreshCw size={17} className="spin" style={{ color: '#06b6d4' }} />
                      <span>AI đang bóc tách đề thi ({ollamaModel})</span>
                    </div>
                    <div style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.9rem',
                      fontWeight: 800,
                      color: '#06b6d4',
                      background: 'rgba(6, 182, 212, 0.15)',
                      padding: '3px 10px',
                      borderRadius: '6px',
                      border: '1px solid rgba(6, 182, 212, 0.3)'
                    }}>
                      ⏱ {formatTimer(parseSeconds)}
                    </div>
                  </div>
                  
                  <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div 
                      style={{ 
                        height: '100%', 
                        background: 'linear-gradient(90deg, #06b6d4, #3b82f6)',
                        width: `${Math.min(95, Math.max(8, parseSeconds * 1.2))}%`,
                        transition: 'width 1s ease',
                        borderRadius: '3px'
                      }} 
                    />
                  </div>

                  <div style={{ fontSize: '0.84rem', color: 'var(--text-main)', lineHeight: 1.5 }}>
                    {parseSeconds < 15 && '⏳ Đang nạp mô hình vào bộ nhớ RAM và đọc văn bản đề...'}
                    {parseSeconds >= 15 && parseSeconds < 60 && '🧠 Đang nhận diện tên chính xác các bài tập, thời gian chạy và công thức toán KaTeX...'}
                    {parseSeconds >= 60 && parseSeconds < 120 && '📝 Đang trích xuất đặc tả Input, Output, ràng buộc Subtasks và ví dụ mẫu...'}
                    {parseSeconds >= 120 && '⚡ Đang tổng hợp các trường dữ liệu và hoàn tất cấu trúc JSON...'}
                  </div>

                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', borderTop: '1px dashed rgba(6, 182, 212, 0.2)', paddingTop: '8px', lineHeight: 1.5 }}>
                    💡 <strong>Vì sao cần một chút thời gian?</strong> Mô hình đang chạy hoàn toàn Offline trên máy của bạn bằng CPU (bảo mật tuyệt đối, không gửi đề ra mạng). Quá trình phân tích chuyên sâu thường mất từ <strong>1.5 đến 3 phút</strong>. Xin vui lòng giữ nguyên màn hình, bảng bài tập sẽ xuất hiện ngay khi xong!
                  </div>
                </div>
              )}

              {parseError && (
                <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#f87171', padding: '12px 16px', borderRadius: '8px', fontSize: '0.82rem', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                  <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, marginBottom: '4px' }}>{parseError}</div>
                    {parseError.includes('not found') && (
                      <div style={{ fontSize: '0.78rem', color: '#cbd5e1', marginTop: '6px', lineHeight: 1.6 }}>
                        💡 <strong>Nguyên nhân:</strong> Model <code>{ollamaModel}</code> chưa được tải về Ollama trên máy của bạn.<br />
                        <strong>Cách 1:</strong> Mở PowerShell và chạy lệnh để tải:<br />
                        <code style={{ background: 'rgba(0,0,0,0.5)', padding: '3px 8px', borderRadius: '4px', color: '#38bdf8', fontFamily: 'var(--font-mono)', display: 'inline-block', margin: '4px 0' }}>
                          & "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" pull {ollamaModel}
                        </code><br />
                        {availableModels.length > 0 && (
                          <div style={{ marginTop: '6px' }}>
                            <strong>Cách 2:</strong> Hoặc bấm vào đây để chọn model đang có sẵn trên máy:
                            {availableModels.map(m => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => {
                                  setOllamaModel(m);
                                  setParseError(null);
                                  handleTestConnection(m);
                                }}
                                style={{
                                  marginLeft: '6px',
                                  background: '#06b6d4',
                                  color: '#000',
                                  border: 'none',
                                  borderRadius: '4px',
                                  padding: '2px 8px',
                                  cursor: 'pointer',
                                  fontWeight: 700,
                                  fontSize: '0.74rem'
                                }}
                              >
                                Dùng model {m}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Step 2: Review Problems & Testcases */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Header Action Bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', background: 'var(--bg-surface, #1e293b)', padding: '14px 18px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>Đã nhận diện: {problems.length} bài tập</span>
                    <span className="badge" style={{ background: 'rgba(16,185,129,0.15)', color: '#34d399', fontSize: '0.72rem' }}>
                      Chuẩn tên đề thi
                    </span>
                  </h4>
                  <p style={{ margin: '3px 0 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    Thư mục kỳ thi: <strong>{contestTitle || 'HSG_K9_19_09_2026'}</strong>
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button 
                    className="btn btn-outline btn-sm"
                    onClick={() => setStep('setup')}
                    style={{ fontSize: '0.78rem' }}
                  >
                    ← Chọn Lại File
                  </button>
                  {generatingAll || generatingCode !== null ? (
                    <button 
                      className="btn btn-outline btn-sm"
                      onClick={handleCancelOngoing}
                      style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.4)' }}
                    >
                      <X size={13} />
                      Dừng Sinh Test
                    </button>
                  ) : (
                    <button 
                      className="btn btn-primary btn-sm"
                      onClick={handleGenerateAllTestcases}
                      style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
                    >
                      <Play size={13} />
                      Tự Động Sinh Test Toàn Bộ Các Bài
                    </button>
                  )}
                </div>
              </div>

              {/* Problems Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {problems.map((prob, idx) => {
                  const hasTests = prob.testCases && prob.testCases.length > 0;
                  const isCurrentGenerating = generatingCode === prob.code;
                  const testCount = testCountMap[prob.code] || 10;
                  const subtaskSplit = computeSubtaskSplits(prob.constraints || prob.description || '', testCount);

                  return (
                    <div 
                      key={prob.code || idx}
                      style={{
                        background: 'var(--bg-surface, #1e293b)',
                        border: '1px solid var(--border-subtle, rgba(255,255,255,0.1))',
                        borderRadius: '10px',
                        padding: '16px 18px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px'
                      }}
                    >
                      {/* Problem Header Fields */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'auto 140px 1fr auto', gap: '10px', alignItems: 'center' }}>
                        <span style={{ fontWeight: 800, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                          #{idx + 1}
                        </span>

                        {/* Code (.INP) */}
                        <div>
                          <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '2px' }}>
                            Mã bài (File .INP):
                          </label>
                          <input 
                            type="text" 
                            className="input-field" 
                            value={prob.code}
                            onChange={e => {
                              const newCode = e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '');
                              setProblems(prev => prev.map((p, pIdx) => pIdx === idx ? { ...p, code: newCode } : p));
                            }}
                            style={{ width: '100%', height: '30px', fontSize: '0.82rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#06b6d4' }}
                            title="Mã bài viết hoa không dấu (tên file .INP)"
                          />
                        </div>

                        {/* Title (Vietnamese exact) */}
                        <div>
                          <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '2px' }}>
                            Tên bài trong đề thi (giữ nguyên tiếng Việt có dấu):
                          </label>
                          <input 
                            type="text" 
                            className="input-field" 
                            value={prob.title}
                            onChange={e => {
                              const newTitle = e.target.value;
                              setProblems(prev => prev.map((p, pIdx) => pIdx === idx ? { ...p, title: newTitle } : p));
                            }}
                            style={{ width: '100%', height: '30px', fontSize: '0.86rem', fontWeight: 700 }}
                            title="Tên bài chính xác trong đề thi"
                          />
                        </div>

                        {/* Specs */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.76rem', color: 'var(--text-secondary)', paddingTop: '16px' }}>
                          <span>Time: <strong>{prob.timeLimit}s</strong></span>
                          <span>RAM: <strong>{prob.memoryLimit}MB</strong></span>
                          <span>Điểm: <strong>{prob.points}đ</strong></span>
                        </div>
                      </div>

                      {/* Description preview */}
                      <div style={{ maxHeight: '85px', overflowY: 'auto', background: 'rgba(0,0,0,0.25)', padding: '8px 12px', borderRadius: '6px', fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                        {prob.rawDescription || prob.description.slice(0, 250) + '...'}
                      </div>

                      {/* Subtasks / Constraints extracted from statement */}
                      {prob.constraints && prob.constraints.trim() && (
                        <div style={{ background: 'rgba(6, 182, 212, 0.05)', border: '1px solid rgba(6, 182, 212, 0.2)', borderRadius: '6px', padding: '8px 12px', fontSize: '0.76rem' }}>
                          <div style={{ fontWeight: 700, color: '#38bdf8', marginBottom: '3px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Layers size={13} />
                            <span>Ràng buộc & Phân nhóm Subtask từ đề bài:</span>
                          </div>
                          <div style={{ color: 'var(--text-main)', whiteSpace: 'pre-line', lineHeight: 1.5, fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }}>
                            {prob.constraints}
                          </div>
                        </div>
                      )}

                      {/* Testcase Generator Control */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Số lượng test:</span>
                          
                          {/* Input field to type custom test count */}
                          <input
                            type="number"
                            min={2}
                            max={100}
                            value={testCount}
                            onChange={e => {
                              const val = Math.max(2, Math.min(100, parseInt(e.target.value, 10) || 10));
                              setTestCountMap(prev => ({ ...prev, [prob.code]: val }));
                            }}
                            className="input-field"
                            style={{ width: '56px', height: '28px', fontSize: '0.8rem', textAlign: 'center', fontWeight: 800, color: '#06b6d4' }}
                            title="Nhập số lượng testcase cần sinh cho bài này"
                          />

                          {/* Quick Chips */}
                          <div style={{ display: 'flex', gap: '4px' }}>
                            {[5, 10, 20, 30].map(cnt => (
                              <button
                                key={cnt}
                                type="button"
                                onClick={() => setTestCountMap(prev => ({ ...prev, [prob.code]: cnt }))}
                                style={{
                                  padding: '2px 7px',
                                  borderRadius: '4px',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  border: '1px solid',
                                  borderColor: testCount === cnt ? '#06b6d4' : 'var(--border-subtle)',
                                  background: testCount === cnt ? 'rgba(6,182,212,0.2)' : 'transparent',
                                  color: testCount === cnt ? '#38bdf8' : 'var(--text-muted)'
                                }}
                              >
                                {cnt} test{cnt === 10 ? ' (Chuẩn)' : cnt === 20 ? ' (Olympic)' : ''}
                              </button>
                            ))}
                          </div>

                          <button 
                            className="btn btn-primary btn-sm"
                            onClick={() => handleGenerateTestcasesForProb(prob)}
                            disabled={isCurrentGenerating || generatingAll}
                            style={{ height: '28px', fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '6px' }}
                          >
                            {isCurrentGenerating ? <RefreshCw size={12} className="spin" /> : <Play size={12} />}
                            {hasTests ? 'Sinh Lại Test' : 'Sinh Test Theo Subtask'}
                          </button>
                        </div>

                        {/* Test Status Badge */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {hasTests ? (
                            <>
                              <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <CheckCircle2 size={12} /> Đã có {prob.testCases?.length} test case (.inp/.out)
                              </span>
                              <button 
                                className="btn btn-outline btn-sm"
                                onClick={() => setPreviewTcCode(previewTcCode === prob.code ? null : prob.code)}
                                style={{ height: '28px', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                              >
                                <Eye size={12} /> {previewTcCode === prob.code ? 'Đóng' : 'Xem Chi Tiết Test'}
                              </button>
                            </>
                          ) : (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              Chưa có test case
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Realtime Progress & Error Banners */}
                      {isCurrentGenerating && (
                        <div style={{
                          marginTop: '8px',
                          background: 'rgba(6, 182, 212, 0.1)',
                          border: '1px solid rgba(6, 182, 212, 0.3)',
                          borderRadius: '6px',
                          padding: '8px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontSize: '0.78rem',
                          color: '#38bdf8'
                        }}>
                          <RefreshCw size={13} className="spin" />
                          <span>AI đang lập trình thuật toán & sinh dữ liệu test theo Subtask... ({genSeconds}s)</span>
                        </div>
                      )}

                      {probErrorMap[prob.code] && !isCurrentGenerating && (
                        <div style={{
                          marginTop: '8px',
                          background: 'rgba(239, 68, 68, 0.1)',
                          border: '1px solid rgba(239, 68, 68, 0.3)',
                          borderRadius: '6px',
                          padding: '8px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: '0.78rem',
                          color: '#f87171'
                        }}>
                          <span>⚠️ {probErrorMap[prob.code]}</span>
                          <button 
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleGenerateTestcasesForProb(prob)}
                            style={{ height: '24px', fontSize: '0.72rem', borderColor: '#f87171', color: '#f87171', marginLeft: '8px' }}
                          >
                            Thử Lại
                          </button>
                        </div>
                      )}

                      {/* Dynamic Subtask Allocation Banner */}
                      <div style={{
                        background: 'rgba(0, 0, 0, 0.25)',
                        borderRadius: '6px',
                        padding: '6px 12px',
                        fontSize: '0.73rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        flexWrap: 'wrap',
                        border: '1px dashed rgba(6, 182, 212, 0.25)'
                      }}>
                        <span style={{ color: '#38bdf8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Sliders size={12} />
                          {subtaskSplit.hasSubtasks ? 'Tự động chia tỉ lệ theo Subtask trong đề:' : 'Tự động chia theo giới hạn:'}
                        </span>
                        {subtaskSplit.plan.map((item, spIdx) => (
                          <span
                            key={spIdx}
                            style={{
                              background: 'rgba(255, 255, 255, 0.05)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '4px',
                              padding: '2px 7px',
                              color: 'var(--text-main)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                            title={item.desc}
                          >
                            <span style={{ color: '#06b6d4', fontWeight: 700 }}>{item.name}</span>
                            <span style={{ color: 'var(--text-muted)' }}>({item.pct}%):</span>
                            <strong style={{ color: '#10b981' }}>{item.count} test</strong>
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>[{item.testRange}]</span>
                          </span>
                        ))}
                      </div>

                      {/* Testcases Preview Drawer */}
                      {previewTcCode === prob.code && hasTests && (
                        <div style={{ background: 'rgba(0,0,0,0.35)', borderRadius: '6px', padding: '12px', marginTop: '6px', maxHeight: '200px', overflowY: 'auto' }}>
                          <div style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: '6px', color: '#06b6d4' }}>
                            Danh Sách Test Cases Bài [{prob.code} - {prob.title}]:
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px' }}>
                            {prob.testCases?.map((tc, tcIdx) => (
                              <div 
                                key={tc.id || tcIdx}
                                style={{ background: 'var(--bg-surface)', padding: '6px 10px', borderRadius: '4px', border: '1px solid var(--border-subtle)', fontSize: '0.72rem' }}
                              >
                                <div style={{ fontWeight: 600, color: 'var(--text-main)', marginBottom: '3px' }}>
                                  Test {String(tcIdx + 1).padStart(2, '0')} ({tc.score}đ)
                                </div>
                                <div style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  In: {tc.input.replace(/\n/g, ' ')}
                                </div>
                                <div style={{ color: '#10b981', fontFamily: 'var(--font-mono)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  Out: {tc.output.replace(/\n/g, ' ')}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '14px', marginTop: '14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          {step === 'setup' ? (
            <>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                DeepSeek R1 sẽ nhận diện đúng 100% tên bài trong đề và trích xuất công thức KaTeX ($N \le 10^5$).
              </div>
              {isParsing ? (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button 
                    type="button"
                    className="btn btn-outline"
                    onClick={handleCancelOngoing}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.4)' }}
                  >
                    <X size={15} />
                    Hủy Quá Trình
                  </button>
                  <button 
                    className="btn btn-primary"
                    disabled
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 22px', fontWeight: 700 }}
                  >
                    <RefreshCw size={15} className="spin" />
                    Đang Nhận Diện Đề... ({formatTimer(parseSeconds)})
                  </button>
                </div>
              ) : (
                <button 
                  className="btn btn-primary"
                  onClick={handleStartParsing}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 22px', fontWeight: 700 }}
                >
                  <Sparkles size={15} />
                  Nhận Diện & Bóc Tách Đề
                </button>
              )}
            </>
          ) : (
            <>
              {/* Left: Export Zip Controls */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Định dạng ZIP:</span>
                <select
                  className="input-field"
                  value={zipFormat}
                  onChange={e => setZipFormat(e.target.value as any)}
                  style={{ height: '32px', fontSize: '0.78rem', padding: '0 8px' }}
                >
                  <option value="schooljudge">SchoolJudge (01.inp, 01.out)</option>
                  <option value="themis">Themis (Test01/BAI1.INP, OUT)</option>
                </select>

                <button 
                  className="btn btn-secondary"
                  onClick={handleExportZip}
                  disabled={exportingZip}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', height: '32px', fontSize: '0.8rem', fontWeight: 600 }}
                  title="Tải gói file ZIP gồm đề gốc và thư mục Testcase của các bài"
                >
                  {exportingZip ? <RefreshCw size={14} className="spin" /> : <FolderArchive size={14} color="#06b6d4" />}
                  Xuất File ZIP
                </button>
              </div>

              {/* Right: Apply Buttons */}
              <div style={{ display: 'flex', gap: '10px' }}>
                <button 
                  className="btn btn-outline"
                  onClick={handleCloseModal}
                  style={{ height: '36px' }}
                >
                  Đóng
                </button>
                <button 
                  className="btn btn-primary"
                  onClick={handleApply}
                  style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '0 20px', height: '36px', fontWeight: 700 }}
                >
                  <Check size={16} />
                  Áp Dụng Tạo Kỳ Thi ({problems.length} Bài)
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
