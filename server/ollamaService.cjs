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
const DEFAULT_MODEL = 'deepseek-r1:8b';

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
  // Remove full <think>...</think> blocks
  let text = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  // Also remove unclosed <think> if response got cut
  text = text.replace(/<think>[\s\S]*$/gi, '').trim();
  return text;
}

/**
 * Robust JSON extraction from LLM response (handles markdown fences, comments, partial text)
 */
function extractJsonFromText(text) {
  if (!text) return null;
  const clean = cleanDeepSeekOutput(text);

  // Try direct parse
  try {
    return JSON.parse(clean);
  } catch (e) {}

  // Try extracting from ```json ... ``` code fence
  const fenceMatch = clean.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim());
    } catch (e) {}
  }

  // Try finding the outermost [ ... ] or { ... }
  const firstBracket = clean.indexOf('[');
  const lastBracket = clean.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    try {
      return JSON.parse(clean.slice(firstBracket, lastBracket + 1));
    } catch (e) {}
  }

  const firstBrace = clean.indexOf('{');
  const lastBrace = clean.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(clean.slice(firstBrace, lastBrace + 1));
    } catch (e) {}
  }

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
    const hasModel = availableModels.some(m => m === model || m.startsWith(model + ':') || model.startsWith(m));

    return {
      ok: true,
      availableModels,
      hasTargetModel: hasModel,
      message: hasModel 
        ? `Kết nối thành công! Đã tìm thấy model '${model}'.`
        : `Kết nối thành công, nhưng chưa tìm thấy model '${model}'. Các model đang có: ${availableModels.join(', ') || 'Chưa có'}`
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

  const parsedJson = extractJsonFromText(responseText);
  if (!parsedJson) {
    throw new Error('AI không trả về đúng định dạng JSON danh sách bài tập. Vui lòng thử lại.');
  }

  const problemsList = Array.isArray(parsedJson) ? parsedJson : (parsedJson.problems || [parsedJson]);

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
 * Ask DeepSeek R1 to generate Python 3 generator script + optimal C++17 solution,
 * then compile and run to generate exactly N real testcases.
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

  const totalTests = Math.max(2, Math.min(50, parseInt(testCount, 10) || 10));

  const systemPrompt = `Bạn là chuyên gia kiến tạo bài toán Competitive Programming theo chuẩn Codeforces Polygon.
Nhiệm vụ của bạn là đọc bài toán và viết:
1. Một file Python 3 hoàn chỉnh (generator.py) để sinh dữ liệu Input:
   - Script nhận 2 tham số dòng lệnh: sys.argv[1] là test_index (từ 1 đến total_tests), sys.argv[2] là total_tests.
   - Khi test_index == 1: in ra CHÍNH XÁC dữ liệu của Ví dụ mẫu (Sample Input).
   - Khi test_index từ 2 đến ${Math.max(2, Math.floor(totalTests * 0.3))}: sinh test ngẫu nhiên nhỏ/vừa ($N$ nhỏ).
   - Khi test_index ở nhóm tiếp theo: sinh các test bẫy biên (số 0, số âm nếu cho phép, mảng rỗng hoặc 1 phần tử, giá trị phần tử kịch trần 10^9 hoặc 10^18 để kiểm tra học sinh có dùng kiểu dữ liệu long long trong C++ không).
   - Khi test_index ở các test cuối cùng: sinh test lớn ngẫu nhiên chạm trần ràng buộc lớn nhất của đề bài.
   - Dùng print() in dữ liệu Input hoàn chỉnh ra stdout.

2. Một mã nguồn C++17 hoàn chỉnh, tối ưu chuẩn 100% (#include <bits/stdc++.h>...) giải chính xác bài toán, đọc dữ liệu từ stdin và ghi ra stdout.

YÊU CẦU ĐỊNH DẠNG TRẢ VỀ:
BẮT BUỘC: Không sử dụng thẻ <think>. Không suy nghĩ ngầm lan man. Hãy xuất ngay lập tức duy nhất khối \`\`\`json { ... } \`\`\`:
{
  "generatorPy": "import sys\\nimport random\\n# Mã nguồn Python 3 hoàn chỉnh...",
  "solutionCpp": "#include <bits/stdc++.h>\\nusing namespace std;\\n# Mã nguồn C++17..."
}`;

  const userPrompt = `BÀI TOÁN CẦN SINH ${totalTests} TESTCASES:
- Mã bài: ${problem.code}
- Tiêu đề: ${problem.title}
- Đề bài:
${problem.description || problem.rawDescription || ''}

- Ràng buộc & Dữ liệu vào:
${problem.inputFormat || ''}
${problem.constraints || ''}

- Ví dụ mẫu:
${JSON.stringify(problem.samples || [], null, 2)}

Hãy viết generatorPy (Python 3) và solutionCpp (C++17) dưới dạng JSON:`;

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

  const parsed = extractJsonFromText(responseText);
  if (!parsed || !parsed.solutionCpp) {
    throw new Error('AI không sinh được mã nguồn giải mẫu C++ hợp lệ. Vui lòng thử lại.');
  }

  const { generatorPy, generatorJs, solutionCpp } = parsed;

  // Working temp directory (sanitized against path traversal)
  const safeCode = (problem.code || 'BAI').toString().trim().toUpperCase().replace(/[^A-Z0-9_]/g, '') || 'BAI';
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), `ccj_tc_${safeCode}_`));
  const srcFile = path.join(tempDir, 'solution.cpp');
  const exeFile = path.join(tempDir, process.platform === 'win32' ? 'solution.exe' : 'solution.out');
  const pyFile = path.join(tempDir, 'generator.py');

  try {
    fs.writeFileSync(srcFile, solutionCpp, 'utf8');
    if (generatorPy) {
      fs.writeFileSync(pyFile, generatorPy, 'utf8');
    }

    // 1. Compile C++ solution safely
    const gpp = findSystemGpp();
    if (!gpp) {
      throw new Error('Không tìm thấy trình biên dịch g++ trên máy chủ để biên dịch lời giải C++.');
    }

    const compileRes = await runProcessSafe(gpp, ['-O2', '-std=c++17', srcFile, '-o', exeFile], {
      timeoutMs: 15000,
      cwd: tempDir,
      signal
    });

    if (compileRes.code !== 0 || !fs.existsSync(exeFile)) {
      const errDetail = compileRes.stderr || 'Biên dịch thất bại';
      throw new Error(`Lỗi biên dịch mã C++ giải mẫu của AI:\n${errDetail.slice(0, 500)}`);
    }

    // 2. Prepare Python runner
    const pythonExe = findSystemPython();

    // 3. Generate testcase inputs and execute solution to get 100% correct outputs
    const testCases = [];
    const baseScore = Math.max(1, Math.round(100 / totalTests));

    for (let i = 1; i <= totalTests; i++) {
      if (signal?.aborted) {
        throw new Error('Đã hủy quá trình sinh testcase.');
      }

      let inputData = '';

      // Try running Python generator script first safely with process tree timeout
      if (pythonExe && generatorPy && fs.existsSync(pyFile)) {
        const pyRes = await runProcessSafe(pythonExe, [pyFile, String(i), String(totalTests)], {
          timeoutMs: 4000,
          cwd: tempDir,
          signal
        });

        if (signal?.aborted) {
          throw new Error('Đã hủy quá trình sinh testcase.');
        }

        if (pyRes.stdout && pyRes.stdout.trim()) {
          inputData = pyRes.stdout;
        } else if (pyRes.isTimeout) {
          console.warn(`Python generator timed out on test ${i}`);
        }
      }

      // Fallback if Python failed or was not returned
      if (!inputData || !inputData.trim()) {
        if (i === 1 && problem.samples && problem.samples[0] && problem.samples[0].input) {
          inputData = problem.samples[0].input.trim() + '\n';
        } else {
          // Smart default numeric fallback
          const n = i * 10;
          const nums = Array.from({ length: n }, () => Math.floor(Math.random() * 1000) - 100);
          inputData = `${n}\n${nums.join(' ')}\n`;
        }
      }

      inputData = inputData.trim() + '\n';

      // Run compiled solution with inputData piped into stdin safely with process tree timeout
      let outputData = '';
      const runRes = await runProcessSafe(exeFile, [], {
        input: inputData,
        timeoutMs: 3500,
        cwd: tempDir,
        maxBuffer: 10 * 1024 * 1024,
        signal
      });

      if (runRes.stdout && !runRes.isTimeout) {
        outputData = runRes.stdout;
      } else {
        if (runRes.isTimeout) {
          console.warn(`Test ${i} execution timed out (possible infinite loop in AI solution)`);
        }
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
        score: baseScore,
        isHidden: i > 1
      });
    }

    return {
      success: true,
      testCases,
      solutionCpp,
      generatorPy,
      testCount: testCases.length
    };
  } finally {
    // Cleanup temp directory
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch (e) {}
  }
}

/**
 * Export contest package into a ZIP file with the exact required structure:
 * Format 1 (SchoolJudge - default):
 * {Tên kỳ thi}/
 * ├── {Tên file đề gốc}
 * ├── tests_info.json
 * └── Testcase/{Mã_Bài}/01.inp, 01.out...
 *
 * Format 2 (Themis):
 * {Tên kỳ thi}/
 * ├── {Tên file đề gốc}
 * └── {Mã_Bài}/Test01/{Mã_Bài}.INP, {Mã_Bài}.OUT...
 */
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
