'use strict';

/**
 * Pure-Node Unicode, Word Symbol/PUA, TCVN3 (.VnTime), and VNI-Windows (VNI-Times)
 * text normalizer for Vietnamese competitive-programming exam statements.
 */

const SYMBOL_BYTE_MAP = Object.freeze({
  0x20: ' ',
  0x22: '∀',
  0x24: '∃',
  0x27: '∋',
  0x2A: '*',
  0x2B: '+',
  0x2D: '-',
  0x2F: '/',
  0x3C: '<',
  0x3D: '=',
  0x3E: '>',
  0x40: '≅',
  // Uppercase Greek
  0x41: 'Α',
  0x42: 'Β',
  0x43: 'Χ',
  0x44: 'Δ',
  0x45: 'Ε',
  0x46: 'Φ',
  0x47: 'Γ',
  0x48: 'Η',
  0x49: 'Ι',
  0x4B: 'Κ',
  0x4C: 'Λ',
  0x4D: 'Μ',
  0x4E: 'Ν',
  0x4F: 'Ο',
  0x50: 'Π',
  0x51: 'Θ',
  0x52: 'Ρ',
  0x53: 'Σ',
  0x54: 'Τ',
  0x55: 'Υ',
  0x57: 'Ω',
  0x58: 'Ξ',
  0x59: 'Ψ',
  0x5A: 'Ζ',
  0x5C: '∴',
  0x5E: '⊥',
  // Lowercase Greek
  0x61: 'α',
  0x62: 'β',
  0x63: 'χ',
  0x64: 'δ',
  0x65: 'ε',
  0x66: 'φ',
  0x67: 'γ',
  0x68: 'η',
  0x69: 'ι',
  0x6A: 'ϕ',
  0x6B: 'κ',
  0x6C: 'λ',
  0x6D: 'μ',
  0x6E: 'ν',
  0x6F: 'ο',
  0x70: 'π',
  0x71: 'θ',
  0x72: 'ρ',
  0x73: 'σ',
  0x74: 'τ',
  0x75: 'υ',
  0x76: 'ϖ',
  0x77: 'ω',
  0x78: 'ξ',
  0x79: 'ψ',
  0x7A: 'ζ',
  0x7E: '∼',
  // Math operators, relations, arrows, set theory
  0xA3: '≤',
  0xA4: '/',
  0xA5: '∞',
  0xA6: 'ƒ',
  0xAB: '↔',
  0xAC: '←',
  0xAD: '↑',
  0xAE: '→',
  0xAF: '↓',
  0xB0: '°',
  0xB1: '±',
  0xB2: '″',
  0xB3: '≥',
  0xB4: '×',
  0xB5: '∝',
  0xB6: '∂',
  0xB7: '•',
  0xB8: '÷',
  0xB9: '≠',
  0xBA: '≡',
  0xBB: '≈',
  0xBC: '…',
  0xC0: 'ℵ',
  0xC4: '⊗',
  0xC5: '⊕',
  0xC6: '∅',
  0xC7: '∩',
  0xC8: '∪',
  0xC9: '⊃',
  0xCA: '⊇',
  0xCB: '⊄',
  0xCC: '⊂',
  0xCD: '⊆',
  0xCE: '∈',
  0xCF: '∉',
  0xD0: '∠',
  0xD1: '∇',
  0xD5: '∏',
  0xD6: '√',
  0xD7: '·',
  0xD8: '¬',
  0xD9: '∧',
  0xDA: '∨',
  0xDB: '⇔',
  0xDC: '⇐',
  0xDD: '⇑',
  0xDE: '⇒',
  0xDF: '⇓',
  0xE1: '⟨',
  0xE5: '∑',
  0xF1: '⟩',
  0xF2: '∫'
});

const WINGDINGS_BYTE_MAP = Object.freeze({
  0x6C: '•',
  0x6E: '•',
  0x70: '•',
  0x71: '•',
  0x75: '•',
  0x76: '•',
  0x77: '•',
  0x9F: '•',
  0xA7: '•',
  0xA8: '•',
  0xB7: '•',
  0xD8: '→',
  0xDF: '←',
  0xE0: '→',
  0xE8: '→',
  0xF0: '→',
  0xFB: '✗',
  0xFC: '✓'
});

