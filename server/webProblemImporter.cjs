'use strict';

const sanitizeHtml = require('sanitize-html');

const ALLOWED_OJ_HOSTS = Object.freeze([
  'codeforces.com',
  'www.codeforces.com',
  'mirror.codeforces.com',
  'oj.vnoi.info',
  'lqdoj.edu.vn',
  'atcoder.jp',
  'cses.fi',
  'marisaoj.com',
  'www.spoj.com',
  'open.kattis.com',
  'dmoj.ca'
]);

const ALLOWED_OJ_HOST_SET = new Set(ALLOWED_OJ_HOSTS);
const MAX_URL_LENGTH = 2048;
const FETCH_TIMEOUT_MS = 12000;
const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const CF_CACHE_TTL_MS = 5000;
const MAX_CF_CACHE_ENTRIES = 500;

const ANTI_BOT_MESSAGE =
  'Trang này đang bật bảo vệ chống bot (Cloudflare). Hãy bấm 1 cái vào extension Competitive Companion trên trình duyệt đang mở bài để gửi thẳng vào ChauCao IDE!';

const cfVerdictCache = new Map();

function _clearCfVerdictCache() {
  cfVerdictCache.clear();
}

function isPrivateOrLoopbackHost(rawHost) {
  const host = String(rawHost || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host === '::1' || host === '0:0:0:0:0:0:0:1') {
    return true;
  }
  // IPv6 literals or IPv4-mapped IPv6
  if (host.includes(':')) {
    return true;
  }
  // IPv4 literal check (decimal dotted or integer)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return true; // Reject ALL raw IPv4 literals — only allowlisted hostnames allowed
  }
  return false;
}

