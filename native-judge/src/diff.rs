use napi_derive::napi;
use std::fs::{self, File};
use std::io::{self, BufRead, BufReader, Cursor, Read};
use std::path::Path;

#[napi(object)]
#[derive(Clone, Debug)]
pub struct DiffLineItem {
    #[napi(js_name = "type")]
    pub item_type: String, // "equal" | "modified" | "removed" | "added"
    pub line_no: u32,
    pub content: String,
    pub expected_content: Option<String>,
}

#[napi(object)]
#[derive(Clone, Debug)]
pub struct DiffPreviewResult {
    pub diff: Vec<DiffLineItem>,
    pub truncated: bool,
    pub total_diff_count: u32,
    pub actual_snippet: String,
    pub expected_snippet: String,
}

pub struct TokenIterator<R> {
    reader: BufReader<R>,
    line_buf: String,
    tokens: Vec<String>,
    token_idx: usize,
    eof: bool,
}

impl<R: Read> TokenIterator<R> {
    pub fn new(reader: R) -> Self {
        Self {
            reader: BufReader::with_capacity(64 * 1024, reader),
            line_buf: String::with_capacity(4096),
            tokens: Vec::new(),
            token_idx: 0,
            eof: false,
        }
    }
}

impl<R: Read> Iterator for TokenIterator<R> {
    type Item = io::Result<String>;

    fn next(&mut self) -> Option<Self::Item> {
        loop {
            if self.token_idx < self.tokens.len() {
                let token = std::mem::take(&mut self.tokens[self.token_idx]);
                self.token_idx += 1;
                return Some(Ok(token));
            }

            if self.eof {
                return None;
            }

            self.line_buf.clear();
            self.tokens.clear();
            self.token_idx = 0;

            match self.reader.read_line(&mut self.line_buf) {
                Ok(0) => {
                    self.eof = true;
                    if self.tokens.is_empty() {
                        return None;
                    }
                }
                Ok(_) => {
                    for part in self.line_buf.split_ascii_whitespace() {
                        self.tokens.push(part.to_string());
                    }
                }
                Err(err) => return Some(Err(err)),
            }
        }
    }
}

pub fn compare_readers<R1: Read, R2: Read>(r1: R1, r2: R2) -> bool {
    let mut it1 = TokenIterator::new(r1);
    let mut it2 = TokenIterator::new(r2);

    loop {
        match (it1.next(), it2.next()) {
            (Some(Ok(w1)), Some(Ok(w2))) => {
                if w1 != w2 {
                    return false;
                }
            }
            (None, None) => return true,
            _ => return false,
        }
    }
}

pub fn compare_files_or_strings(
    actual_path: &Path,
    expected_path: Option<&Path>,
    expected_content: Option<&str>,
) -> io::Result<bool> {
    let actual_file = File::open(actual_path)?;

    if let Some(exp_path) = expected_path {
        if exp_path.exists() {
            let exp_file = File::open(exp_path)?;
            return Ok(compare_readers(actual_file, exp_file));
        }
    }

    if let Some(exp_str) = expected_content {
        let cursor = Cursor::new(exp_str.as_bytes());
        return Ok(compare_readers(actual_file, cursor));
    }

    // If no expected output given, default to matching
    Ok(true)
}

fn normalize_output_text(s: &str) -> String {
    if s.is_empty() {
        return String::new();
    }
    let joined = s
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .split('\n')
        .map(|line| line.trim_end())
        .collect::<Vec<_>>()
        .join("\n");
    joined.trim().to_string()
}

fn read_bounded_utf8_file(path: &Path, max_bytes: usize) -> String {
    if !path.exists() {
        return String::new();
    }
    if let Ok(mut file) = File::open(path) {
        let mut buf = vec![0u8; max_bytes];
        let mut total = 0usize;
        while total < max_bytes {
            match file.read(&mut buf[total..]) {
                Ok(0) => break,
                Ok(n) => total += n,
                Err(_) => break,
            }
        }
        buf.truncate(total);
        String::from_utf8_lossy(&buf).into_owned()
    } else {
        String::new()
    }
}

pub fn read_truncated_preview(path: &Path, max_chars: usize) -> String {
    if !path.exists() {
        return String::new();
    }
    let meta_len = fs::metadata(path).map(|m| m.len() as usize).unwrap_or(0);
    let read_cap = (max_chars * 4).max(128 * 1024);
    let raw = read_bounded_utf8_file(path, read_cap);
    let char_count = raw.chars().count();
    if char_count <= max_chars && meta_len <= read_cap {
        return raw;
    }
    let head: String = raw.chars().take(max_chars).collect();
    let approx_rest = if meta_len > head.len() {
        meta_len - head.len()
    } else {
        char_count.saturating_sub(max_chars)
    };
    format!("{}\n... [Đã rút gọn {} ký tự]", head, approx_rest)
}

