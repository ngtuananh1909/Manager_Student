use std::fs::File;
use std::io::{self, BufRead, BufReader, Cursor, Read};
use std::path::Path;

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