const PUA_BULLET_BYTES = new Set([0x6C, 0x6E, 0x70, 0x71, 0x75, 0x76, 0x77, 0x9F, 0xA7, 0xA8, 0xB7]);

// Standard TCVN3 (ABC / .VnTime / .VnArial) character mapping to Unicode NFC
const TCVN3_CHAR_MAP = Object.freeze({
  '\u00A1': 'Ă',
  '\u00A2': 'Â',
  '\u00A3': 'Ê',
  '\u00A4': 'Ô',
  '\u00A5': 'Ơ',
  '\u00A6': 'Ư',
  '\u00A7': 'Đ',
  '\u00A8': 'ă',
  '\u00A9': 'â',
  '\u00AA': 'ê',
  '\u00AB': 'ô',
  '\u00AC': 'ơ',
  '\u00AD': 'ư',
  '\u00AE': 'đ',
  '\u00B5': 'à',
  '\u00B6': 'ả',
  '\u00B7': 'ã',
  '\u00B8': 'á',
  '\u00B9': 'ạ',
  '\u00BB': 'ằ',
  '\u00BC': 'ẳ',
  '\u00BD': 'ẵ',
  '\u00BE': 'ắ',
  '\u00C6': 'ặ',
  '\u00C7': 'ầ',
  '\u00C8': 'ẩ',
  '\u00C9': 'ẫ',
  '\u00CA': 'ấ',
  '\u00CB': 'ậ',
  '\u00CC': 'è',
  '\u00CE': 'ẻ',
  '\u00CF': 'ẽ',
  '\u00D0': 'é',
  '\u00D1': 'ẹ',
  '\u00D2': 'ề',
  '\u00D3': 'ể',
  '\u00D4': 'ễ',
  '\u00D5': 'ế',
  '\u00D6': 'ệ',
  '\u00D7': 'ì',
  '\u00D8': 'ỉ',
  '\u00DC': 'ĩ',
  '\u00DD': 'í',
  '\u00DE': 'ị',
  '\u00DF': 'ò',
  '\u00E1': 'ỏ',
  '\u00E2': 'õ',
  '\u00E3': 'ó',
  '\u00E4': 'ọ',
  '\u00E5': 'ồ',
  '\u00E6': 'ổ',
  '\u00E7': 'ỗ',
  '\u00E8': 'ố',
  '\u00E9': 'ộ',
  '\u00EA': 'ờ',
  '\u00EB': 'ở',
  '\u00EC': 'ỡ',
  '\u00ED': 'ớ',
  '\u00EE': 'ợ',
  '\u00EF': 'ù',
  '\u00F1': 'ủ',
  '\u00F2': 'ũ',
  '\u00F3': 'ú',
  '\u00F4': 'ụ',
  '\u00F5': 'ừ',
  '\u00F6': 'ử',
  '\u00F7': 'ữ',
  '\u00F8': 'ứ',
  '\u00F9': 'ự',
  '\u00FA': 'ỳ',
  '\u00FB': 'ỷ',
  '\u00FC': 'ỹ',
  '\u00FD': 'ý',
  '\u00FE': 'ỵ'
});

