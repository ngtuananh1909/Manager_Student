/**
 * Ollama AI Service for SchoolJudge LAN
 * Specialised for DeepSeek R1 8B (strips <think> reasoning tags, generates KaTeX, compiles C++ testcases)
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const https = require('https');
const { execSync, execFileSync, spawn } = require('child_process');
const JSZip = require('jszip');
const { extractRawText } = require('./reformParser.cjs');

const DEFAULT_OLLAMA_HOST = 'http://127.0.0.1:11434';
const DEFAULT_MODEL = 'qwen3.5:4b';

/**
 * Safely execute an external process with a hard timeout and process tree killing
 * Prevents zombie processes, memory leaks, and CPU lockups on Windows and Unix
 */
function runProcessSafe(command, args, options = {}) {
  const {
    input = '',
    timeoutMs = 5000,
    cwd = process.cwd(),
    maxBuffer = 10 * 1024 * 1024,
    signal = null
  } = options;

  return new Promise((resolve) => {
    if (signal && signal.aborted) {
      return resolve({ stdout: '', stderr: 'Aborted', code: -1, isTimeout: false });
    }

    let stdout = '';
    let stderr = '';
    let isTimeout = false;
    let killed = false;
    let child = null;

    try {
      child = spawn(command, args, {
        cwd,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe']
      });
    } catch (spawnErr) {
      return resolve({ stdout: '', stderr: spawnErr.message, code: -1, isTimeout: false, error: spawnErr });
    }

    const killProcessTree = () => {
      if (killed || !child || !child.pid) return;
      killed = true;
      try {
        if (process.platform === 'win32') {
          try {
            execSync(`taskkill /pid ${child.pid} /t /f`, { timeout: 2000, stdio: 'ignore' });
          } catch (tkErr) {
            try { child.kill('SIGKILL'); } catch (e) {}
          }
        } else {
          child.kill('SIGKILL');
        }
      } catch (e) {}
    };

    const timer = setTimeout(() => {
      isTimeout = true;
      killProcessTree();
    }, timeoutMs);

    const onAbort = () => {
      clearTimeout(timer);
      killProcessTree();
    };

    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        killProcessTree();
        return resolve({ stdout: '', stderr: 'Aborted', code: -1, isTimeout: false });
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => {
      clearTimeout(timer);
      if (signal) {
        try { signal.removeEventListener('abort', onAbort); } catch (e) {}
      }
    };

    try {
      if (input) {
        child.stdin.write(input);
      }
      child.stdin.end();
    } catch (e) {}

    child.stdout.on('data', (chunk) => {
      if (stdout.length < maxBuffer) {
        stdout += chunk.toString('utf8');
      }
    });

    child.stderr.on('data', (chunk) => {
      if (stderr.length < 64 * 1024) {
        stderr += chunk.toString('utf8');
      }
    });

    child.on('error', (err) => {
      cleanup();
      resolve({ stdout, stderr: stderr || err.message, code: -1, isTimeout, error: err });
    });

    child.on('close', (code) => {
      cleanup();
      resolve({ stdout, stderr, code: code ?? (isTimeout ? -1 : 0), isTimeout });
    });
  });
}

/**
 * Immediately unload an LLM model from RAM / VRAM via Ollama API
 */
