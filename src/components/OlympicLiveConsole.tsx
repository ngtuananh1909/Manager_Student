import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X, Square, RotateCw, Copy, Terminal as TerminalIcon, Check } from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import '../styles/olympic-terminal.css';

type Phase = 'compiling' | 'running' | 'exited' | 'failed';

export interface OlympicLiveConsoleProps {
  code: string;
  fileName: string;
  exePath: string;
  ideKind: 'codeblocks' | 'devcpp';
  osTheme: 'win11' | 'macos';
  x: number;
  y: number;
  sessionKey: number;
  zIndex?: number;
  onTitleMouseDown: (e: React.MouseEvent) => void;
  onRestart: () => void;
  onClose: () => void;
}

/** Terminal-style text accumulator: handles \r\n, lone \r (line overwrite) and \b like a real console. */
export function appendTerminalText(prev: string, chunk: string): string {
  let out = prev;
  for (let i = 0; i < chunk.length; i++) {
    const ch = chunk[i];
    if (ch === '\r') {
      if (chunk[i + 1] === '\n') continue;
      out = out.slice(0, out.lastIndexOf('\n') + 1);
    } else if (ch === '\b') {
      if (out.length > 0 && out[out.length - 1] !== '\n') out = out.slice(0, -1);
    } else {
      out += ch;
    }
  }
  return out.length > 400000 ? out.slice(out.length - 300000) : out;
}