function validateOjUrl(rawUrl, options = {}) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: false, status: 400, error: 'Vui lòng nhập đường dẫn bài tập hợp lệ.' };
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length > MAX_URL_LENGTH) {
    return { ok: false, status: 400, error: 'Đường dẫn bài tập quá dài.' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, status: 400, error: 'Đường dẫn URL không đúng định dạng.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, status: 403, error: 'Không cho phép URL chứa thông tin xác thực.' };
  }

  const allowHttpForTest = Boolean(options && options.allowHttpForTest);
  if (parsed.protocol !== 'https:' && !(allowHttpForTest && parsed.protocol === 'http:')) {
    return { ok: false, status: 403, error: 'Chỉ cho phép giao thức HTTPS đến các hệ thống OJ được hỗ trợ.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (isPrivateOrLoopbackHost(host)) {
    return { ok: false, status: 403, error: 'Bị chặn vì lý do bảo mật SSRF (địa chỉ nội bộ / loopback).' };
  }

  if (parsed.port && parsed.port !== '443' && !(allowHttpForTest && parsed.protocol === 'http:')) {
    return { ok: false, status: 403, error: 'Không cho phép truy cập cổng mạng tùy chỉnh.' };
  }

  if (!ALLOWED_OJ_HOST_SET.has(host)) {
    return {
      ok: false,
      status: 403,
      error: `Tên miền "${host}" không nằm trong danh sách hệ thống chấm bài (OJ) được phép.`
    };
  }

  return { ok: true, url: parsed.toString(), parsed, host };
}

function deriveSubmitUrlAndMeta(rawUrl) {
  let parsed = null;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return {
      platform: 'other',
      platformLabel: 'Web OJ',
      submitUrl: String(rawUrl || '').trim(),
      code: 'WEB_PROBLEM',
      cfMeta: null
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  const pathname = parsed.pathname || '/';

  if (host === 'codeforces.com' || host === 'www.codeforces.com' || host === 'mirror.codeforces.com') {
    const psMatch = pathname.match(/^\/problemset\/problem\/(\d+)\/([A-Za-z0-9]+)\/?/i);
    if (psMatch) {
      const contestId = psMatch[1];
      const index = psMatch[2].toUpperCase();
      return {
        platform: 'codeforces',
        platformLabel: 'Codeforces',
        submitUrl: `https://codeforces.com/problemset/submit/${contestId}/${encodeURIComponent(index)}`,
        code: `${contestId}${index}`,
        cfMeta: { contestId, index }
      };
    }
    const contestMatch = pathname.match(/^\/contest\/(\d+)\/problem\/([A-Za-z0-9]+)\/?/i);
    if (contestMatch) {
      const contestId = contestMatch[1];
      const index = contestMatch[2].toUpperCase();
      return {
        platform: 'codeforces',
        platformLabel: 'Codeforces',
        submitUrl: `https://codeforces.com/contest/${contestId}/submit?submittedProblemIndex=${encodeURIComponent(index)}`,
        code: `${contestId}${index}`,
        cfMeta: { contestId, index }
      };
    }
    const gymMatch = pathname.match(/^\/gym\/(\d+)\/problem\/([A-Za-z0-9]+)\/?/i);
    if (gymMatch) {
      const contestId = gymMatch[1];
      const index = gymMatch[2].toUpperCase();
      return {
        platform: 'codeforces',
        platformLabel: 'Codeforces',
        submitUrl: `https://codeforces.com/gym/${contestId}/submit`,
        code: `${contestId}${index}`,
        cfMeta: { contestId, index }
      };
    }
    return {
      platform: 'codeforces',
      platformLabel: 'Codeforces',
      submitUrl: 'https://codeforces.com/problemset/submit',
      code: 'CF_PROBLEM',
      cfMeta: null
    };
  }

  if (host === 'oj.vnoi.info') {
    const m = pathname.match(/^\/problem\/([^/?#]+)/i);
    const code = m ? decodeURIComponent(m[1]) : 'VNOJ_PROBLEM';
    return {
      platform: 'vnoj',
      platformLabel: 'VNOJ',
      submitUrl: m ? `https://oj.vnoi.info/problem/${encodeURIComponent(code)}/submit` : parsed.toString(),
      code,
      cfMeta: null
    };
  }

  if (host === 'lqdoj.edu.vn') {
    const m = pathname.match(/^\/problem\/([^/?#]+)/i);
    const code = m ? decodeURIComponent(m[1]) : 'LQDOJ_PROBLEM';
    return {
      platform: 'lqdoj',
      platformLabel: 'LQDOJ',
      submitUrl: m ? `https://lqdoj.edu.vn/problem/${encodeURIComponent(code)}/submit` : parsed.toString(),
      code,
      cfMeta: null
    };
  }

  if (host === 'dmoj.ca') {
    const m = pathname.match(/^\/problem\/([^/?#]+)/i);
    const code = m ? decodeURIComponent(m[1]) : 'DMOJ_PROBLEM';
    return {
      platform: 'dmoj',
      platformLabel: 'DMOJ',
      submitUrl: m ? `https://dmoj.ca/problem/${encodeURIComponent(code)}/submit` : parsed.toString(),
      code,
      cfMeta: null
    };
  }

  if (host === 'atcoder.jp') {
    const m = pathname.match(/^\/contests\/([^/?#]+)\/tasks\/([^/?#]+)/i);
    const contest = m ? decodeURIComponent(m[1]) : '';
    const task = m ? decodeURIComponent(m[2]) : 'ATCODER_TASK';
    return {
      platform: 'atcoder',
      platformLabel: 'AtCoder',
      submitUrl: m
        ? `https://atcoder.jp/contests/${encodeURIComponent(contest)}/submit?taskScreenName=${encodeURIComponent(task)}`
        : parsed.toString(),
      code: task,
      cfMeta: null
    };
  }

  if (host === 'cses.fi') {
    const m = pathname.match(/^\/problemset\/task\/(\d+)/i);
    const id = m ? m[1] : '';
    return {
      platform: 'cses',
      platformLabel: 'CSES',
      submitUrl: id ? `https://cses.fi/problemset/submit/${encodeURIComponent(id)}/` : parsed.toString(),
      code: id ? `CSES_${id}` : 'CSES_TASK',
      cfMeta: null
    };
  }

  if (host === 'www.spoj.com' || host === 'spoj.com') {
    const m = pathname.match(/^\/problems\/([^/?#]+)/i);
    const code = m ? decodeURIComponent(m[1]) : 'SPOJ_PROBLEM';
    return {
      platform: 'spoj',
      platformLabel: 'SPOJ',
      submitUrl: m ? `https://www.spoj.com/submit/${encodeURIComponent(code)}/` : parsed.toString(),
      code,
      cfMeta: null
    };
  }

  if (host === 'open.kattis.com') {
    const m = pathname.match(/^\/problems\/([^/?#]+)/i);
    const code = m ? decodeURIComponent(m[1]) : 'KATTIS_PROBLEM';
    return {
      platform: 'kattis',
      platformLabel: 'Kattis',
      submitUrl: m ? `https://open.kattis.com/problems/${encodeURIComponent(code)}/submit` : parsed.toString(),
      code,
      cfMeta: null
    };
  }

  if (host === 'marisaoj.com') {
    const m = pathname.match(/^\/problem\/([^/?#]+)/i);
    const code = m ? `MARISA_${decodeURIComponent(m[1])}` : 'MARISA_PROBLEM';
    return {
      platform: 'other',
      platformLabel: 'MarisaOJ',
      submitUrl: parsed.toString(),
      code,
      cfMeta: null
    };
  }

  const lastSeg = pathname.split('/').filter(Boolean).pop() || 'WEB_PROBLEM';
  return {
    platform: 'other',
    platformLabel: host || 'Web OJ',
    submitUrl: parsed.toString(),
    code: lastSeg.slice(0, 48),
    cfMeta: null
  };
}

function decodeHtmlEntities(input) {
  if (!input) return '';
  return String(input)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_, num) => {
      const cp = Number(num);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    });
}

function stripHtmlTags(html) {
  if (!html) return '';
  const withBreaks = String(html)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h[1-6]|section|pre|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeHtmlEntities(withBreaks)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractPreText(preInnerHtml) {
  if (!preInnerHtml) return '';
  const raw = String(preInnerHtml)
    .replace(/<div\b[^>]*class="[^"]*test-example-line[^"]*"[^>]*>/gi, '')
    .replace(/<\/div>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeHtmlEntities(raw)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/^\n+/, '')
    .replace(/\n+$/, '\n')
    .trimEnd();
}

function sanitizeStatementHtml(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  return sanitizeHtml(rawHtml, {
    allowedTags: [
      'p', 'div', 'span', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li', 'pre', 'code', 'blockquote', 'strong', 'b', 'em', 'i',
      'u', 'sub', 'sup', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
      'img', 'a', 'var', 'section', 'article', 'dl', 'dt', 'dd', 'small', 'mark'
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      th: ['colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
      '*': ['class']
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesAppliedToAttributes: ['href', 'src'],
    disallowedTagsMode: 'discard',
    nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript', 'iframe', 'object', 'embed', 'svg']
  }).trim();
}

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'
]);

/**
 * Extract balanced HTML element starting from an opening tag match.
 * Returns { outerHtml, innerHtml, startIndex, endIndex } or null.
 */
function extractBalancedElement(html, openTagRegex, startFrom = 0) {
  const source = String(html || '');
  const re = new RegExp(openTagRegex.source, openTagRegex.flags.includes('g') ? openTagRegex.flags : `${openTagRegex.flags}g`);
  re.lastIndex = startFrom;
  const match = re.exec(source);
  if (!match) return null;

  const startIndex = match.index;
  const openTag = match[0];
  const tagNameMatch = openTag.match(/^<([a-zA-Z0-9-]+)/);
  if (!tagNameMatch) return null;
  const tagName = tagNameMatch[1].toLowerCase();
  const innerStart = startIndex + openTag.length;

  if (VOID_TAGS.has(tagName) || openTag.endsWith('/>')) {
    return { outerHtml: openTag, innerHtml: '', startIndex, endIndex: innerStart };
  }

  const tagScan = new RegExp(`<(\\/)?${tagName}\\b[^>]*>`, 'gi');
  tagScan.lastIndex = innerStart;
  let depth = 1;
  let scanMatch;
  while ((scanMatch = tagScan.exec(source)) !== null) {
    const isClosing = Boolean(scanMatch[1]);
    const isSelfClosing = !isClosing && scanMatch[0].endsWith('/>');
    if (isClosing) {
      depth -= 1;
      if (depth === 0) {
        const innerEnd = scanMatch.index;
        const endIndex = scanMatch.index + scanMatch[0].length;
        return {
          outerHtml: source.slice(startIndex, endIndex),
          innerHtml: source.slice(innerStart, innerEnd),
          startIndex,
          endIndex
        };
      }
    } else if (!isSelfClosing) {
      depth += 1;
    }
  }
  return {
    outerHtml: source.slice(startIndex),
    innerHtml: source.slice(innerStart),
    startIndex,
    endIndex: source.length
  };
}

function extractAllBalancedElements(html, openTagRegex) {
  const out = [];
  let cursor = 0;
  const source = String(html || '');
  while (cursor < source.length) {
    const found = extractBalancedElement(source, openTagRegex, cursor);
    if (!found) break;
    out.push(found);
    cursor = Math.max(found.endIndex, found.startIndex + 1);
  }
  return out;
}

function extractElementById(html, id) {
  const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return extractBalancedElement(html, new RegExp(`<([a-zA-Z0-9-]+)\\b[^>]*\\bid\\s*=\\s*["']${escaped}["'][^>]*>`, 'i'));
}

function extractElementByClass(html, className) {
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return extractBalancedElement(
    html,
    new RegExp(`<([a-zA-Z0-9-]+)\\b[^>]*\\bclass\\s*=\\s*["'][^"']*\\b${escaped}\\b[^"']*["'][^>]*>`, 'i')
  );
}

function extractAllElementsByClass(html, className) {
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return extractAllBalancedElements(
    html,
    new RegExp(`<([a-zA-Z0-9-]+)\\b[^>]*\\bclass\\s*=\\s*["'][^"']*\\b${escaped}\\b[^"']*["'][^>]*>`, 'gi')
  );
}

function isCloudflareOrAntiBot(status, bodyText) {
  if (status === 403 || status === 503) {
    return true;
  }
  const text = String(bodyText || '');
  if (!text) return false;
  return /cf-browser-verification|challenge-platform|just a moment\.\.\.|cf-turnstile|challenges\.cloudflare\.com\/turnstile|__cf_chl_|attention required!\s*\|\s*cloudflare/i.test(
    text
  );
}

async function readResponseTextBounded(res, maxBytes = MAX_RESPONSE_BYTES) {
  if (typeof res.text === 'function') {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      return Buffer.from(text, 'utf8').subarray(0, maxBytes).toString('utf8');
    }
    return text;
  }
  return '';
}

async function safeFetchOj(rawUrl, options = {}) {
  const fetcher = typeof options.fetcher === 'function' ? options.fetcher : globalThis.fetch;
  if (typeof fetcher !== 'function') {
    return { ok: false, status: 500, error: 'Môi trường Node.js không hỗ trợ fetch.' };
  }

  let currentUrl = rawUrl;
  const allowHttpForTest = Boolean(options.allowHttpForTest);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const validated = validateOjUrl(currentUrl, { allowHttpForTest });
    if (!validated.ok) {
      return validated;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs || FETCH_TIMEOUT_MS);
    let response;
    try {
      response = await fetcher(validated.url, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: options.accept || 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9,vi;q=0.8',
          'User-Agent': 'ChauCaoJudge-IDE/1.9 (Educational Problem Viewer)'
        }
      });
    } catch (err) {
      clearTimeout(timer);
      const isAbort = err && (err.name === 'AbortError' || /abort/i.test(String(err.message || '')));
      return {
        ok: false,
        status: isAbort ? 504 : 502,
        error: isAbort
          ? 'Hết thời gian chờ kết nối tới trang OJ (quá 12 giây).'
          : `Không thể kết nối tới trang OJ: ${err && err.message ? err.message : 'Lỗi mạng'}`
      };
    } finally {
      clearTimeout(timer);
    }

    const status = Number(response && response.status) || 0;
    if (status >= 300 && status < 400) {
      const locationHeader =
        response.headers && typeof response.headers.get === 'function'
          ? response.headers.get('location')
          : (response.headers && (response.headers.location || response.headers.Location)) || '';
      if (!locationHeader) {
        return { ok: false, status: 502, error: 'Máy chủ OJ chuyển hướng nhưng không trả về địa chỉ đích.' };
      }
      if (hop === MAX_REDIRECTS) {
        return { ok: false, status: 502, error: 'Quá nhiều lượt chuyển hướng từ trang OJ.' };
      }
      let nextUrl;
      try {
        nextUrl = new URL(locationHeader, validated.url).toString();
      } catch {
        return { ok: false, status: 403, error: 'Địa chỉ chuyển hướng không hợp lệ.' };
      }
      const nextValidation = validateOjUrl(nextUrl, { allowHttpForTest });
      if (!nextValidation.ok) {
        return {
          ok: false,
          status: 403,
          error: `Chuyển hướng bị chặn vì lý do bảo mật SSRF (${nextValidation.error}).`
        };
      }
      currentUrl = nextValidation.url;
      continue;
    }

    const bodyText = await readResponseTextBounded(response, MAX_RESPONSE_BYTES);
    const contentType =
      response.headers && typeof response.headers.get === 'function'
        ? String(response.headers.get('content-type') || '')
        : String((response.headers && (response.headers['content-type'] || response.headers['Content-Type'])) || '');

    return {
      ok: true,
      status,
      finalUrl: validated.url,
      contentType,
      bodyText
    };
  }

  return { ok: false, status: 502, error: 'Không thể tải trang OJ.' };
}

function parseTimeLimitMs(text, fallback = 1000) {
  const m = String(text || '').match(/(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|sec|seconds?)\b/i);
  if (!m) return fallback;
  const val = Number.parseFloat(m[1]);
  if (!Number.isFinite(val) || val <= 0) return fallback;
  const unit = m[2].toLowerCase();
  if (unit.startsWith('ms') || unit.startsWith('milli')) {
    return Math.max(100, Math.min(60000, Math.round(val)));
  }
  return Math.max(100, Math.min(60000, Math.round(val * 1000)));
}

function parseMemoryLimitMb(text, fallback = 256) {
  const m = String(text || '').match(/(\d+(?:\.\d+)?)\s*(gib|gb|mib|mb|megabytes?|kib|kb|kilobytes?)\b/i);
  if (!m) return fallback;
  const val = Number.parseFloat(m[1]);
  if (!Number.isFinite(val) || val <= 0) return fallback;
  const unit = m[2].toLowerCase();
  if (unit.startsWith('g')) return Math.max(16, Math.min(4096, Math.round(val * 1024)));
  if (unit.startsWith('k')) return Math.max(16, Math.min(4096, Math.round(val / 1024)));
  return Math.max(16, Math.min(4096, Math.round(val)));
}

function parseCodeforcesHtml(html, meta, finalUrl) {
  const stmtEl = extractElementByClass(html, 'problem-statement');
  const stmtSource = stmtEl ? stmtEl.innerHtml : html;

  const headerEl = extractElementByClass(stmtSource, 'header');
  const headerHtml = headerEl ? headerEl.innerHtml : '';
  const titleEl = extractElementByClass(headerHtml, 'title');
  const titleMatch = !titleEl && html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = (titleEl ? stripHtmlTags(titleEl.innerHtml) : (titleMatch ? stripHtmlTags(titleMatch[1]) : meta.code)) || meta.code;

  const tlEl = extractElementByClass(headerHtml, 'time-limit');
  const mlEl = extractElementByClass(headerHtml, 'memory-limit');
  const inFileEl = extractElementByClass(headerHtml, 'input-file');
  const outFileEl = extractElementByClass(headerHtml, 'output-file');

  const timeLimit = parseTimeLimitMs(tlEl ? stripHtmlTags(tlEl.innerHtml) : '', 2000);
  const memoryLimit = parseMemoryLimitMb(mlEl ? stripHtmlTags(mlEl.innerHtml) : '', 256);

  const cleanFileLabel = (el) => {
    if (!el) return '';
    const txt = stripHtmlTags(el.innerHtml).replace(/^(?:input|output)\s*/i, '').trim();
    if (!txt || /^standard\s+(?:input|output)$/i.test(txt)) return '';
    return txt;
  };
  const inputFile = cleanFileLabel(inFileEl) || undefined;
  const outputFile = cleanFileLabel(outFileEl) || undefined;

  const inputSpecEl = extractElementByClass(stmtSource, 'input-specification');
  const outputSpecEl = extractElementByClass(stmtSource, 'output-specification');
  const sampleTestsEl = extractElementByClass(stmtSource, 'sample-tests') || extractElementByClass(stmtSource, 'sample-test');
  const noteEl = extractElementByClass(stmtSource, 'note');

  const samples = [];
  if (sampleTestsEl) {
    const inputBlocks = extractAllElementsByClass(sampleTestsEl.innerHtml, 'input');
    const outputBlocks = extractAllElementsByClass(sampleTestsEl.innerHtml, 'output');
    const pairCount = Math.min(inputBlocks.length, outputBlocks.length);
    for (let i = 0; i < pairCount; i += 1) {
      const inPre = extractBalancedElement(inputBlocks[i].innerHtml, /<pre\b[^>]*>/i);
      const outPre = extractBalancedElement(outputBlocks[i].innerHtml, /<pre\b[^>]*>/i);
      if (inPre && outPre) {
        samples.push({
          input: extractPreText(inPre.innerHtml),
          output: extractPreText(outPre.innerHtml)
        });
      }
    }
  }

  // Extract main statement body (statement without header/input/output/samples/note)
  let bodyHtml = stmtSource;
  for (const el of [headerEl, inputSpecEl, outputSpecEl, sampleTestsEl, noteEl]) {
    if (el && el.outerHtml) {
      bodyHtml = bodyHtml.replace(el.outerHtml, '');
    }
  }

  const removeSpecTitle = (el) => {
    if (!el) return '';
    let inner = el.innerHtml;
    const titleDiv = extractElementByClass(inner, 'section-title');
    if (titleDiv) inner = inner.replace(titleDiv.outerHtml, '');
    return stripHtmlTags(inner);
  };

  const fullSanitized = sanitizeStatementHtml(
    `${bodyHtml}${noteEl ? `<div class="cf-note">${noteEl.innerHtml}</div>` : ''}`
  );

  return {
    source: 'web',
    platform: meta.platform,
    platformLabel: meta.platformLabel,
    url: finalUrl,
    submitUrl: meta.submitUrl,
    code: meta.code,
    title,
    group: meta.cfMeta ? `Codeforces Contest ${meta.cfMeta.contestId}` : 'Codeforces',
    timeLimit,
    memoryLimit,
    ...(inputFile ? { inputFile } : {}),
    ...(outputFile ? { outputFile } : {}),
    statementHtml: fullSanitized,
    description: stripHtmlTags(bodyHtml),
    inputDescription: removeSpecTitle(inputSpecEl) || undefined,
    outputDescription: removeSpecTitle(outputSpecEl) || undefined,
    samples,
    cfMeta: meta.cfMeta,
    importedAt: Date.now()
  };
}

function parseAtCoderHtml(html, meta, finalUrl) {
  const h2El = extractElementByClass(html, 'h2');
  const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = h2El ? stripHtmlTags(h2El.innerHtml) : (titleTagMatch ? stripHtmlTags(titleTagMatch[1]) : meta.code);
  const title = rawTitle.replace(/\s*Editorial\s*$/i, '').replace(/\s+/g, ' ').trim() || meta.code;

  const fullText = stripHtmlTags(html);
  const tlMatch = fullText.match(/Time\s*Limit\s*:\s*([^\n/]+)/i);
  const mlMatch = fullText.match(/Memory\s*Limit\s*:\s*([^\n/]+)/i);
  const timeLimit = parseTimeLimitMs(tlMatch ? tlMatch[1] : '', 2000);
  const memoryLimit = parseMemoryLimitMb(mlMatch ? mlMatch[1] : '', 1024);

  const taskStmtEl = extractElementById(html, 'task-statement');
  const taskHtml = taskStmtEl ? taskStmtEl.innerHtml : html;
  const langEnEl = extractElementByClass(taskHtml, 'lang-en');
  const chosenHtml = langEnEl ? langEnEl.innerHtml : taskHtml;

  const sections = extractAllBalancedElements(chosenHtml, /<section\b[^>]*>/gi);
  let descriptionParts = [];
  let statementHtmlParts = [];
  let constraints = '';
  let inputDescription = '';
  let outputDescription = '';
  const sampleInputs = new Map();
  const sampleOutputs = new Map();
  const seqInputs = [];
  const seqOutputs = [];

  for (const sec of sections) {
    const h3Match = sec.innerHtml.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
    const heading = h3Match ? stripHtmlTags(h3Match[1]).trim() : '';
    const withoutH3 = h3Match ? sec.innerHtml.replace(h3Match[0], '') : sec.innerHtml;

    const sampleInMatch = heading.match(/^Sample\s+Input\s*(\d*)/i);
    if (sampleInMatch) {
      const pre = extractBalancedElement(withoutH3, /<pre\b[^>]*>/i);
      const val = pre ? extractPreText(pre.innerHtml) : stripHtmlTags(withoutH3);
      if (sampleInMatch[1]) sampleInputs.set(sampleInMatch[1], val);
      else seqInputs.push(val);
      continue;
    }

    const sampleOutMatch = heading.match(/^Sample\s+Output\s*(\d*)/i);
    if (sampleOutMatch) {
      const pre = extractBalancedElement(withoutH3, /<pre\b[^>]*>/i);
      const val = pre ? extractPreText(pre.innerHtml) : stripHtmlTags(withoutH3);
      if (sampleOutMatch[1]) sampleOutputs.set(sampleOutMatch[1], val);
      else seqOutputs.push(val);
      continue;
    }

    if (/^Constraints$/i.test(heading)) {
      constraints = stripHtmlTags(withoutH3);
    } else if (/^Input$/i.test(heading)) {
      inputDescription = stripHtmlTags(withoutH3);
    } else if (/^Output$/i.test(heading)) {
      outputDescription = stripHtmlTags(withoutH3);
    } else {
      descriptionParts.push(stripHtmlTags(withoutH3));
      statementHtmlParts.push(sec.outerHtml);
    }
  }

  const samples = [];
  if (sampleInputs.size > 0) {
    const keys = Array.from(sampleInputs.keys()).sort((a, b) => Number(a) - Number(b));
    for (const k of keys) {
      if (sampleOutputs.has(k)) {
        samples.push({ input: sampleInputs.get(k), output: sampleOutputs.get(k) });
      }
    }
  } else {
    const count = Math.min(seqInputs.length, seqOutputs.length);
    for (let i = 0; i < count; i += 1) {
      samples.push({ input: seqInputs[i], output: seqOutputs[i] });
    }
  }

  const statementHtml = sanitizeStatementHtml(
    statementHtmlParts.length > 0 ? statementHtmlParts.join('\n') : chosenHtml
  );

  return {
    source: 'web',
    platform: 'atcoder',
    platformLabel: 'AtCoder',
    url: finalUrl,
    submitUrl: meta.submitUrl,
    code: meta.code,
    title,
    group: 'AtCoder',
    timeLimit,
    memoryLimit,
    statementHtml,
    description: descriptionParts.filter(Boolean).join('\n\n') || stripHtmlTags(statementHtml),
    ...(inputDescription ? { inputDescription } : {}),
    ...(outputDescription ? { outputDescription } : {}),
    ...(constraints ? { constraints } : {}),
    samples,
    cfMeta: null,
    importedAt: Date.now()
  };
}

function parseCsesHtml(html, meta, finalUrl) {
  const titleBlockEl = extractElementByClass(html, 'title-block');
  const h1Match = (titleBlockEl ? titleBlockEl.innerHtml : html).match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const title = (h1Match ? stripHtmlTags(h1Match[1]) : meta.code) || meta.code;

  const constraintsBarEl = extractElementByClass(html, 'task-constraints');
  const barText = constraintsBarEl ? stripHtmlTags(constraintsBarEl.innerHtml) : stripHtmlTags(html);
  const tlMatch = barText.match(/Time\s*limit\s*:\s*([^\n]+)/i);
  const mlMatch = barText.match(/Memory\s*limit\s*:\s*([^\n]+)/i);
  const timeLimit = parseTimeLimitMs(tlMatch ? tlMatch[1] : '', 1000);
  const memoryLimit = parseMemoryLimitMb(mlMatch ? mlMatch[1] : '', 512);

  const mdEl = extractElementByClass(html, 'md');
  const mdHtml = mdEl ? mdEl.innerHtml : html;

  // Split .md by <h1>/<h2> headings (Input, Output, Constraints, Example)
  const headingRe = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi;
  const headingMatches = [];
  let hm;
  while ((hm = headingRe.exec(mdHtml)) !== null) {
    headingMatches.push({
      heading: stripHtmlTags(hm[1]).trim(),
      index: hm.index,
      end: hm.index + hm[0].length
    });
  }

  let bodyHtml = headingMatches.length > 0 ? mdHtml.slice(0, headingMatches[0].index) : mdHtml;
  let inputDescription = '';
  let outputDescription = '';
  let constraints = '';
  const samples = [];

  for (let i = 0; i < headingMatches.length; i += 1) {
    const cur = headingMatches[i];
    const nextStart = i + 1 < headingMatches.length ? headingMatches[i + 1].index : mdHtml.length;
    const chunkHtml = mdHtml.slice(cur.end, nextStart);
    const lower = cur.heading.toLowerCase();

    if (lower === 'input') {
      inputDescription = stripHtmlTags(chunkHtml);
    } else if (lower === 'output') {
      outputDescription = stripHtmlTags(chunkHtml);
    } else if (lower === 'constraints') {
      constraints = stripHtmlTags(chunkHtml);
    } else if (lower.startsWith('example')) {
      const preBlocks = extractAllBalancedElements(chunkHtml, /<pre\b[^>]*>/gi);
      for (let p = 0; p + 1 < preBlocks.length; p += 2) {
        samples.push({
          input: extractPreText(preBlocks[p].innerHtml),
          output: extractPreText(preBlocks[p + 1].innerHtml)
        });
      }
    }
  }

  const statementHtml = sanitizeStatementHtml(bodyHtml || mdHtml);

  return {
    source: 'web',
    platform: 'cses',
    platformLabel: 'CSES',
    url: finalUrl,
    submitUrl: meta.submitUrl,
    code: meta.code,
    title,
    group: 'CSES Problem Set',
    timeLimit,
    memoryLimit,
    statementHtml,
    description: stripHtmlTags(bodyHtml || mdHtml),
    ...(inputDescription ? { inputDescription } : {}),
    ...(outputDescription ? { outputDescription } : {}),
    ...(constraints ? { constraints } : {}),
    samples,
    cfMeta: null,
    importedAt: Date.now()
  };
}

function extractSamplesFromMarkdownOrHtml(text) {
  const samples = [];
  const src = String(text || '');

  // First try HTML <pre> pairs if <pre> exists
  const preBlocks = extractAllBalancedElements(src, /<pre\b[^>]*>/gi);
  if (preBlocks.length >= 2) {
    for (let i = 0; i + 1 < preBlocks.length; i += 2) {
      samples.push({
        input: extractPreText(preBlocks[i].innerHtml),
        output: extractPreText(preBlocks[i + 1].innerHtml)
      });
    }
    return samples;
  }

  // Try Markdown fenced code blocks paired under Sample Input / Output or consecutive fences
  const fenceRe = /```[^\n]*\n([\s\S]*?)```/g;
  const fences = [];
  let fm;
  while ((fm = fenceRe.exec(src)) !== null) {
    fences.push(fm[1].replace(/\r\n/g, '\n').trimEnd());
  }
  if (fences.length >= 2) {
    for (let i = 0; i + 1 < fences.length; i += 2) {
      samples.push({ input: fences[i], output: fences[i + 1] });
    }
  }
  return samples;
}

function parseDmojApiJson(jsonObj, meta, finalUrl) {
  const data = (jsonObj && jsonObj.data && jsonObj.data.object) || (jsonObj && jsonObj.object) || jsonObj;
  if (!data || typeof data !== 'object' || (!data.name && !data.description && !data.code)) {
    return null;
  }

  const rawTl = Number(data.time_limit);
  const timeLimit = Number.isFinite(rawTl) && rawTl > 0 ? Math.max(100, Math.min(60000, Math.round(rawTl * 1000))) : 1000;
  const rawMl = Number(data.memory_limit);
  let memoryLimit = 256;
  if (Number.isFinite(rawMl) && rawMl > 0) {
    memoryLimit = rawMl > 4096 ? Math.max(16, Math.min(4096, Math.round(rawMl / 1024))) : Math.max(16, Math.min(4096, Math.round(rawMl)));
  }

  const descriptionRaw = typeof data.description === 'string' ? data.description : '';
  const hasHtmlTags = /<(?:p|div|pre|h[1-6]|ul|ol|table)\b/i.test(descriptionRaw);
  const statementHtml = hasHtmlTags ? sanitizeStatementHtml(descriptionRaw) : '';
  const samples = extractSamplesFromMarkdownOrHtml(descriptionRaw);

  return {
    source: 'web',
    platform: meta.platform,
    platformLabel: meta.platformLabel,
    url: finalUrl,
    submitUrl: meta.submitUrl,
    code: String(data.code || meta.code),
    title: String(data.name || meta.code),
    group: typeof data.group === 'string' && data.group.trim() ? data.group.trim() : meta.platformLabel,
    timeLimit,
    memoryLimit,
    ...(statementHtml ? { statementHtml } : {}),
    description: hasHtmlTags ? stripHtmlTags(descriptionRaw) : descriptionRaw.trim(),
    samples,
    cfMeta: null,
    importedAt: Date.now()
  };
}

function parseGenericOrDmojHtml(html, meta, finalUrl) {
  const titleEl = extractElementByClass(html, 'problem-title');
  const h2Match = html.match(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/i);
  const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title =
    (titleEl ? stripHtmlTags(titleEl.innerHtml) : '') ||
    (h2Match ? stripHtmlTags(h2Match[1]) : '') ||
    (titleTagMatch ? stripHtmlTags(titleTagMatch[1]) : '') ||
    meta.code;

  const contentEl =
    extractElementByClass(html, 'content-description') ||
    extractElementByClass(html, 'problem-description') ||
    extractElementByClass(html, 'problembody') ||
    extractElementById(html, 'problem-body');
  const contentHtml = contentEl ? contentEl.innerHtml : html;

  const pageText = stripHtmlTags(html);
  const tlMatch = pageText.match(/(?:Time\s*limit|Giới\s*hạn\s*thời\s*gian)\s*[:：]?\s*([^\n|]+)/i);
  const mlMatch = pageText.match(/(?:Memory\s*limit|Giới\s*hạn\s*bộ\s*nhớ)\s*[:：]?\s*([^\n|]+)/i);
  const timeLimit = parseTimeLimitMs(tlMatch ? tlMatch[1] : '', 1000);
  const memoryLimit = parseMemoryLimitMb(mlMatch ? mlMatch[1] : '', 256);

  const samples = extractSamplesFromMarkdownOrHtml(contentHtml);
  const statementHtml = sanitizeStatementHtml(contentHtml);

  return {
    source: 'web',
    platform: meta.platform,
    platformLabel: meta.platformLabel,
    url: finalUrl,
    submitUrl: meta.submitUrl,
    code: meta.code,
    title: title.trim() || meta.code,
    group: meta.platformLabel,
    timeLimit,
    memoryLimit,
    statementHtml,
    description: stripHtmlTags(contentHtml),
    samples,
    cfMeta: meta.cfMeta,
    importedAt: Date.now()
  };
}

function normalizeCompanionPayload(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    if (Buffer.byteLength(raw, 'utf8') > 512 * 1024) {
      return { ok: false, status: 400, error: 'Dữ liệu JSON Competitive Companion vượt quá giới hạn 512KB.' };
    }
    try {
      obj = JSON.parse(raw);
    } catch {
      return { ok: false, status: 400, error: 'Dữ liệu JSON Competitive Companion không hợp lệ.' };
    }
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, status: 400, error: 'Payload Competitive Companion phải là đối tượng JSON hợp lệ.' };
  }

  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!name) {
    return { ok: false, status: 400, error: 'Thiếu trường "name" trong JSON Competitive Companion.' };
  }

  let safeUrl = '';
  if (typeof obj.url === 'string' && obj.url.trim()) {
    try {
      const parsed = new URL(obj.url.trim());
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        safeUrl = parsed.toString();
      }
    } catch {
      // ignore invalid url
    }
  }

  const meta = safeUrl
    ? deriveSubmitUrlAndMeta(safeUrl)
    : {
        platform: 'other',
        platformLabel: typeof obj.group === 'string' && obj.group.trim() ? obj.group.trim().slice(0, 48) : 'Web OJ',
        submitUrl: '',
        code: name.replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 32) || 'WEB_PROBLEM',
        cfMeta: null
      };

  const rawTl = Number(obj.timeLimit);
  const timeLimit = Number.isFinite(rawTl) && rawTl > 0 ? Math.max(100, Math.min(60000, Math.round(rawTl))) : 1000;
  const rawMl = Number(obj.memoryLimit);
  const memoryLimit = Number.isFinite(rawMl) && rawMl > 0 ? Math.max(16, Math.min(4096, Math.round(rawMl))) : 256;

  const inputFile =
    obj.input && typeof obj.input === 'object' && obj.input.type === 'file' && typeof obj.input.fileName === 'string'
      ? obj.input.fileName.trim()
      : undefined;
  const outputFile =
    obj.output && typeof obj.output === 'object' && obj.output.type === 'file' && typeof obj.output.fileName === 'string'
      ? obj.output.fileName.trim()
      : undefined;

  const rawTests = Array.isArray(obj.tests) ? obj.tests : [];
  const samples = rawTests
    .slice(0, 50)
    .filter((t) => t && typeof t === 'object')
    .map((t) => ({
      input: String(t.input ?? '').replace(/\r\n/g, '\n'),
      output: String(t.output ?? '').replace(/\r\n/g, '\n')
    }));

  const group = typeof obj.group === 'string' && obj.group.trim() ? obj.group.trim() : meta.platformLabel;
  const description =
    typeof obj.description === 'string' && obj.description.trim()
      ? obj.description.trim()
      : `Đã nhập đề "${name}" từ Competitive Companion (${group}) với ${samples.length} test mẫu.`;

  return {
    ok: true,
    problem: {
      source: 'web',
      platform: meta.platform,
      platformLabel: meta.platformLabel,
      url: safeUrl,
      submitUrl: meta.submitUrl || safeUrl,
      code: meta.code,
      title: name,
      group,
      timeLimit,
      memoryLimit,
      ...(inputFile ? { inputFile } : {}),
      ...(outputFile ? { outputFile } : {}),
      description,
      samples,
      cfMeta: meta.cfMeta,
      importedAt: Date.now()
    }
  };
}

async function importWebProblem(rawUrl, options = {}) {
  const validated = validateOjUrl(rawUrl, options);
  if (!validated.ok) {
    return validated;
  }

  const meta = deriveSubmitUrlAndMeta(validated.url);
  const makeAntiBotResponse = () => ({
    ok: false,
    blockedByAntiBot: true,
    platform: meta.platform,
    platformLabel: meta.platformLabel,
    url: validated.url,
    submitUrl: meta.submitUrl,
    cfMeta: meta.cfMeta,
    code: meta.code,
    message: ANTI_BOT_MESSAGE
  });

  // 1. VNOJ / LQDOJ / DMOJ: try official public DMOJ v2 JSON API first
  if ((meta.platform === 'vnoj' || meta.platform === 'lqdoj' || meta.platform === 'dmoj') && meta.code) {
    const apiUrl = `${validated.parsed.origin}/api/v2/problem/${encodeURIComponent(meta.code)}`;
    const apiRes = await safeFetchOj(apiUrl, {
      ...options,
      accept: 'application/json,text/plain;q=0.5'
    });
    if (apiRes.ok) {
      if (apiRes.status === 200 && !isCloudflareOrAntiBot(apiRes.status, apiRes.bodyText)) {
        try {
          const parsedJson = JSON.parse(apiRes.bodyText);
          const problem = parseDmojApiJson(parsedJson, meta, validated.url);
          if (problem) {
            return { ok: true, problem };
          }
        } catch {
          // fall through to HTML fetch
        }
      }
    } else if (apiRes.status === 403) {
      return apiRes;
    }
  }

  // 2. Fetch HTML page with strict SSRF redirect validation
  const pageRes = await safeFetchOj(validated.url, options);
  if (!pageRes.ok) {
    return pageRes;
  }

  if (isCloudflareOrAntiBot(pageRes.status, pageRes.bodyText)) {
    return makeAntiBotResponse();
  }

  if (pageRes.status < 200 || pageRes.status >= 300) {
    return {
      ok: false,
      status: pageRes.status === 404 ? 404 : 502,
      error: pageRes.status === 404
        ? 'Không tìm thấy bài tập tại đường dẫn này (404).'
        : `Trang OJ trả về mã lỗi HTTP ${pageRes.status}.`
    };
  }

  const finalMeta = deriveSubmitUrlAndMeta(pageRes.finalUrl || validated.url);
  let problem;
  if (finalMeta.platform === 'codeforces') {
    problem = parseCodeforcesHtml(pageRes.bodyText, finalMeta, pageRes.finalUrl || validated.url);
  } else if (finalMeta.platform === 'atcoder') {
    problem = parseAtCoderHtml(pageRes.bodyText, finalMeta, pageRes.finalUrl || validated.url);
  } else if (finalMeta.platform === 'cses') {
    problem = parseCsesHtml(pageRes.bodyText, finalMeta, pageRes.finalUrl || validated.url);
  } else {
    problem = parseGenericOrDmojHtml(pageRes.bodyText, finalMeta, pageRes.finalUrl || validated.url);
  }

  return { ok: true, problem };
}

async function fetchCodeforcesLatestVerdict({ handle, contestId, index } = {}, options = {}) {
  const cleanHandle = typeof handle === 'string' ? handle.trim() : '';
  const cleanContestId = String(contestId ?? '').trim();
  const cleanIndex = typeof index === 'string' ? index.trim().toUpperCase() : '';

  if (!/^[A-Za-z0-9._-]{1,32}$/.test(cleanHandle)) {
    return { ok: false, status: 400, error: 'Handle Codeforces không hợp lệ (chỉ gồm chữ, số, ., _, -, tối đa 32 ký tự).' };
  }
  if (!/^\d{1,6}$/.test(cleanContestId)) {
    return { ok: false, status: 400, error: 'Mã contest Codeforces (contestId) không hợp lệ.' };
  }
  if (!/^[A-Za-z0-9]{1,4}$/.test(cleanIndex)) {
    return { ok: false, status: 400, error: 'Chỉ số bài Codeforces (index) không hợp lệ.' };
  }

  const cacheKey = `${cleanHandle.toLowerCase()}|${cleanContestId}|${cleanIndex}`;
  const now = Date.now();
  if (!options.skipCache) {
    const cached = cfVerdictCache.get(cacheKey);
    if (cached && now - cached.ts < CF_CACHE_TTL_MS) {
      return cached.value;
    }
  }

  const apiUrl = `https://codeforces.com/api/user.status?handle=${encodeURIComponent(cleanHandle)}&from=1&count=10`;
  const res = await safeFetchOj(apiUrl, {
    ...options,
    accept: 'application/json',
    timeoutMs: options.timeoutMs || 10000
  });

  if (!res.ok) {
    return res;
  }

  if (isCloudflareOrAntiBot(res.status, res.bodyText)) {
    return {
      ok: false,
      status: 503,
      blockedByAntiBot: true,
      error: 'Codeforces API đang tạm chặn hoặc quá tải, vui lòng thử lại sau vài giây.'
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(res.bodyText);
  } catch {
    return { ok: false, status: 502, error: 'Phản hồi từ Codeforces API không đúng định dạng JSON.' };
  }

  if (!parsed || parsed.status !== 'OK' || !Array.isArray(parsed.result)) {
    const comment = parsed && typeof parsed.comment === 'string' ? parsed.comment : 'Không tìm thấy dữ liệu trên Codeforces.';
    return { ok: false, status: 400, error: comment };
  }

  const submitUrl = `https://codeforces.com/problemset/submit/${cleanContestId}/${encodeURIComponent(cleanIndex)}`;
  const matched = parsed.result.find((sub) => {
    if (!sub || !sub.problem) return false;
    const subContest = String(sub.contestId ?? sub.problem.contestId ?? '');
    const subIndex = String(sub.problem.index ?? '').toUpperCase();
    return subContest === cleanContestId && subIndex === cleanIndex;
  });

  const value = matched
    ? {
        ok: true,
        found: true,
        submissionId: matched.id ?? null,
        verdict: matched.verdict || 'TESTING',
        passedTestCount: Number(matched.passedTestCount) || 0,
        timeConsumedMillis: Number(matched.timeConsumedMillis) || 0,
        memoryConsumedBytes: Number(matched.memoryConsumedBytes) || 0,
        creationTimeSeconds: Number(matched.creationTimeSeconds) || 0,
        programmingLanguage: String(matched.programmingLanguage || ''),
        submitUrl
      }
    : {
        ok: true,
        found: false,
        submissionId: null,
        verdict: null,
        passedTestCount: 0,
        timeConsumedMillis: 0,
        memoryConsumedBytes: 0,
        creationTimeSeconds: 0,
        programmingLanguage: '',
        submitUrl
      };

  if (cfVerdictCache.size >= MAX_CF_CACHE_ENTRIES) {
    cfVerdictCache.clear();
  }
  cfVerdictCache.set(cacheKey, { ts: now, value });
  return value;
}

module.exports = {
  ALLOWED_OJ_HOSTS,
  validateOjUrl,
  deriveSubmitUrlAndMeta,
  normalizeCompanionPayload,
  importWebProblem,
  fetchCodeforcesLatestVerdict,
  sanitizeStatementHtml,
  _clearCfVerdictCache
};
