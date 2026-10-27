'use strict';

const crypto = require('crypto');

// 57 characters: 2-9, A-Z (excluding O, I), a-z (excluding l)
// Strictly excludes confusing characters: 0, O, 1, l, I
const EXAM_PASSWORD_CHARSET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
const FORBIDDEN_CHARS = ['0', 'O', '1', 'l', 'I'];

function generateExamPassword(length = 6) {
  let pwd = '';
  for (let i = 0; i < length; i++) {
    const idx = crypto.randomInt(0, EXAM_PASSWORD_CHARSET.length);
    pwd += EXAM_PASSWORD_CHARSET[idx];
  }
  return pwd;
}

function sanitizeExamCardField(val) {
  if (val === null || val === undefined) return '';
  const str = String(val).trim();
  if (str === 'undefined' || str === 'null') return '';
  return str;
}

function formatExamCardData(student, classMap = {}, contestInfo = {}, schoolName = '') {
  const cls = classMap[student.classId] || {};
  return {
    id: student.id,
    fullName: sanitizeExamCardField(student.fullName || student.username),
    username: sanitizeExamCardField(student.username),
    className: sanitizeExamCardField(cls.name || student.className || ''),
    sbd: sanitizeExamCardField(student.sbd),
    room: sanitizeExamCardField(student.room),
    computerNumber: sanitizeExamCardField(student.computerNumber),
    schoolName: sanitizeExamCardField(schoolName || contestInfo.schoolName || 'ChauCaoJudge LAN'),
    contestTitle: sanitizeExamCardField(contestInfo.title || contestInfo.contestTitle || 'KỲ THI TRÊN MÁY PHÒNG LAB'),
    examDate: sanitizeExamCardField(contestInfo.examDate || new Date().toLocaleDateString('vi-VN'))
  };
}

module.exports = {
  EXAM_PASSWORD_CHARSET,
  FORBIDDEN_CHARS,
  generateExamPassword,
  sanitizeExamCardField,
  formatExamCardData
};
