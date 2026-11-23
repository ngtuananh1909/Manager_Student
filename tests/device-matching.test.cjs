const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { after, before, test } = require('node:test');
const argon2 = require('argon2');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-device-test-'));
process.env.SCHOOLJUDGE_DATA_DIR = dataDir;

const db = require('../server/database/index.cjs');
const { server, stopServer } = require('../server/index.cjs');

let baseUrl = '';
let hostSession;
let studentUser;
let studentSession;
let studentUser2;
let studentSession2;
let contestRecord;

const HW_HASH_A = crypto.createHash('sha256').update('MAINBOARD_SERIAL_1::DISK_SERIAL_1::UUID_SYS_1').digest('hex');
const OS_HASH_A = crypto.createHash('sha256').update('MACHINE_GUID_WINDOWS_11_PRO').digest('hex');

const HW_HASH_B = crypto.createHash('sha256').update('MAINBOARD_SERIAL_2::DISK_SERIAL_2::UUID_SYS_2').digest('hex');
const OS_HASH_B = crypto.createHash('sha256').update('MACHINE_GUID_WINDOWS_10_HOME').digest('hex');

async function request(pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, options);
  const body = await response.json().catch(() => null);
  return { response, body };
}

async function login(username, password, device = null) {
  const result = await request('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, device })
  });
  return result;
}

before(async () => {
  if (typeof db.waitForReady === 'function') {
    await db.waitForReady();
  }
  const hostHash = await argon2.hash('host-pass-123', {
    type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1
  });
  const studentHash = await argon2.hash('student-pass-123', {
    type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1
  });

  const hostUser = db.createUser({
    username: 'teacher_device',
    passwordHash: hostHash,
    fullName: 'Giáo Viên Trưởng Bộ Môn',
    role: 'host'
  });

  studentUser = db.createUser({
    username: 'student_lan_01',
    passwordHash: studentHash,
    fullName: 'Nguyễn Văn Máy 01',
    role: 'user',
    classId: 'cls-1'
  });

  studentUser2 = db.createUser({
    username: 'student_lan_02',
    passwordHash: studentHash,
    fullName: 'Trần Thị Máy 02',
    role: 'user',
    classId: 'cls-1'
  });

  contestRecord = db.createContest({
    title: 'Kỳ Thi Tin Học Có Đối Chiếu Thiết Bị',
    description: 'Kiểm tra mạng LAN phòng máy',
    startTime: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    endTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    mode: 'online',
    category: 'regular',
    antiCheat: {
      preventTabSwitch: true,
      maxTabViolations: 3,
      preventCopyPaste: true,
      matchDevice: true
    }
  });

  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });

  const hLog = await login('teacher_device', 'host-pass-123');
  assert.equal(hLog.response.status, 200);
  hostSession = hLog.body;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.flushSync();
  setTimeout(() => process.exit(0), 100);
});

process.on('exit', () => {
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch (e) {}
});

test('TEST 1: Định dạng hash SHA-256 mã phần cứng và MachineGuid', () => {
  assert.equal(HW_HASH_A.length, 64);
  assert.equal(OS_HASH_A.length, 64);
  assert.equal(HW_HASH_B.length, 64);
  assert.equal(OS_HASH_B.length, 64);
  assert.notEqual(HW_HASH_A, HW_HASH_B);
  assert.notEqual(OS_HASH_A, OS_HASH_B);
});

test('TEST 2: Khi chế độ "Đăng ký máy" TẮT (mặc định), không tự động lưu thiết bị khi đăng nhập', async () => {
  db.updateSettings({ device_registration_enabled: false });

  const res = await login('student_lan_01', 'student-pass-123', {
    hwHash: HW_HASH_A,
    osHash: OS_HASH_A
  });
  assert.equal(res.response.status, 200);

  const u = db.getUser(studentUser.id);
  assert.equal(u.deviceHardwareHash, undefined);
  assert.equal(u.deviceOsHash, undefined);
});