// VNI-Windows 2-character sequences (checked before 1-character table)
const VNI_TWO_CHAR_MAP = Object.freeze({
  // Lowercase a / ă / â
  'aù': 'á', 'aø': 'à', 'aû': 'ả', 'aõ': 'ã', 'aï': 'ạ',
  'aê': 'ă', 'aé': 'ắ', 'aè': 'ằ', 'aú': 'ẳ', 'aü': 'ẵ', 'aë': 'ặ',
  'aâ': 'â', 'aá': 'ấ', 'aà': 'ầ', 'aå': 'ẩ', 'aã': 'ẫ', 'aä': 'ậ',
  // Uppercase A / Ă / Â
  'AÙ': 'Á', 'AØ': 'À', 'AÛ': 'Ả', 'AÕ': 'Ã', 'AÏ': 'Ạ',
  'AÊ': 'Ă', 'AÉ': 'Ắ', 'AÈ': 'Ằ', 'AÚ': 'Ẳ', 'AÜ': 'Ẵ', 'AË': 'Ặ',
  'AÂ': 'Â', 'AÁ': 'Ấ', 'AÀ': 'Ầ', 'AÅ': 'Ẩ', 'AÃ': 'Ẫ', 'AÄ': 'Ậ',
  // Lowercase e / ê
  'eù': 'é', 'eø': 'è', 'eû': 'ẻ', 'eõ': 'ẽ', 'eï': 'ẹ',
  'eâ': 'ê', 'eá': 'ế', 'eà': 'ề', 'eå': 'ể', 'eã': 'ễ', 'eä': 'ệ',
  // Uppercase E / Ê
  'EÙ': 'É', 'EØ': 'È', 'EÛ': 'Ẻ', 'EÕ': 'Ẽ', 'EÏ': 'Ẹ',
  'EÂ': 'Ê', 'EÁ': 'Ế', 'EÀ': 'Ề', 'EÅ': 'Ể', 'EÃ': 'Ễ', 'EÄ': 'Ệ',
  // Lowercase o / ô / ơ
  'où': 'ó', 'oø': 'ò', 'oû': 'ỏ', 'oõ': 'õ', 'oï': 'ọ',
  'oâ': 'ô', 'oá': 'ố', 'oà': 'ồ', 'oå': 'ổ', 'oã': 'ỗ', 'oä': 'ộ',
  'ôù': 'ớ', 'ôø': 'ờ', 'ôû': 'ở', 'ôõ': 'ỡ', 'ôï': 'ợ',
  // Uppercase O / Ô / Ơ
  'OÙ': 'Ó', 'OØ': 'Ò', 'OÛ': 'Ỏ', 'OÕ': 'Õ', 'OÏ': 'Ọ',
  'OÂ': 'Ô', 'OÁ': 'Ố', 'OÀ': 'Ồ', 'OÅ': 'Ổ', 'OÃ': 'Ỗ', 'OÄ': 'Ộ',
  'ÔÙ': 'Ớ', 'ÔØ': 'Ờ', 'ÔÛ': 'Ở', 'ÔÕ': 'Ỡ', 'ÔÏ': 'Ợ',
  // Lowercase u / ư
  'uù': 'ú', 'uø': 'ù', 'uû': 'ủ', 'uõ': 'ũ', 'uï': 'ụ',
  'öù': 'ứ', 'öø': 'ừ', 'öû': 'ử', 'öõ': 'ữ', 'öï': 'ự',
  // Uppercase U / Ư
  'UÙ': 'Ú', 'UØ': 'Ù', 'UÛ': 'Ủ', 'UÕ': 'Ũ', 'UÏ': 'Ụ',
  'ÖÙ': 'Ứ', 'ÖØ': 'Ừ', 'ÖÛ': 'Ử', 'ÖÕ': 'Ữ', 'ÖÏ': 'Ự',
  // Lowercase / Uppercase y
  'yù': 'ý', 'yø': 'ỳ', 'yû': 'ỷ', 'yõ': 'ỹ', 'yï': 'ỵ',
  'YÙ': 'Ý', 'YØ': 'Ỳ', 'YÛ': 'Ỷ', 'YÕ': 'Ỹ', 'YÏ': 'Ỵ'
});

// VNI-Windows 1-character mappings
const VNI_ONE_CHAR_MAP = Object.freeze({
  'ô': 'ơ',
  'Ô': 'Ơ',
  'ö': 'ư',
  'Ö': 'Ư',
  'ñ': 'đ',
  'Ñ': 'Đ',
  'í': 'í',
  'ì': 'ì',
  'æ': 'ỉ',
  'ó': 'ĩ',
  'ò': 'ị',
  'Í': 'Í',
  'Ì': 'Ì',
  'Æ': 'Ỉ',
  'Ó': 'Ĩ',
  'Ò': 'Ị',
  'î': 'ỵ',
  'Î': 'Ỵ'
});