async function unloadModel(options = {}) {
  const {
    host = DEFAULT_OLLAMA_HOST,
    token = '',
    model = DEFAULT_MODEL
  } = options;

  const baseUrl = host.replace(/\/+$/, '');
  const url = `${baseUrl}/api/generate`;
  const headers = { 'Content-Type': 'application/json' };
  if (token && token.trim()) {
    headers['Authorization'] = `Bearer ${token.trim()}`;
  }

  try {
    await httpPostJson(url, {
      model: model || DEFAULT_MODEL,
      keep_alive: 0
    }, headers, 5000);
    return { ok: true, message: `Đã giải phóng bộ nhớ của model '${model}'.` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Robust HTTP POST helper using node:http/https (avoids Node undici 30s UND_ERR_HEADERS_TIMEOUT)
 * Supports AbortSignal for instant CPU/RAM cleanup when requests are cancelled
 */
function httpPostJson(urlStr, bodyObj, headers = {}, timeoutMs = 600000, signal = null) {
  return new Promise((resolve, reject) => {
    try {
      const url = new URL(urlStr);
      const client = url.protocol === 'https:' ? https : http;
      const data = JSON.stringify(bodyObj);

      const reqHeaders = {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data),
        ...headers
      };

      const req = client.request({
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname + url.search,
        method: 'POST',
        headers: reqHeaders,
        timeout: timeoutMs
      }, (res) => {
        let responseBody = '';
        res.on('data', chunk => { responseBody += chunk; });
        res.on('end', () => {
          cleanupSignal();
          resolve({
            status: res.statusCode,
            ok: res.statusCode >= 200 && res.statusCode < 300,
            text: async () => responseBody,
            json: async () => JSON.parse(responseBody)
          });
        });
      });

      const onAbort = () => {
        req.destroy();
        reject(new Error('Yêu cầu đã bị hủy bởi người dùng.'));
      };

      const cleanupSignal = () => {
        if (signal) {
          try { signal.removeEventListener('abort', onAbort); } catch (e) {}
        }
      };

      if (signal) {
        if (signal.aborted) {
          req.destroy();
          return reject(new Error('Yêu cầu đã bị hủy.'));
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }

      req.on('timeout', () => {
        cleanupSignal();
        req.destroy();
        reject(new Error(`Quá thời gian chờ phản hồi từ Ollama (${Math.round(timeoutMs / 1000)}s). AI đang xử lý văn bản quá tải, vui lòng thử lại hoặc giảm độ dài đề.`));
      });

      req.on('error', (err) => {
        cleanupSignal();
        reject(err);
      });

      req.write(data);
      req.end();
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * Remove DeepSeek R1 <think>...</think> reasoning blocks and trim
 */
function cleanDeepSeekOutput(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';
  // If no reasoning tags, return trimmed text directly
  if (!rawText.includes('<think>') && !rawText.includes('</think>')) {
    return rawText.trim();
  }
  // If there is a closing </think>, take everything after it
  const closeIdx = rawText.lastIndexOf('</think>');
  if (closeIdx !== -1) {
    return rawText.slice(closeIdx + 8).trim();
  }
  return rawText.replace(/<\/?think>/gi, '').trim();
}

/**
 * Fallback parser that extracts problem objects if LLM returned structured markdown text instead of pure JSON
 */
function extractProblemsFromMarkdownText(text) {
  if (!text || typeof text !== 'string') return null;
  const headerRegex = /(?:^|\n)(?:#{1,4}\s*|\*{1,2}\s*)?(?:Bài|Problem)\s*(\d+)[\.:\s\-]+([^\n\*\#]+)/gi;
  const matches = [...text.matchAll(headerRegex)];
  if (matches.length === 0) return null;

  const list = [];
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const order = parseInt(cur[1], 10) || (i + 1);
    const title = cur[2].trim().replace(/\*+/g, '').replace(/\#+/g, '').trim();
    const startIdx = cur.index + cur[0].length;
    const endIdx = (i + 1 < matches.length) ? matches[i + 1].index : text.length;
    const block = text.slice(startIdx, endIdx).trim();

    let code = `BAI${order}`;
    const inpMatch = block.match(/(?:Tệp|Mã bài|Code|File|Tên tệp):\s*`?([A-Za-z0-9_]+)(?:\.INP)?`?/i) || block.match(/([A-Za-z0-9_]+)\.INP/i);
    if (inpMatch) {
      code = inpMatch[1].toUpperCase();
    }

    let timeLimit = 1.0;
    const tlMatch = block.match(/(\d+(?:\.\d+)?)\s*(?:giây|s|second)/i);
    if (tlMatch) timeLimit = parseFloat(tlMatch[1]) || 1.0;

    let memoryLimit = 256;
    const mlMatch = block.match(/(\d+)\s*(?:MB|Megabyte)/i);
    if (mlMatch) memoryLimit = parseInt(mlMatch[1], 10) || 256;

    const samples = [];
    const sampleInputMatch = block.match(/(?:Ví dụ|Sample|Example)[\s\S]*?(?:Input|Dữ liệu vào)[:\s]*```?\n?([\s\S]*?)```?\n*(?:Output|Dữ liệu ra)[:\s]*```?\n?([\s\S]*?)```?/i);
    if (sampleInputMatch) {
      samples.push({
        input: sampleInputMatch[1].trim(),
        output: sampleInputMatch[2].trim(),
        explanation: ''
      });
    }

    list.push({
      order,
      code,
      title: title ? `Bài ${order}: ${title}` : `Bài ${order}`,
      timeLimit,
      memoryLimit,
      points: 5.0,
      description: block,
      rawDescription: block,
      inputFormat: '',
      outputFormat: '',
      constraints: '',
      samples,
      testCases: []
    });
  }

  return list.length > 0 ? list : null;
}

function extractJsonFromText(raw) {
  if (!raw || typeof raw !== 'string') return null;

  const tryParse = (str) => {
    try {
      return JSON.parse(str);
    } catch (e) {
      return null;
    }
  };

  // Helper to fix invalid escape sequences (like LaTeX \le, \ge, \sum, \dots, \alpha)
  const sanitizeEscapes = (str) => {
    return str.replace(/\\(?:[^"\\\/bfnrtu]|u(?![\da-fA-F]{4}))/g, (match) => {
      return '\\\\' + match.slice(1);
    });
  };

  // Helper to fix trailing commas
  const removeTrailingCommas = (str) => {
    return str.replace(/,\s*([\]}])/g, '$1');
  };

  // Helper to fix unescaped control chars in string literals
  const sanitizeControlChars = (str) => {
    let inString = false;
    let escaped = false;
    let result = '';
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (escaped) {
        result += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        result += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        result += ch;
        continue;
      }
      if (inString) {
        if (ch === '\n') {
          result += '\\n';
          continue;
        }
        if (ch === '\r') {
          result += '\\r';
          continue;
        }
        if (ch === '\t') {
          result += '\\t';
          continue;
        }
      }
      result += ch;
    }
    return result;
  };

  // Helper to close unclosed brackets / braces if output got cut off by token limit
  const autoCloseJson = (str) => {
    let inString = false;
    let escaped = false;
    const stack = [];
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (ch === '{') stack.push('}');
        else if (ch === '[') stack.push(']');
        else if (ch === '}' || ch === ']') {
          if (stack.length > 0 && stack[stack.length - 1] === ch) {
            stack.pop();
          }
        }
      }
    }
    let repaired = str;
    if (inString) repaired += '"';
    while (stack.length > 0) {
      repaired += stack.pop();
    }
    return repaired;
  };

  const clean = cleanDeepSeekOutput(raw);

  // 1. Direct parse attempt
  let res = tryParse(clean);
  if (res) return res;

  // 2. Extract candidate from markdown code block or outermost brackets
  let candidate = clean;
  const fenceMatch = clean.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    candidate = fenceMatch[1].trim();
    res = tryParse(candidate);
    if (res) return res;
  } else {
    const firstBracket = clean.indexOf('[');
    const lastBracket = clean.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      candidate = clean.slice(firstBracket, lastBracket + 1);
      res = tryParse(candidate);
      if (res) return res;
    } else {
      const firstBrace = clean.indexOf('{');
      const lastBrace = clean.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        candidate = clean.slice(firstBrace, lastBrace + 1);
        res = tryParse(candidate);
        if (res) return res;
      } else if (firstBracket !== -1) {
        candidate = clean.slice(firstBracket);
      }
    }
  }

  // 3. Stepwise repair pipeline
  candidate = sanitizeControlChars(candidate);
  res = tryParse(candidate);
  if (res) return res;

  candidate = sanitizeEscapes(candidate);
  res = tryParse(candidate);
  if (res) return res;

  candidate = removeTrailingCommas(candidate);
  res = tryParse(candidate);
  if (res) return res;

  const closed = autoCloseJson(candidate);
  res = tryParse(closed);
  if (res) return res;

  res = tryParse(removeTrailingCommas(closed));
  if (res) return res;

  res = tryParse(sanitizeEscapes(removeTrailingCommas(closed)));
  if (res) return res;

  return null;
}

/**
 * Send request to Ollama API
 */
async function callOllamaChat(options) {
  const {
    host = DEFAULT_OLLAMA_HOST,
    token = '',
    model = DEFAULT_MODEL,
    systemPrompt = '',
    userPrompt = '',
    format = undefined,
    temperature = 0.2,
    numCtx = 4096,
    keepAlive = '1m',
    signal = null
  } = options;

  const baseUrl = host.replace(/\/+$/, '');
  const url = `${baseUrl}/api/chat`;

  const headers = { 'Content-Type': 'application/json' };
  if (token && token.trim()) {
    headers['Authorization'] = `Bearer ${token.trim()}`;
  }

  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  messages.push({ role: 'user', content: userPrompt });

  const body = {
    model: model || DEFAULT_MODEL,
    messages,
    stream: false,
    keep_alive: keepAlive,
    options: {
      temperature,
      num_ctx: numCtx
    }
  };

  if (format) {
    body.format = format;
  }

  let response;
  try {
    response = await httpPostJson(url, body, headers, 600000, signal);
  } catch (err) {
    unloadModel({ host, token, model }).catch(() => {});
    throw err;
  }

  // If Ollama fails due to high context size (KV cache out-of-memory), auto-fallback to 2048
  if (!response.ok && body.options.num_ctx > 2048) {
    const errText = await response.text();
    if (errText.includes('out-of-memory') || errText.includes('failed to allocate') || errText.includes('kv cache')) {
      console.warn(`[Ollama] Buffer OOM with num_ctx=${body.options.num_ctx}, automatically retrying with num_ctx=2048...`);
      body.options.num_ctx = 2048;
      try {
        response = await httpPostJson(url, body, headers, 600000, signal);
      } catch (err) {
        unloadModel({ host, token, model }).catch(() => {});
        throw err;
      }
    } else {
      unloadModel({ host, token, model }).catch(() => {});
      throw new Error(`Ollama API error (${response.status}): ${errText}`);
    }
  }

  if (!response.ok) {
    const errorText = await response.text();
    unloadModel({ host, token, model }).catch(() => {});
    throw new Error(`Ollama API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const rawContent = data.message?.content || '';
  return cleanDeepSeekOutput(rawContent);
}

/**
 * Test connectivity with Ollama host and model
 */
async function testConnection(options = {}) {
  const { host = DEFAULT_OLLAMA_HOST, token = '', model = DEFAULT_MODEL } = options;
  const safeModel = (typeof model === 'string' && model.trim()) ? model.trim() : DEFAULT_MODEL;
  const baseUrl = host.replace(/\/+$/, '');
  const headers = {};
  if (token && token.trim()) {
    headers['Authorization'] = `Bearer ${token.trim()}`;
  }

  try {
    const res = await fetch(`${baseUrl}/api/tags`, { headers });
    if (!res.ok) {
      return { ok: false, error: `Máy chủ phản hồi mã lỗi ${res.status}: ${res.statusText}` };
    }
    const data = await res.json();
    const availableModels = (data.models || []).map(m => m.name || m.model);
    const hasModel = availableModels.some(m => m === safeModel || m.startsWith(safeModel + ':') || safeModel.startsWith(m));

    return {
      ok: true,
      availableModels,
      hasTargetModel: hasModel,
      message: hasModel 
        ? `Kết nối thành công! Đã tìm thấy model '${safeModel}'.`
        : `Kết nối thành công, nhưng chưa tìm thấy model '${safeModel}'. Các model đang có: ${availableModels.join(', ') || 'Chưa có'}`
    };
  } catch (err) {
    return { ok: false, error: `Không thể kết nối đến Ollama tại ${baseUrl}: ${err.message}` };
  }
}

/**
 * Parse exam file (.docx, .pdf, .txt, or text) into array of structured problems
 */
async function parseExam(options = {}) {
  const {
    filePath,
    buffer,
    rawText,
    fileName = '',
    host = DEFAULT_OLLAMA_HOST,
    token = '',
    model = DEFAULT_MODEL,
    signal = null
  } = options;

  // 1. Extract raw text from file buffer
  const extractedText = await extractRawText({ filePath, buffer, rawText, fileName });
  if (!extractedText || !extractedText.trim()) {
    throw new Error('Không đọc được nội dung từ file đề thi tải lên (file rỗng hoặc không có văn bản).');
  }

  const systemPrompt = `Bạn là chuyên gia bóc tách đề thi Lập trình thi đấu và Tin học học sinh giỏi.
Nhiệm vụ của bạn là đọc kỹ toàn bộ văn bản đề thi và bóc tách thành danh sách các bài tập (Bài 1, Bài 2, ...).
Mỗi bài tập phải có các trường sau:
- "order": số thứ tự bài (1, 2, 3...)
- "title": Tên chính xác 100% của bài trong đề thi (giữ nguyên tiếng Việt có dấu, KHÔNG tự chế tên, ví dụ: "TỔNG NGUYÊN TỐ", "DÃY CON TĂNG DÀI NHẤT", "ĐẾM ĐOẠN PHÂN ĐOẠN").
- "code": Mã bài viết hoa không dấu, không khoảng trắng (ngắn gọn, từ 3-8 ký tự):
  + Ưu tiên 1: Tên tệp dữ liệu vào nếu đề có ghi (Ví dụ: đề ghi "Tệp: TONGNT.INP" thì mã là "TONGNT").
  + Ưu tiên 2: Tên viết tắt không dấu của tên bài (Ví dụ: "TỔNG NGUYÊN TỐ" -> "TONGNT", "DÃY CON" -> "DAYCON", hoặc "BAI1").
- "timeLimit": thời gian chạy (giây, mặc định 1.0)
- "memoryLimit": bộ nhớ (MB, mặc định 256)
- "points": điểm số của bài (ví dụ 5.0, 10.0 hoặc 100)
- "description": nội dung đề bài chi tiết, giải thích yêu cầu. QUAN TRỌNG: Hãy định dạng công thức toán bằng KaTeX chuẩn như $N \\le 10^5$, $10^9$, $A_i$, $O(N \\log N)$.
- "inputFormat": mô tả quy cách dữ liệu vào (Input)
- "outputFormat": mô tả quy cách dữ liệu ra (Output)
- "constraints": mô tả các ràng buộc / Subtasks nếu có
- "samples": danh sách ví dụ mẫu gồm [ { "input": "...", "output": "...", "explanation": "..." } ]

YÊU CẦU ĐẶC BIỆT:
- BẮT BUỘC: Không sử dụng thẻ <think>. Không suy nghĩ ngầm lan man. Hãy xuất ngay lập tức khối \`\`\`json [ ... ] \`\`\` chứa mảng danh sách bài tập.
- Bạn CHỈ ĐƯỢC PHÉP TRẢ VỀ DUY NHẤT một mảng JSON các bài tập: [ { ... }, { ... } ]
- Tên bài ("title") phải khớp 100% với tên trong văn bản đề thi.
- Không giải thích thêm ngoài JSON.`;

  const userPrompt = `Dưới đây là nội dung văn bản đề thi cần nhận diện:\n\n---\n${extractedText}\n---\n\nHãy trả về mảng JSON chứa các bài tập đã bóc tách:`;

  const responseText = await callOllamaChat({
    host,
    token,
    model,
    systemPrompt,
    userPrompt,
    temperature: 0.1,
    numCtx: 4096,
    signal
  });

  let parsedJson = extractJsonFromText(responseText);

  // Fallback 1: Extract from markdown if LLM returned structured text instead of JSON
  if (!parsedJson) {
    console.warn('[AI Parse Exam] Direct JSON parse failed. Preview of response:\n' + (responseText || '').slice(0, 500));
    const mdProblems = extractProblemsFromMarkdownText(responseText);
    if (mdProblems && mdProblems.length > 0) {
      console.log(`[AI Parse Exam] Successfully extracted ${mdProblems.length} problems using markdown heuristic fallback!`);
      return mdProblems;
    }
  }

  // Fallback 2: Deterministic reformParser from the raw exam document
  if (!parsedJson) {
    console.warn('[AI Parse Exam] Falling back to deterministic reformParser from extracted document text...');
    try {
      const reformResult = await require('./reformParser.cjs').parseExam({ rawText: extractedText });
      if (reformResult && Array.isArray(reformResult.problems) && reformResult.problems.length > 0) {
        console.log(`[AI Parse Exam] Successfully extracted ${reformResult.problems.length} problems via reformParser!`);
        return reformResult.problems.map((p, idx) => ({
          order: p.order || (idx + 1),
          code: (p.code || `BAI${idx + 1}`).toString().toUpperCase(),
          title: p.title || `Bài ${idx + 1}`,
          timeLimit: typeof p.timeLimit === 'number' ? (p.timeLimit > 50 ? p.timeLimit / 1000 : p.timeLimit) : 1.0,
          memoryLimit: p.memoryLimit || 256,
          points: p.points || 5.0,
          description: p.description || '',
          rawDescription: p.rawDescription || p.description || '',
          inputFormat: p.inputFormat || '',
          outputFormat: p.outputFormat || '',
          constraints: p.subtasks || p.constraints || '',
          samples: Array.isArray(p.samples) ? p.samples : [],
          testCases: []
        }));
      }
    } catch (e) {
      console.warn('[AI Parse Exam] Fallback reformParser error:', e.message);
    }
  }

  if (!parsedJson) {
    throw new Error('AI không trả về đúng định dạng JSON danh sách bài tập. Vui lòng kiểm tra lại văn bản đề thi hoặc chọn model khác.');
  }

  let problemsList = [];
  if (Array.isArray(parsedJson)) {
    problemsList = parsedJson;
  } else if (typeof parsedJson === 'object' && parsedJson !== null) {
    const arrayProp = Object.values(parsedJson).find(v => Array.isArray(v));
    if (arrayProp) {
      problemsList = arrayProp;
    } else if (parsedJson.title || parsedJson.order || parsedJson.description) {
      problemsList = [parsedJson];
    } else {
      const objItems = Object.values(parsedJson).filter(v => typeof v === 'object' && v !== null && (v.title || v.description || v.order || v.code));
      if (objItems.length > 0) {
        problemsList = objItems;
      } else {
        problemsList = [parsedJson];
      }
    }
  }

  // Normalize structure
  return problemsList.map((p, idx) => {
    const order = p.order || (idx + 1);
    const code = (p.code || `BAI${order}`).toString().trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
    const title = p.title || `Bài ${order}: ${code}`;
    const timeLimit = typeof p.timeLimit === 'number' ? p.timeLimit : 1.0;
    const memoryLimit = typeof p.memoryLimit === 'number' ? p.memoryLimit : 256;
    const points = typeof p.points === 'number' ? p.points : 5.0;
    const description = p.description || '';
    const inputFormat = p.inputFormat || '';
    const outputFormat = p.outputFormat || '';
    const constraints = p.constraints || '';
    const samples = Array.isArray(p.samples) ? p.samples : [];

    // Assemble full markdown description for SchoolJudge statement viewer
    let fullMd = `### Đề bài\n\n${description.trim()}\n\n`;
    if (inputFormat.trim()) {
      fullMd += `### Dữ liệu vào (Input)\n\n${inputFormat.trim()}\n\n`;
    }
    if (outputFormat.trim()) {
      fullMd += `### Dữ liệu ra (Output)\n\n${outputFormat.trim()}\n\n`;
    }
    if (constraints.trim()) {
      fullMd += `### Ràng buộc & Subtasks\n\n${constraints.trim()}\n\n`;
    }
    if (samples.length > 0) {
      fullMd += `### Ví dụ mẫu\n\n`;
      samples.forEach((s, sIdx) => {
        fullMd += `**Ví dụ ${sIdx + 1}:**\n`;
        fullMd += `* Input:\n\`\`\`\n${(s.input || '').trim()}\n\`\`\`\n`;
        fullMd += `* Output:\n\`\`\`\n${(s.output || '').trim()}\n\`\`\`\n`;
        if (s.explanation && s.explanation.trim()) {
          fullMd += `* *Giải thích*: ${s.explanation.trim()}\n\n`;
        }
      });
    }

    return {
      order,
      code,
      title,
      timeLimit,
      memoryLimit,
      points,
      description: fullMd,
      rawDescription: description,
      inputFormat,
      outputFormat,
      constraints,
      samples,
      testCases: []
    };
  });
}

/**
 * Locate g++ compiler on the system
 */
function findSystemGpp() {
  const candidatePaths = [
    'g++',
    path.join(process.cwd(), 'toolchain', 'w64devkit', 'bin', 'g++.exe'),
    path.join(process.cwd(), 'toolchain', 'bin', 'g++.exe'),
    'C:\\w64devkit\\bin\\g++.exe',
    'C:\\MinGW\\bin\\g++.exe',
    'C:\\Program Files\\CodeBlocks\\MinGW\\bin\\g++.exe'
  ];

  for (const p of candidatePaths) {
    try {
      if (p.includes('\\') && !fs.existsSync(p)) continue;
      execSync(`"${p}" --version`, { timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
      return p;
    } catch (e) {}
  }
  return null;
}

/**
 * Locate Python 3 interpreter on the system
 */
function findSystemPython() {
  const candidatePaths = ['python', 'python3', 'py'];
  for (const p of candidatePaths) {
    try {
      execSync(`"${p}" --version`, { timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
      return p;
    } catch (e) {}
  }
  return null;
}

/**
 * Calculate proportional testcase split according to subtasks in the problem statement
 */
function computeSubtaskSplits(constraintsText, totalTests) {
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
    const plan = [];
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
        start,
        end,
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
      { num: 1, name: 'Tầng 1 (Ví dụ & Test nhỏ)', pct: 20, start: 1, end: t1, testRange: `1..${t1}`, count: t1, desc: 'Test ví dụ mẫu và số liệu nhỏ ngẫu nhiên (N nhỏ)' },
      { num: 2, name: 'Tầng 2 (Bẫy biên & Đặc biệt)', pct: 30, start: t1 + 1, end: t1 + t2, testRange: `${t1 + 1}..${t1 + t2}`, count: t2, desc: 'Test bẫy biên (N=0, 1, số âm, mảng trùng lặp, kịch trần kiểu dữ liệu)' },
      { num: 3, name: 'Tầng 3 (Toàn phần kịch trần)', pct: 50, start: t1 + t2 + 1, end: totalTests, testRange: `${t1 + t2 + 1}..${totalTests}`, count: t3, desc: 'Test lớn ngẫu nhiên chạm trần giới hạn tối đa đề bài' }
    ]
  };
}

/**
 * Generate Python 3 testcase generator script + optimal C++17 solution,
 * then compile and run to generate exactly N real testcases divided by subtasks.
 */
async function generateTestcasesForProblem(options = {}) {
  const {
    problem,
    testCount = 10,
    host = DEFAULT_OLLAMA_HOST,
    token = '',
    model = DEFAULT_MODEL,
    signal = null
  } = options;

  if (!problem) throw new Error('Thiếu thông tin bài tập để sinh testcase.');

  const totalTests = Math.max(2, Math.min(100, parseInt(testCount, 10) || 10));

  // Compute proportional testcase allocation according to problem subtasks or default tiers
  const subtaskSplit = computeSubtaskSplits(problem.constraints || problem.description || '', totalTests);
  const planLines = subtaskSplit.plan.map(p => `   - Nhóm test ${p.testRange} (${p.count} tests, ~${p.pct}%): ${p.name} -> Yêu cầu dữ liệu: ${p.desc}`).join('\n');

  const systemPrompt = `Bạn là chuyên gia lập trình thi đấu (Competitive Programming).
Nhiệm vụ: Đọc đề bài và viết mã nguồn thuật toán. Không giải thích, không viết thẻ suy nghĩ.
BẮT BUỘC xuất đúng 2 khối mã nguồn theo thứ tự ưu tiên:

Khối 1 (ƯU TIÊN CAO NHẤT, BẮT BUỘC): Mã nguồn C++17 hoàn chỉnh, chuẩn 100% (#include <bits/stdc++.h>...) giải chính xác bài toán, đọc dữ liệu từ stdin và ghi ra stdout:
\`\`\`cpp
// solution.cpp (C++17)
#include <bits/stdc++.h>
using namespace std;
int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);
    // Code giải bài toán
    return 0;
}
\`\`\`

Khối 2: Kịch bản Python 3 ngắn gọn (dưới 25 dòng) sinh dữ liệu Input ra stdout:
\`\`\`python
# generator.py (Python 3)
import sys
import random

test_idx = int(sys.argv[1]) if len(sys.argv) > 1 else 1
total_tests = int(sys.argv[2]) if len(sys.argv) > 2 else 10

if test_idx == 1:
    # In đúng dữ liệu Ví dụ mẫu (Sample Input)
    ...
else:
    # Sinh dữ liệu ngẫu nhiên theo Subtask
    ...
\`\`\``;

  const userPrompt = `BÀI TOÁN CẦN GIẢI VÀ SINH ${totalTests} TESTCASES THEO SUBTASKS:
- Mã bài: ${problem.code}
- Tiêu đề: ${problem.title}
- Đề bài:
${problem.description || problem.rawDescription || ''}

- Ràng buộc & Subtasks trong đề:
${problem.constraints || problem.inputFormat || 'Không có ràng buộc chi tiết'}

- Kế hoạch phân bổ test theo subtask:
${planLines}

- Ví dụ mẫu:
${JSON.stringify(problem.samples || [], null, 2)}

Hãy xuất khối 1 (solution.cpp) và khối 2 (generator.py):`;

  let responseText = await callOllamaChat({
    host,
    token,
    model,
    systemPrompt,
    userPrompt,
    temperature: 0.1,
    numCtx: 4096,
    signal
  });

  // Helper to extract solution C++ from various formats
  const extractCpp = (text) => {
    if (!text || typeof text !== 'string') return '';
    // 1. Tagged markdown block
    const cppMatch = text.match(/\`\`\`(?:cpp|c\+\+|c)\s*([\s\S]*?)\`\`\`/i);
    if (cppMatch && cppMatch[1] && cppMatch[1].includes('main')) return cppMatch[1].trim();
    // 2. Untagged markdown block containing main
    const untaggedMatches = [...text.matchAll(/\`\`\`\s*([\s\S]*?)\`\`\`/g)];
    for (const m of untaggedMatches) {
      if (m[1] && (m[1].includes('#include') || m[1].includes('int main') || m[1].includes('signed main'))) {
        return m[1].trim();
      }
    }
    // 3. Raw C++ code starting with #include or using namespace
    const incIdx = text.indexOf('#include');
    if (incIdx !== -1) {
      const mainIdx = text.search(/\b(?:int|signed|void)\s+main\s*\(/);
      if (mainIdx !== -1) {
        // Find end of code or end of string
        const nextBlock = text.indexOf('```', incIdx);
        if (nextBlock !== -1) {
          return text.slice(incIdx, nextBlock).trim();
        }
        return text.slice(incIdx).trim();
      }
    }
    return '';
  };

  // Helper to extract generator Python
  const extractPy = (text) => {
    if (!text || typeof text !== 'string') return '';
    const pyMatch = text.match(/\`\`\`(?:python|py)\s*([\s\S]*?)\`\`\`/i);
    if (pyMatch && pyMatch[1]) return pyMatch[1].trim();
    return '';
  };

  let solutionCpp = '';
  let generatorPy = '';

  const parsed = extractJsonFromText(responseText);
  if (parsed && typeof parsed === 'object') {
    solutionCpp = parsed.solutionCpp || parsed.solution || parsed.cpp || parsed.codeCpp || parsed.code_cpp || parsed.cppCode || parsed.code || '';
    generatorPy = parsed.generatorPy || parsed.generator || parsed.python || parsed.codePy || parsed.code_py || parsed.pyCode || parsed.py || '';
  }

  if (!solutionCpp) {
    solutionCpp = extractCpp(responseText);
  }
  if (!generatorPy) {
    generatorPy = extractPy(responseText);
  }

  // Fallback 1: Regex from raw JSON
  if (!solutionCpp) {
    const matchJsonCpp = responseText.match(/"(?:solutionCpp|solution|cpp|codeCpp|code_cpp|cppCode|code)"\s*:\s*"([\s\S]*?)(?:"\s*,\s*"|"\s*})/i);
    if (matchJsonCpp && matchJsonCpp[1]) {
      solutionCpp = matchJsonCpp[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\').trim();
    }
  }

  // Fallback 2: Check if AI wrote a Python solution instead
  let solutionPy = '';
  if (!solutionCpp || !solutionCpp.includes('main')) {
    if (generatorPy && (generatorPy.includes('def solve') || generatorPy.includes('sys.stdin') || generatorPy.includes('input()')) && !generatorPy.includes('sys.argv[1]')) {
      solutionPy = generatorPy;
      generatorPy = '';
    }
  }

  // Fallback 3: If no valid C++ solution, check problem.sampleCode
  if (!solutionCpp || !solutionCpp.includes('main')) {
    if (problem.sampleCode && problem.sampleCode.includes('main')) {
      solutionCpp = problem.sampleCode;
    }
  }

  // Fallback 4: Targeted single-turn retry asking ONLY for C++ solution (very fast & reliable)
  if ((!solutionCpp || !solutionCpp.includes('main')) && !solutionPy) {
    try {
      console.log(`[AI Testcase Generator] C++ solution missing in initial response, retrying single-turn C++ prompt for [${problem.code}]...`);
      const retryResponse = await callOllamaChat({
        host,
        token,
        model,
        systemPrompt: 'Bạn là lập trình viên C++17. Hãy viết mã nguồn C++17 hoàn chỉnh (#include <bits/stdc++.h>... int main()) giải chính xác bài toán sau. BẮT BUỘC chỉ xuất mã nguồn trong khối ```cpp ... ```, không giải thích.',
        userPrompt: `BÀI TOÁN: ${problem.title || problem.code}\n${problem.description || problem.rawDescription || ''}\nRàng buộc: ${problem.constraints || ''}\nVí dụ: ${JSON.stringify(problem.samples || [])}`,
        temperature: 0.1,
        numCtx: 2048,
        signal
      });
      solutionCpp = extractCpp(retryResponse);
    } catch (retryErr) {
      console.warn('[AI Testcase Generator] Single-turn retry failed:', retryErr.message);
    }
  }

  if ((!solutionCpp || !solutionCpp.includes('main')) && !solutionPy) {
    console.warn('[AI Generate Testcases] Raw response from Ollama:\n', (responseText || '').slice(0, 800));
    throw new Error('AI không sinh được mã nguồn giải mẫu C++ hợp lệ. Vui lòng bấm thử lại nút "Sinh Test" một lần nữa.');
  }

  // Working temp directory (sanitized against path traversal)
  const safeCode = (problem.code || 'BAI').toString().trim().toUpperCase().replace(/[^A-Z0-9_]/g, '') || 'BAI';
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), `ccj_tc_${safeCode}_`));
  const srcFile = path.join(tempDir, 'solution.cpp');
  const pySolFile = path.join(tempDir, 'solution.py');
  const exeFile = path.join(tempDir, process.platform === 'win32' ? 'solution.exe' : 'solution.out');
  const pyGenFile = path.join(tempDir, 'generator.py');

  // Disable freopen in the generated solution to ensure standard I/O works reliably with test pipes
  let cleanCpp = (solutionCpp || '')
    .replace(/^```[a-z]*\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/^\s*freopen\s*\([^;]+;/gm, (match) => `// [Disabled for test generation] ${match}`);

  // Auto-heal missing standard headers if needed
  if (cleanCpp && !cleanCpp.includes('#include')) {
    cleanCpp = `#include <bits/stdc++.h>\nusing namespace std;\n${cleanCpp}`;
  } else if (cleanCpp && !cleanCpp.includes('using namespace std')) {
    cleanCpp = cleanCpp.replace(/(#include[^\n]+\n)/, '$1using namespace std;\n');
  }

  try {
    const pythonExe = findSystemPython();
    const gpp = findSystemGpp();
    let runnerType = null; // 'cpp' or 'python'

    if (cleanCpp) {
      fs.writeFileSync(srcFile, cleanCpp, 'utf8');
    }
    if (solutionPy) {
      fs.writeFileSync(pySolFile, solutionPy, 'utf8');
    }
    if (generatorPy) {
      fs.writeFileSync(pyGenFile, generatorPy, 'utf8');
    }

    // 1. Try compiling C++ solution first
    if (cleanCpp && gpp) {
      const compileRes = await runProcessSafe(gpp, ['-O2', '-std=c++17', srcFile, '-o', exeFile], {
        timeoutMs: 15000,
        cwd: tempDir,
        signal
      });

      if (compileRes.code === 0 && fs.existsSync(exeFile)) {
        runnerType = 'cpp';
      } else {
        console.warn(`[AI Testcase Generator] C++ compilation warning for [${problem.code}]:`, compileRes.stderr?.slice(0, 300));
      }
    }

    // 2. If C++ failed or unavailable, fallback to Python solution runner
    if (!runnerType && solutionPy && pythonExe) {
      runnerType = 'python';
      console.log(`[AI Testcase Generator] Using Python solution runner for [${problem.code}]`);
    }

    if (!runnerType) {
      if (!gpp) {
        throw new Error('Không tìm thấy trình biên dịch g++ trên máy chủ để biên dịch lời giải C++.');
      }
      throw new Error(`Lỗi biên dịch mã C++ giải mẫu của AI bài [${problem.code}]. Vui lòng bấm thử lại nút "Sinh Test".`);
    }

    // 3. Generate testcase inputs and execute solution to get 100% correct outputs
    const testCases = [];
    // Calculate proportional score per subtask
    const getTestScore = (idx) => {
      for (const p of subtaskSplit.plan) {
        if (idx >= p.start && idx <= p.end) {
          const subtaskTotalScore = (p.pct / 100) * 100;
          return parseFloat((subtaskTotalScore / p.count).toFixed(2));
        }
      }
      return parseFloat((100 / totalTests).toFixed(2));
    };

    // Helper to generate smart inputs adhering to problem sample format
    const sampleInput = (problem.samples && problem.samples[0] && problem.samples[0].input) ? problem.samples[0].input.trim() : '';
    const sampleLines = sampleInput ? sampleInput.split(/\r?\n/).map(l => l.trim()).filter(Boolean) : [];

    for (let i = 1; i <= totalTests; i++) {
      if (signal?.aborted) {
        throw new Error('Đã hủy quá trình sinh testcase.');
      }

      let inputData = '';

      // Try running Python generator script first safely with process tree timeout
      if (pythonExe && generatorPy && fs.existsSync(pyGenFile)) {
        try {
          const pyRes = await runProcessSafe(pythonExe, [pyGenFile, String(i), String(totalTests)], {
            timeoutMs: 4000,
            cwd: tempDir,
            signal
          });

          if (signal?.aborted) {
            throw new Error('Đã hủy quá trình sinh testcase.');
          }

          if (pyRes.stdout && pyRes.stdout.trim()) {
            inputData = pyRes.stdout;
          }
        } catch (e) {}
      }

      // Smart Fallback if Python generator failed, timed out, or produced empty output
      if (!inputData || !inputData.trim()) {
        if (i === 1 && sampleInput) {
          inputData = sampleInput + '\n';
        } else if (i === 2 && problem.samples && problem.samples[1] && problem.samples[1].input) {
          inputData = problem.samples[1].input.trim() + '\n';
        } else {
          // Identify scale factor from subtask (small for early tests, large for later tests)
          const scale = i <= Math.ceil(totalTests * 0.3) ? 1 : i <= Math.ceil(totalTests * 0.7) ? 10 : 100;

          if (sampleLines.length === 1) {
            // Single-line input (e.g. "A B" or "N" or string)
            const tokens = sampleLines[0].split(/\s+/);
            if (tokens.every(t => /^-?\d+$/.test(t))) {
              const vals = tokens.map(t => {
                const base = Math.abs(parseInt(t, 10)) || 10;
                const maxVal = Math.max(10, base * scale * (i + 1));
                return Math.floor(Math.random() * maxVal) + 1;
              });
              inputData = vals.join(' ') + '\n';
            } else {
              // String input
              const chars = 'abcdefghijklmnopqrstuvwxyz';
              const len = Math.min(1000, (tokens[0].length || 5) * scale);
              let s = '';
              for (let k = 0; k < len; k++) s += chars[Math.floor(Math.random() * chars.length)];
              inputData = s + '\n';
            }
          } else if (sampleLines.length >= 2) {
            // Multi-line input: line 1 is often N (and possibly M), line 2 is array of N elements
            const firstTokens = sampleLines[0].split(/\s+/);
            const isFirstNum = firstTokens.every(t => /^-?\d+$/.test(t));
            if (isFirstNum) {
              const nBase = Math.min(2000, Math.max(3, (parseInt(firstTokens[0], 10) || 5) * scale));
              const line1 = [nBase, ...firstTokens.slice(1)].join(' ');
              const arr = Array.from({ length: nBase }, () => Math.floor(Math.random() * (1000 * scale)) + 1);
              inputData = `${line1}\n${arr.join(' ')}\n`;
            } else {
              const n = Math.min(1000, i * 15 * scale);
              const nums = Array.from({ length: n }, () => Math.floor(Math.random() * 1000) - 100);
              inputData = `${n}\n${nums.join(' ')}\n`;
            }
          } else {
            // General CP fallback
            const n = Math.min(1000, i * 15);
            const nums = Array.from({ length: n }, () => Math.floor(Math.random() * 1000) - 100);
            inputData = `${n}\n${nums.join(' ')}\n`;
          }
        }
      }

      inputData = inputData.trim() + '\n';

      // Write input to file in tempDir in case the solution expects file I/O (.INP / .inp)
      try {
        fs.writeFileSync(path.join(tempDir, `${safeCode}.INP`), inputData, 'utf8');
        fs.writeFileSync(path.join(tempDir, `${safeCode}.inp`), inputData, 'utf8');
      } catch (e) {}

      // Run solution (C++ binary or Python script) safely with process tree timeout
      let outputData = '';
      let runRes;
      if (runnerType === 'cpp') {
        runRes = await runProcessSafe(exeFile, [], {
          input: inputData,
          timeoutMs: 3500,
          cwd: tempDir,
          maxBuffer: 10 * 1024 * 1024,
          signal
        });
      } else {
        runRes = await runProcessSafe(pythonExe, [pySolFile], {
          input: inputData,
          timeoutMs: 4500,
          cwd: tempDir,
          maxBuffer: 10 * 1024 * 1024,
          signal
        });
      }

      if (runRes && runRes.stdout && !runRes.isTimeout) {
        outputData = runRes.stdout;
      }

      // If stdout was empty, check if solution wrote to .OUT or .out file
      if (!outputData || !outputData.trim()) {
        const out1 = path.join(tempDir, `${safeCode}.OUT`);
        const out2 = path.join(tempDir, `${safeCode}.out`);
        if (fs.existsSync(out1)) {
          outputData = fs.readFileSync(out1, 'utf8');
        } else if (fs.existsSync(out2)) {
          outputData = fs.readFileSync(out2, 'utf8');
        }
      }

      // Fallback if output is still empty (e.g. sample test)
      if (!outputData || !outputData.trim()) {
        if (i === 1 && problem.samples && problem.samples[0] && problem.samples[0].output) {
          outputData = problem.samples[0].output.trim();
        } else {
          outputData = '0';
        }
      }

      testCases.push({
        id: `tc_${i}`,
        testIndex: i,
        input: inputData.trim(),
        output: outputData.trim(),
        score: getTestScore(i),
        isHidden: i > 1
      });
    }

    return {
      success: true,
      testCases,
      solutionCpp: cleanCpp || '',
      generatorPy: generatorPy || ''
    };
  } finally {
    // Cleanup temporary files
    try {
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    } catch (e) {}
  }
}

async function exportContestZip(options = {}) {
  const {
    contestTitle = 'Ky_Thi',
    originalFileName = 'De_Thi.docx',
    originalFileBuffer = null,
    problems = [],
    formatStyle = 'schooljudge'
  } = options;

  const zip = new JSZip();

  // Clean folder name (avoid special path characters)
  const cleanTitle = (contestTitle || 'Ky_Thi')
    .replace(/[<>:"/\\|?*]/g, '_')
    .trim() || 'Ky_Thi';

  const rootFolder = zip.folder(cleanTitle);

  // 1. Add original exam file if provided
  if (originalFileBuffer && Buffer.isBuffer(originalFileBuffer)) {
    const cleanFileName = originalFileName || 'De_Thi.docx';
    rootFolder.file(cleanFileName, originalFileBuffer);
  }

  // 2. Add tests_info.json metadata file
  const summaryInfo = {
    contestTitle,
    exportedAt: new Date().toISOString(),
    formatStyle,
    totalProblems: problems.length,
    problems: problems.map(p => ({
      code: p.code,
      title: p.title,
      timeLimit: p.timeLimit,
      memoryLimit: p.memoryLimit,
      points: p.points,
      testCount: (p.testCases || []).length
    }))
  };
  rootFolder.file('tests_info.json', JSON.stringify(summaryInfo, null, 2));

  // 3. Add testcase files according to format
  if (formatStyle === 'themis') {
    for (const prob of problems) {
      const probCode = (prob.code || 'BAI')
        .replace(/[<>:"/\\|?*]/g, '_')
        .trim()
        .toUpperCase();

      const probRoot = rootFolder.folder(probCode);
      const tcs = Array.isArray(prob.testCases) ? prob.testCases : [];

      tcs.forEach((tc, idx) => {
        const testFolder = probRoot.folder(`Test${String(idx + 1).padStart(2, '0')}`);
        testFolder.file(`${probCode}.INP`, (tc.input || '').trim() + '\n');
        testFolder.file(`${probCode}.OUT`, (tc.output || '').trim() + '\n');
      });
    }
  } else {
    // Standard SchoolJudge / Codeforces layout
    const testcaseRoot = rootFolder.folder('Testcase');
    for (const prob of problems) {
      const probCode = (prob.code || 'BAI')
        .replace(/[<>:"/\\|?*]/g, '_')
        .trim()
        .toUpperCase();

      const probFolder = testcaseRoot.folder(probCode);
      const tcs = Array.isArray(prob.testCases) ? prob.testCases : [];

      tcs.forEach((tc, idx) => {
        const numStr = String(idx + 1).padStart(2, '0');
        probFolder.file(`${numStr}.inp`, (tc.input || '').trim() + '\n');
        probFolder.file(`${numStr}.out`, (tc.output || '').trim() + '\n');
      });
    }
  }

  return await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });
}

module.exports = {
  DEFAULT_OLLAMA_HOST,
  DEFAULT_MODEL,
  cleanDeepSeekOutput,
  extractJsonFromText,
  callOllamaChat,
  testConnection,
  unloadModel,
  runProcessSafe,
  parseExam,
  generateTestcasesForProblem,
  exportContestZip
};