test('TEST 3: Khi chế độ "Đăng ký máy" BẬT, lần đăng nhập đầu tự lưu cặp (hwHash, osHash)', async () => {
  db.updateSettings({ device_registration_enabled: true });

  const res = await login('student_lan_01', 'student-pass-123', {
    hwHash: HW_HASH_A,
    osHash: OS_HASH_A
  });
  assert.equal(res.response.status, 200);
  studentSession = res.body;

  const u = db.getUser(studentUser.id);
  assert.equal(u.deviceHardwareHash, HW_HASH_A);
  assert.equal(u.deviceOsHash, OS_HASH_A);
  assert.ok(u.deviceRegisteredAt);
});

test('TEST 4: Đối chiếu thiết bị - Đúng máy, đúng Windows -> Không có cảnh báo', async () => {
  const logRes = await request(`/api/contests/${contestRecord.id}/exam-logs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${studentSession.accessToken}`
    },
    body: JSON.stringify({
      action: 'VÀO PHÒNG THI',
      details: 'Thí sinh bắt đầu vào giao diện làm bài thi',
      device: {
        hwHash: HW_HASH_A,
        osHash: OS_HASH_A
      }
    })
  });

  assert.equal(logRes.response.status, 200);
  const att = db.getContestAttendanceRecord(contestRecord.id, studentUser.id);
  assert.equal(att?.deviceWarning, undefined);
});

test('TEST 5: Đối chiếu thiết bị - Cùng máy, khác bản Windows -> Cảnh báo "cùng máy, khác bản Windows"', async () => {
  const logRes = await request(`/api/contests/${contestRecord.id}/exam-logs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${studentSession.accessToken}`
    },
    body: JSON.stringify({
      action: 'VÀO PHÒNG THI',
      details: 'Thí sinh đăng nhập lại',
      device: {
        hwHash: HW_HASH_A, // Cùng main/disk/UUID
        osHash: OS_HASH_B  // Khác MachineGuid (bản Windows khác/cài lại)
      }
    })
  });

  assert.equal(logRes.response.status, 200);
  const att = db.getContestAttendanceRecord(contestRecord.id, studentUser.id);
  assert.ok(att?.deviceWarning);
  assert.equal(att.deviceWarning.type, 'different_os');
  assert.equal(att.deviceWarning.message, 'cùng máy, khác bản Windows');
  assert.ok(att.deviceWarning.timestamp);
});

test('TEST 6: Đối chiếu thiết bị - Khác máy -> Cảnh báo "khác máy so với lần đăng ký"', async () => {
  const logRes = await request(`/api/contests/${contestRecord.id}/exam-logs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${studentSession.accessToken}`
    },
    body: JSON.stringify({
      action: 'VÀO PHÒNG THI',
      details: 'Thí sinh mở trên máy lạ',
      device: {
        hwHash: HW_HASH_B, // Khác phần cứng
        osHash: OS_HASH_B
      }
    })
  });

  assert.equal(logRes.response.status, 200);
  const att = db.getContestAttendanceRecord(contestRecord.id, studentUser.id);
  assert.ok(att?.deviceWarning);
  assert.equal(att.deviceWarning.type, 'different_machine');
  assert.equal(att.deviceWarning.message, 'khác máy so với lần đăng ký');
});

test('TEST 7: Điểm 1 mới - Client từ LAN KHÔNG gửi mã máy (vào bằng trình duyệt web) -> Cảnh báo "không có thông tin thiết bị"', async () => {
  const logRes = await request(`/api/contests/${contestRecord.id}/exam-logs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${studentSession.accessToken}`
    },
    body: JSON.stringify({
      action: 'VÀO PHÒNG THI',
      details: 'Học sinh mở bằng Chrome thay vì app Electron',
      device: null // Không có mã máy
    })
  });

  assert.equal(logRes.response.status, 200);
  const att = db.getContestAttendanceRecord(contestRecord.id, studentUser.id);
  assert.ok(att?.deviceWarning);
  assert.equal(att.deviceWarning.type, 'no_device_info');
  assert.equal(att.deviceWarning.message, 'không có thông tin thiết bị');
});