function isSymbolFont(fontName) {
  if (!fontName || typeof fontName !== 'string') return false;
  return /^(?:symbol|wingdings(?:\s*[23])?|webdings|mt\s*extra|euclid\s*symbol|math\s*symbol)$/i.test(fontName.trim());
}

function isTcvn3Font(fontName) {
  if (!fontName || typeof fontName !== 'string') return false;
  const f = fontName.trim();
  return /^\.vn/i.test(f) || /^tcvn/i.test(f);
}

function isVniFont(fontName) {
  if (!fontName || typeof fontName !== 'string') return false;
  return /^vni[-\s_]/i.test(fontName.trim());
}

/**
 * Decode a single Word <w:sym w:char="..." w:font="..."/> code, numeric codepoint,
 * or Symbol/Wingdings character to clean Unicode.
 */
function decodeWordSymbolChar(codeOrChar, fontName = 'Symbol') {
  if (codeOrChar === null || codeOrChar === undefined || codeOrChar === '') return '';
  let code = NaN;

  if (typeof codeOrChar === 'number') {
    code = codeOrChar;
  } else if (typeof codeOrChar === 'string') {
    const trimmed = codeOrChar.trim();
    if (/^0x[0-9a-f]+$/i.test(trimmed)) {
      code = parseInt(trimmed, 16);
    } else if (/^[0-9a-f]{2,4}$/i.test(trimmed) && (trimmed.length >= 2)) {
      code = parseInt(trimmed, 16);
    } else if (codeOrChar.length > 0) {
      code = codeOrChar.codePointAt(0);
    }
  }

  if (!Number.isFinite(code)) return '';
  const lowByte = (code >= 0xF000 && code <= 0xF0FF) ? (code & 0xFF) : code;
  const isWingdings = typeof fontName === 'string' && /wingdings|webdings/i.test(fontName);

  if (isWingdings) {
    if (WINGDINGS_BYTE_MAP[lowByte] !== undefined) return WINGDINGS_BYTE_MAP[lowByte];
    if (SYMBOL_BYTE_MAP[lowByte] !== undefined) return SYMBOL_BYTE_MAP[lowByte];
    return PUA_BULLET_BYTES.has(lowByte) ? '•' : ' ';
  }

  if (SYMBOL_BYTE_MAP[lowByte] !== undefined) {
    return SYMBOL_BYTE_MAP[lowByte];
  }

  if (code >= 0xF000 && code <= 0xF0FF) {
    if (WINGDINGS_BYTE_MAP[lowByte] !== undefined) return WINGDINGS_BYTE_MAP[lowByte];
    return PUA_BULLET_BYTES.has(lowByte) ? '•' : ' ';
  }

  // Keep safe printable ASCII punctuation/digits untouched when a Symbol run mixes digits
  if (code >= 0x20 && code <= 0x7E) {
    return String.fromCodePoint(code);
  }

  return '';
}

/**
 * Decode an entire text run styled with a Symbol / Wingdings font.
 */
function decodeSymbolFontRun(str, fontName = 'Symbol') {
  if (!str || typeof str !== 'string') return '';
  let out = '';
  for (const ch of str) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x30 && cp <= 0x39) {
      out += ch;
    } else if (cp === 0x20 || cp === 0x09 || cp === 0x0A || cp === 0x0D) {
      out += ch;
    } else {
      const mapped = decodeWordSymbolChar(cp, fontName);
      out += mapped || ch;
    }
  }
  return out;
}

/**
 * Scan any string for Word Private Use Area glyphs (U+F000–U+F0FF) and map
 * every known Symbol/Wingdings glyph to clean Unicode (zero tofu boxes).
 */