pub fn compute_diff_preview(
    actual_path: &Path,
    expected_path: Option<&Path>,
    expected_str: Option<&str>,
    max_lines: usize,
) -> DiffPreviewResult {
    let actual_raw = read_bounded_utf8_file(actual_path, 256 * 1024);
    let expected_raw = if let Some(ep) = expected_path {
        if ep.exists() {
            read_bounded_utf8_file(ep, 256 * 1024)
        } else {
            expected_str.unwrap_or("").to_string()
        }
    } else {
        expected_str.unwrap_or("").to_string()
    };

    let actual_norm = normalize_output_text(&actual_raw);
    let expect_norm = normalize_output_text(&expected_raw);

    let actual_snippet: String = actual_norm.chars().take(50).collect();
    let expected_snippet: String = expect_norm.chars().take(50).collect();

    let actual_lines: Vec<&str> = actual_norm.split('\n').collect();
    let expected_lines: Vec<&str> = expect_norm.split('\n').collect();
    let am = actual_lines.len().min(500);
    let en = expected_lines.len().min(500);

    let width = en + 1;
    let mut dp = vec![0i32; (am + 1) * width];
    for i in 1..=am {
        for j in 1..=en {
            if actual_lines[i - 1] == expected_lines[j - 1] {
                dp[i * width + j] = dp[(i - 1) * width + (j - 1)] + 1;
            } else {
                let up = dp[(i - 1) * width + j];
                let left = dp[i * width + (j - 1)];
                dp[i * width + j] = up.max(left);
            }
        }
    }

    #[derive(Clone)]
    enum RawOp<'a> {
        Equal { expected: &'a str, line_idx: usize },
        Removed { expected: &'a str, ei: usize },
        Added { actual: &'a str, ai: usize },
    }

    let mut i = am;
    let mut j = en;
    let mut raw_ops: Vec<RawOp> = Vec::with_capacity(am + en);
    while i > 0 || j > 0 {
        if i > 0 && j > 0 && actual_lines[i - 1] == expected_lines[j - 1] {
            raw_ops.push(RawOp::Equal {
                expected: expected_lines[j - 1],
                line_idx: j - 1,
            });
            i -= 1;
            j -= 1;
        } else if j > 0 && (i == 0 || dp[i * width + (j - 1)] >= dp[(i - 1) * width + j]) {
            raw_ops.push(RawOp::Removed {
                expected: expected_lines[j - 1],
                ei: j - 1,
            });
            j -= 1;
        } else {
            raw_ops.push(RawOp::Added {
                actual: actual_lines[i - 1],
                ai: i - 1,
            });
            i -= 1;
        }
    }
    raw_ops.reverse();

    let mut normalized: Vec<DiffLineItem> = Vec::with_capacity(raw_ops.len());
    let mut idx = 0usize;
    while idx < raw_ops.len() {
        match &raw_ops[idx] {
            RawOp::Equal { expected, line_idx } => {
                normalized.push(DiffLineItem {
                    item_type: "equal".to_string(),
                    line_no: (*line_idx + 1) as u32,
                    content: (*expected).to_string(),
                    expected_content: None,
                });
                idx += 1;
            }
            RawOp::Removed { expected, ei } => {
                if idx + 1 < raw_ops.len() {
                    if let RawOp::Added { actual, .. } = &raw_ops[idx + 1] {
                        normalized.push(DiffLineItem {
                            item_type: "modified".to_string(),
                            line_no: (*ei + 1) as u32,
                            content: (*actual).to_string(),
                            expected_content: Some((*expected).to_string()),
                        });
                        idx += 2;
                        continue;
                    }
                }
                normalized.push(DiffLineItem {
                    item_type: "removed".to_string(),
                    line_no: (*ei + 1) as u32,
                    content: (*expected).to_string(),
                    expected_content: None,
                });
                idx += 1;
            }
            RawOp::Added { actual, ai } => {
                if idx + 1 < raw_ops.len() {
                    if let RawOp::Removed { expected, ei } = &raw_ops[idx + 1] {
                        normalized.push(DiffLineItem {
                            item_type: "modified".to_string(),
                            line_no: (*ei + 1) as u32,
                            content: (*actual).to_string(),
                            expected_content: Some((*expected).to_string()),
                        });
                        idx += 2;
                        continue;
                    }
                }
                normalized.push(DiffLineItem {
                    item_type: "added".to_string(),
                    line_no: (*ai + 1) as u32,
                    content: (*actual).to_string(),
                    expected_content: None,
                });
                idx += 1;
            }
        }
    }

    let total_diff_count = normalized
        .iter()
        .filter(|item| item.item_type != "equal")
        .count() as u32;
    let limit = if max_lines == 0 { 150 } else { max_lines };
    let truncated = normalized.len() > limit;
    if truncated {
        normalized.truncate(limit);
    }

    DiffPreviewResult {
        diff: normalized,
        truncated,
        total_diff_count,
        actual_snippet,
        expected_snippet,
    }
}