test('TEST 8: Điểm 2 mới - isLanRequest không bị lừa bởi header giả mạo CF-Connecting-IP', async () => {
  // Client từ LAN cố tình gắn header CF-Connecting-IP để giả vờ là từ Internet
  const logRes = await request(`/api/contests/${contestRecord.id}/exam-logs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'cf-connecting-ip': '1.1.1.1', // Header giả mạo
      'x-forwarded-for': '8.8.8.8',
      Authorization: `Bearer ${studentSession.accessToken}`
    },
    body: JSON.stringify({
      action: 'VÀO PHÒNG THI',
      details: 'Thử né đối chiếu bằng header giả mạo',
      device: { hwHash: HW_HASH_B, osHash: OS_HASH_B }
    })
  });

  assert.equal(logRes.response.status, 200);
  const att = db.getContestAttendanceRecord(contestRecord.id, studentUser.id);
  // Do socket thật là 127.0.0.1 (LAN/local), server KHÔNG bị lừa bởi header và vẫn ghi nhận cảnh báo
  assert.ok(att?.deviceWarning);
  assert.equal(att.deviceWarning.message, 'khác máy so với lần đăng ký');
});

test('TEST 9: Điểm 3 mới - Đăng ký máy với phần cứng không tin cậy (Generic string) -> Ghi nhận deviceUnreliable', async () => {
  db.updateSettings({ device_registration_enabled: true });

  const res = await login('student_lan_02', 'student-pass-123', {
    hwHash: HW_HASH_A, // Cố tình dùng cùng HW_HASH_A để test trùng ở test 10
    osHash: OS_HASH_B,
    isHardwareUnreliable: true,
    unreliableDetails: 'Thành phần không tin cậy: Mainboard (Default string), UUID (00000000)'
  });
  assert.equal(res.response.status, 200);
  studentSession2 = res.body;

  const u2 = db.getUser(studentUser2.id);
  assert.equal(u2.deviceHardwareHash, HW_HASH_A);
  assert.ok(u2.deviceUnreliable);
  assert.match(u2.deviceUnreliable, /Default string/);
});

test('TEST 10: Điểm 4 mới - GET /api/system/registered-devices phát hiện trùng mã phần cứng và không tin cậy', async () => {
  const res = await request('/api/system/registered-devices', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${hostSession.accessToken}`
    }
  });

  assert.equal(res.response.status, 200);
  assert.equal(res.body.totalRegistered, 2);
  assert.equal(res.body.duplicateCount, 2); // Cả student_lan_01 và student_lan_02 đều dùng HW_HASH_A
  assert.equal(res.body.unreliableCount, 1);

  const dev1 = res.body.devices.find(d => d.username === 'student_lan_01');
  const dev2 = res.body.devices.find(d => d.username === 'student_lan_02');

  assert.ok(dev1.isDuplicate);
  assert.ok(dev1.duplicateWith.includes('student_lan_02'));

  assert.ok(dev2.isDuplicate);
  assert.ok(dev2.duplicateWith.includes('student_lan_01'));
  assert.ok(dev2.deviceUnreliable);
});

test('TEST 11: Giáo viên bấm "Cho phép máy khác trong kỳ thi này" -> Xóa cảnh báo và miễn trừ', async () => {
  const allowRes = await request(`/api/contests/${contestRecord.id}/attendance/${studentUser.id}/allow-different-device`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${hostSession.accessToken}`
    }
  });

  assert.equal(allowRes.response.status, 200);
  const att = db.getContestAttendanceRecord(contestRecord.id, studentUser.id);
  assert.equal(att.allowDifferentDevice, true);
  assert.equal(att.deviceWarning, null);
});

test('TEST 12: Giáo viên bấm "Đặt lại máy" -> Xóa cặp (a, b) đã lưu, cho đăng ký lại', async () => {
  const resetRes = await request(`/api/users/${studentUser.id}/reset-device`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${hostSession.accessToken}`
    }
  });

  assert.equal(resetRes.response.status, 200);
  const u = db.getUser(studentUser.id);
  assert.equal(u.deviceHardwareHash, null);
  assert.equal(u.deviceOsHash, null);
  assert.equal(u.deviceRegisteredAt, null);
  assert.equal(u.deviceUnreliable, null);
});

after(async () => {
  await new Promise(resolve => stopServer(resolve));
  if (typeof db.close === 'function') {
    await db.close();
  }
});

process.on('exit', () => {
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {}
});