function decodeWordSymbolPua(str) {
  if (!str || typeof str !== 'string') return '';
  if (!/[\uF000-\uF0FF]/.test(str)) return str;
  return str.replace(/[\uF000-\uF0FF]/g, (ch) => {
    const cp = ch.codePointAt(0);
    const lowByte = cp & 0xFF;
    if (SYMBOL_BYTE_MAP[lowByte] !== undefined) return SYMBOL_BYTE_MAP[lowByte];
    if (WINGDINGS_BYTE_MAP[lowByte] !== undefined) return WINGDINGS_BYTE_MAP[lowByte];
    return PUA_BULLET_BYTES.has(lowByte) ? '•' : ' ';
  });
}

/**
 * Convert TCVN3 (.VnTime, .VnArial, .VnTimeH, etc.) text to Unicode NFC.
 */
function tcvn3ToUnicode(str, fontName = '') {
  if (!str || typeof str !== 'string') return '';
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    out += TCVN3_CHAR_MAP[ch] !== undefined ? TCVN3_CHAR_MAP[ch] : ch;
  }
  const normalized = out.normalize('NFC');
  // Uppercase-only TCVN3 fonts such as .VnTimeH / .VnArialH render all characters as uppercase
  if (typeof fontName === 'string' && /^\.vn.*h$/i.test(fontName.trim())) {
    return normalized.toLocaleUpperCase('vi-VN');
  }
  return normalized;
}

/**
 * Convert VNI-Windows (VNI-Times, VNI-Helve, etc.) 2-char and 1-char sequences to Unicode NFC.
 */
function vniToUnicode(str) {
  if (!str || typeof str !== 'string') return '';
  let out = '';
  let i = 0;
  while (i < str.length) {
    if (i + 1 < str.length) {
      const pair = str[i] + str[i + 1];
      if (VNI_TWO_CHAR_MAP[pair] !== undefined) {
        out += VNI_TWO_CHAR_MAP[pair];
        i += 2;
        continue;
      }
    }
    const ch = str[i];
    if (VNI_ONE_CHAR_MAP[ch] !== undefined) {
      out += VNI_ONE_CHAR_MAP[ch];
    } else {
      out += ch;
    }
    i += 1;
  }
  return out.normalize('NFC');
}

/**
 * Master exam text normalizer:
 * - Decodes Word PUA symbols (U+F000–U+F0FF)
 * - Expands PDF ligatures (ﬁ ﬂ ﬀ ﬃ ﬄ ﬅ ﬆ)
 * - Replaces non-breaking spaces (\u00A0) with regular spaces
 * - Strips control characters, soft hyphens, zero-width spaces, BOM, replacement chars
 * - Normalizes line endings to \n and Unicode to NFC
 */
function stripControlAndInvisibleChars(str) {
  let result = '';
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    // Keep \t (0x09) and \n (0x0A); strip C0 controls, DEL, soft hyphen, ZWSP, BOM, replacement char
    if (
      (code <= 0x08) ||
      code === 0x0B ||
      code === 0x0C ||
      (code >= 0x0E && code <= 0x1F) ||
      code === 0x7F ||
      code === 0x00AD ||
      code === 0x200B ||
      code === 0xFEFF ||
      code === 0xFFFD
    ) {
      continue;
    }
    result += str[i];
  }
  return result;
}

function normalizeExamText(str) {
  if (!str || typeof str !== 'string') return '';
  let out = decodeWordSymbolPua(str);
  out = out
    .replace(/\uFB00/g, 'ff')
    .replace(/\uFB01/g, 'fi')
    .replace(/\uFB02/g, 'fl')
    .replace(/\uFB03/g, 'ffi')
    .replace(/\uFB04/g, 'ffl')
    .replace(/\uFB05/g, 'st')
    .replace(/\uFB06/g, 'st')
    .replace(/\u00A0/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
  out = stripControlAndInvisibleChars(out);
  return out.normalize('NFC');
}

module.exports = {
  SYMBOL_BYTE_MAP,
  WINGDINGS_BYTE_MAP,
  isSymbolFont,
  isTcvn3Font,
  isVniFont,
  decodeWordSymbolChar,
  decodeSymbolFontRun,
  decodeWordSymbolPua,
  tcvn3ToUnicode,
  vniToUnicode,
  normalizeExamText
};