export const OlympicLiveConsole: React.FC<OlympicLiveConsoleProps> = ({
  code,
  fileName,
  exePath,
  ideKind,
  osTheme,
  x,
  y,
  sessionKey,
  zIndex = 9700,
  onTitleMouseDown,
  onRestart,
  onClose,
}) => {
  const { socket } = useNetwork();
  const [phase, setPhase] = useState<Phase>('compiling');
  const [text, setText] = useState('');
  const [draft, setDraft] = useState('');
  const [exit, setExit] = useState<{ code: number; sec: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const sessionIdRef = useRef('');
  const phaseRef = useRef<Phase>('compiling');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const startedRef = useRef(0);
  const historyRef = useRef<string[]>([]);
  const historyIdxRef = useRef(-1);

  const setPhaseBoth = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  useEffect(() => {
    setText('');
    setDraft('');
    setExit(null);
    setElapsed(0);
    historyIdxRef.current = -1;
    sessionIdRef.current = '';
    setPhaseBoth('compiling');
    if (!socket) {
      setText('[Console] Chưa kết nối máy chủ biên dịch. Vui lòng kiểm tra mạng LAN rồi chạy lại.\n');
      setPhaseBoth('failed');
      return;
    }
    let cancelled = false;
    const startedAt = Date.now();
    startedRef.current = startedAt;

    const onData = (d: { id: string; chunk: string }) => {
      if (cancelled || d.id !== sessionIdRef.current) return;
      setText((prev) => appendTerminalText(prev, d.chunk));
    };
    const onExit = (d: { id: string; exitCode: number; ms: number }) => {
      if (cancelled || d.id !== sessionIdRef.current) return;
      setExit({ code: d.exitCode, sec: (d.ms / 1000).toFixed(3) });
      setPhaseBoth('exited');
    };
    socket.on('term:data', onData);
    socket.on('term:exit', onExit);

    socket.emit('term:start', { code, fileName }, (res: any) => {
      if (cancelled) return;
      if (!res || !res.ok) {
        const msg = res?.compileError
          ? `${res.error || 'Lỗi biên dịch'}\n\n--- Biên dịch thất bại. Sửa lỗi rồi bấm Chạy lại (F9/F11). ---\n`
          : `[Console] ${res?.error || 'Không khởi động được phiên chạy.'}\n`;
        setText(msg);
        setPhaseBoth('failed');
        return;
      }
      sessionIdRef.current = res.id;
      startedRef.current = Date.now();
      setPhaseBoth('running');
    });

    return () => {
      cancelled = true;
      socket.off('term:data', onData);
      socket.off('term:exit', onExit);
      socket.emit('term:kill');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, sessionKey]);

  useEffect(() => {
    if (phase !== 'running' && phase !== 'compiling') return;
    const t = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedRef.current) / 1000)), 500);
    return () => window.clearInterval(t);
  }, [phase]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [text, draft, phase]);

  useEffect(() => {
    if (phase === 'running') inputRef.current?.focus();
  }, [phase]);

  const send = useCallback(
    (line: string) => {
      if (!socket || phaseRef.current !== 'running') return;
      socket.emit('term:input', { id: sessionIdRef.current, data: `${line}\n` });
      setText((prev) => appendTerminalText(prev, `${line}\n`));
      if (line.trim()) historyRef.current = [...historyRef.current.slice(-49), line];
      historyIdxRef.current = -1;
      setDraft('');
    },
    [socket]
  );

  const stop = useCallback(() => {
    if (!socket || phaseRef.current !== 'running') return;
    socket.emit('term:kill');
    setText((prev) => appendTerminalText(prev, '^C\n'));
  }, [socket]);

  const sendEof = useCallback(() => {
    if (!socket || phaseRef.current !== 'running') return;
    socket.emit('term:eof', { id: sessionIdRef.current });
    setText((prev) => appendTerminalText(prev, '^Z\n'));
  }, [socket]);

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      send(draft);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && window.getSelection()?.toString() === '') {
      e.preventDefault();
      stop();
    } else if (e.ctrlKey && (e.key.toLowerCase() === 'd' || e.key.toLowerCase() === 'z')) {
      e.preventDefault();
      sendEof();
    } else if (e.key === 'ArrowUp' && historyRef.current.length) {
      e.preventDefault();
      const next = Math.min(historyRef.current.length - 1, historyIdxRef.current + 1);
      historyIdxRef.current = next;
      setDraft(historyRef.current[historyRef.current.length - 1 - next]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = historyIdxRef.current - 1;
      historyIdxRef.current = next;
      setDraft(next < 0 ? '' : historyRef.current[historyRef.current.length - 1 - next]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const onWindowKeyDown = (e: React.KeyboardEvent) => {
    if (phaseRef.current === 'running' || phaseRef.current === 'compiling') return;
    if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab'].includes(e.key)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') return; // allow copy
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'r' && (e.ctrlKey || e.metaKey)) return;
    onClose(); // "Press any key to continue."
  };

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  const exitCode = exit?.code ?? 0;
  const footerLine = exit
    ? ideKind === 'devcpp'
      ? `--------------------------------\nProcess exited after ${exit.sec} seconds with return value ${exitCode}\nPress any key to continue . . .`
      : `Process returned ${exitCode} (0x${(exitCode >>> 0).toString(16)})   execution time : ${exit.sec} s\nPress any key to continue.`
    : '';

  const statusLabel =
    phase === 'compiling'
      ? 'Đang biên dịch…'
      : phase === 'running'
        ? `Đang chạy • ${elapsed}s`
        : phase === 'exited'
          ? `Đã kết thúc • mã ${exitCode}`
          : 'Không chạy được';

  return (
    <div
      className={`otm-window is-${osTheme} phase-${phase}`}
      style={{ left: x, top: y, zIndex }}
      role="dialog"
      aria-label={`Console ${fileName}`}
      tabIndex={-1}
      onKeyDown={onWindowKeyDown}
    >
      <div className="otm-titlebar" onMouseDown={onTitleMouseDown}>
        {osTheme === 'macos' ? (
          <>
            <div className="otm-traffic" onMouseDown={(e) => e.stopPropagation()}>
              <button type="button" className="is-close" onClick={onClose} aria-label="Đóng console" />
              <span className="is-min" />
              <span className="is-max" />
            </div>
            <div className="otm-title">{fileName.replace(/\.[^.]+$/, '')} — bash — 80×24</div>
            <div style={{ width: 54 }} />
          </>
        ) : (
          <>
            <div className="otm-title">
              <TerminalIcon size={14} aria-hidden />
              <span>{exePath || 'cb_console_runner.exe'}</span>
            </div>
            <button
              type="button"
              className="otm-close"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={onClose}
              aria-label="Đóng console"
              title="Đóng (Esc)"
            >
              <X size={15} />
            </button>
          </>
        )}
      </div>

      <div
        className="otm-screen"
        ref={scrollRef}
        onClick={() => {
          if (window.getSelection()?.toString()) return;
          inputRef.current?.focus();
        }}
      >
        <pre className="otm-text">
          {text}
          {phase === 'compiling' && <span className="otm-dim">Đang biên dịch chương trình…</span>}
          {phase === 'running' && (
            <input
              ref={inputRef}
              className="otm-input"
              value={draft}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              aria-label="Nhập dữ liệu cho chương trình rồi nhấn Enter"
              style={{ width: `${Math.max(1, draft.length + 1)}ch` }}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onInputKeyDown}
            />
          )}
          {phase === 'exited' && (
            <>
              {text && !text.endsWith('\n') ? '\n' : ''}
              {'\n'}
              {footerLine}
              <span className="otm-cursor" aria-hidden />
            </>
          )}
        </pre>
      </div>

      <div className="otm-statusbar">
        <span className={`otm-pill is-${phase}`}>
          <i aria-hidden /> {statusLabel}
        </span>
        <span className="otm-hint">
          {phase === 'running' ? 'Enter gửi • Ctrl+C dừng • Ctrl+Z kết thúc nhập • ↑ lịch sử' : 'Nhấn phím bất kỳ để đóng'}
        </span>
        <div className="otm-actions">
          {phase === 'running' && (
            <button type="button" className="otm-btn is-danger" onClick={stop} title="Dừng chương trình (Ctrl+C)">
              <Square size={12} /> Dừng
            </button>
          )}
          <button type="button" className="otm-btn" onClick={copyAll} disabled={!text} title="Sao chép nội dung console">
            {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Đã chép' : 'Sao chép'}
          </button>
          <button
            type="button"
            className="otm-btn is-primary"
            onClick={onRestart}
            disabled={phase === 'compiling'}
            title="Biên dịch và chạy lại"
          >
            <RotateCw size={12} /> Chạy lại
          </button>
        </div>
      </div>
    </div>
  );
};

export default OlympicLiveConsole;
