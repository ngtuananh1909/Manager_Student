'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const http = require('http');

const {
  EXAM_PASSWORD_CHARSET,
  FORBIDDEN_CHARS,
  generateExamPassword,
  sanitizeExamCardField,
  formatExamCardData
} = require('../server/examCardHelper.cjs');

test('TEST-EXAM-CARD-1: Sinh mật khẩu 6 ký tự - đúng độ dài, không chứa ký tự dễ nhầm', () => {
  // 1. Kiểm tra 1000 mật khẩu được tạo ngẫu nhiên
  const generated = new Set();
  for (let i = 0; i < 1000; i++) {
    const pwd = generateExamPassword(6);

    // Độ dài đúng 6
    assert.equal(pwd.length, 6, `Mật khẩu "${pwd}" phải có độ dài đúng 6`);

    // Tuyệt đối không chứa 0, O, 1, l, I
    for (const char of FORBIDDEN_CHARS) {
      assert.equal(
        pwd.includes(char),
        false,
        `Mật khẩu "${pwd}" không được chứa ký tự gây nhầm lẫn "${char}"`
      );
    }

    // Các ký tự chỉ nằm trong EXAM_PASSWORD_CHARSET
    for (const ch of pwd) {
      assert.ok(
        EXAM_PASSWORD_CHARSET.includes(ch),
        `Ký tự "${ch}" trong mật khẩu "${pwd}" phải thuộc EXAM_PASSWORD_CHARSET`
      );
    }

    generated.add(pwd);
  }

  // Độ ngẫu nhiên cao (ít nhất 990 mật khẩu phân biệt trong 1000 lần sinh)
  assert.ok(generated.size >= 990, `Độ đa dạng mật khẩu cao: ${generated.size}/1000`);
});

test('TEST-EXAM-CARD-2: Hai lần sinh liên tiếp không trùng nhau', () => {
  for (let i = 0; i < 50; i++) {
    const p1 = generateExamPassword(6);
    const p2 = generateExamPassword(6);
    assert.notEqual(p1, p2, `Hai lần sinh liên tiếp (${p1}, ${p2}) không được trùng nhau`);
  }
});

test('TEST-EXAM-CARD-3: Thẻ không bị crash khi học sinh thiếu trường - in chuỗi rỗng, tuyệt đối không ra "undefined" hay "null"', () => {
  const incompleteStudent = {
    id: 'hs-test-01',
    username: 'hs01',
    fullName: 'Nguyễn Văn A',
    classId: 'cls-1',
    sbd: undefined,
    room: null,
    computerNumber: 'undefined'
  };

  const cardData = formatExamCardData(incompleteStudent, { 'cls-1': { name: '10A1' } }, { title: 'Thi Học Kỳ' });

  // Kiểm tra trường thiếu ra chuỗi rỗng
  assert.equal(cardData.sbd, '', 'Trường SBD bị thiếu phải trả về chuỗi rỗng');
  assert.equal(cardData.room, '', 'Trường room bị null phải trả về chuỗi rỗng');
  assert.equal(cardData.computerNumber, '', 'Chuỗi "undefined" phải được khử về chuỗi rỗng');

  // Kiểm tra toàn bộ các giá trị trong cardData không chứa "undefined" hoặc "null"
  for (const [key, val] of Object.entries(cardData)) {
    assert.notEqual(val, 'undefined', `Trường ${key} không được là chuỗi "undefined"`);
    assert.notEqual(val, 'null', `Trường ${key} không được là chuỗi "null"`);
    assert.notEqual(val, undefined, `Trường ${key} không được là undefined`);
    assert.notEqual(val, null, `Trường ${key} không được là null`);
  }
});

test('TEST-EXAM-CARD-4: Hộp thoại xác nhận đổi mật khẩu là bắt buộc trước khi in thẻ', () => {
  const studentManagerSource = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'views', 'Teacher', 'StudentManager.tsx'),
    'utf8'
  );

  // 1. Phải có xác nhận trước khi in hàng loạt (in-app dialog hoặc window.confirm)
  assert.ok(
    studentManagerSource.includes('Việc in thẻ sẽ đặt lại mật khẩu của ${count} học sinh. Tiếp tục?'),
    'Giao diện giáo viên phải có hộp thoại xác nhận bắt buộc trước khi in hàng loạt'
  );

  // 2. Phải có xác nhận trước khi in lại thẻ một học sinh (in-app dialog hoặc window.confirm)
  assert.ok(
    studentManagerSource.includes('Việc in lại thẻ sẽ đặt lại mật khẩu của học sinh ${student.fullName}. Tiếp tục?'),
    'Giao diện giáo viên phải có hộp thoại xác nhận bắt buộc trước khi in lại thẻ riêng'
  );
});

test('TEST-EXAM-CARD-5: Đường đăng nhập QR bị tắt ở backend (trả về 404)', () => {
  const indexSource = fs.readFileSync(
    path.join(__dirname, '..', 'server', 'index.cjs'),
    'utf8'
  );

  assert.ok(
    indexSource.includes("app.all(['/api/auth/qr-login', '/api/auth/qr', '/api/auth/qrcode'],"),
    'Backend phải chặn toàn bộ các endpoint QR login'
  );
  assert.ok(
    indexSource.includes("Đăng nhập bằng mã QR không được hỗ trợ trong phiên bản phòng máy LAN"),
    'Backend phải trả về thông báo rõ ràng không hỗ trợ QR'
  );
});

test('TEST-EXAM-CARD-6: Giao diện thẻ không chứa ảnh thẻ và không chứa mã QR', () => {
  const studentManagerSource = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'views', 'Teacher', 'StudentManager.tsx'),
    'utf8'
  );

  // Trích xuất phần modal in thẻ
  const cardModalIdx = studentManagerSource.indexOf('MODAL: IN THẺ DỰ THI PHÒNG MÁY LAN');
  assert.ok(cardModalIdx > 0, 'Phải có modal in thẻ dự thi');
  const cardModalSource = studentManagerSource.slice(cardModalIdx, cardModalIdx + 15000);

  // Đảm bảo không render QRCode hoặc thẻ img avatar trong exam-card-item
  assert.equal(
    cardModalSource.includes('<QRCode'),
    false,
    'Thẻ dự thi phòng máy LAN không được chứa component QRCode'
  );
  assert.equal(
    cardModalSource.includes('qrcode'),
    false,
    'Thẻ dự thi phòng máy LAN không được chứa mã QR'
  );
  assert.equal(
    cardModalSource.includes('<img'),
    false,
    'Thẻ dự thi phòng máy LAN không được chứa ảnh thẻ'
  );
});

test('TEST-EXAM-CARD-7: Cấu hình in CSS @page A4 và kích thước thẻ 90x55 mm với dashed cut lines', () => {
  const studentManagerSource = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'views', 'Teacher', 'StudentManager.tsx'),
    'utf8'
  );

  assert.ok(studentManagerSource.includes('size: A4 portrait'), 'CSS in phải cấu hình @page A4 portrait');
  assert.ok(studentManagerSource.includes('grid-template-columns: 90mm 90mm'), 'Bố cục in phải là 2 cột 90mm');
  assert.ok(studentManagerSource.includes('grid-auto-rows: 55mm'), 'Bố cục in phải là hàng 55mm (10 thẻ/trang)');
  assert.ok(studentManagerSource.includes('border: 1px dashed'), 'Thẻ phải có đường viền nét đứt (dashed) để cắt');
  assert.ok(studentManagerSource.includes('break-inside: avoid'), 'Thẻ phải có break-inside avoid để không bị cắt đôi giữa 2 trang');
});
