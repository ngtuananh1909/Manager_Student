'use strict';

const assert = require('assert');
const { dbInstance, pool, query, testConnection } = require('../server/database/pool.cjs');
const db = require('../server/database/index.cjs');

async function runTests() {
  console.log('🧪 BẮT ĐẦU KIỂM TRA TOÀN DIỆN SQLITE ZERO-CONFIG DATABASE...');
  if (typeof db.waitForReady === 'function') {
    await db.waitForReady();
  }

  // 1. Kiểm tra PRAGMA cấu hình hiệu năng cao
  console.log('\n--- 1. Kiểm tra PRAGMA cấu hình hiệu năng ---');
  const journalMode = dbInstance.pragma('journal_mode', { simple: true });
  console.log('PRAGMA journal_mode:', journalMode);
  assert.strictEqual(journalMode.toLowerCase(), 'wal', 'journal_mode must be WAL');

  const busyTimeout = dbInstance.pragma('busy_timeout', { simple: true });
  console.log('PRAGMA busy_timeout:', busyTimeout);
  assert.strictEqual(busyTimeout, 5000, 'busy_timeout must be 5000');

  const foreignKeys = dbInstance.pragma('foreign_keys', { simple: true });
  console.log('PRAGMA foreign_keys:', foreignKeys);
  assert.strictEqual(foreignKeys, 1, 'foreign_keys must be ON');

  const cacheSize = dbInstance.pragma('cache_size', { simple: true });
  console.log('PRAGMA cache_size:', cacheSize);
  assert.strictEqual(cacheSize, -64000, 'cache_size must be -64000 (~64MB)');

  // 2. Test Connection
  console.log('\n--- 2. Kiểm tra testConnection() ---');
  const conn = await testConnection();
  console.log('testConnection result:', conn);
  assert.strictEqual(conn.ok, true);

  // 3. Kiểm tra Users CRUD
  console.log('\n--- 3. Kiểm tra Users CRUD ---');
  const users = await db.getUsers();
  console.log(`Đã nạp ${users.length} users từ SQLite.`);
  assert(users.length >= 1, 'Phải có ít nhất 1 user');

  const testUser = await db.createUser({
    username: 'test_student_lan_' + Date.now(),
    passwordHash: 'hash1234567890abcdef',
    fullName: 'Học Sinh Thử Nghiệm LAN',
    role: 'user',
    classId: users[0].classes ? users[0].classes[0] : 'cls-1'
  });
  console.log('Đã tạo user mới:', testUser.username, 'ID:', testUser.id);
  assert(testUser && testUser.id, 'User creation failed');

  const foundUser = await db.getUser(testUser.id);
  assert.strictEqual(foundUser.username, testUser.username);
  assert.strictEqual(foundUser.fullName, 'Học Sinh Thử Nghiệm LAN');

  // 4. Kiểm tra Classes CRUD
  console.log('\n--- 4. Kiểm tra Classes CRUD ---');
  const classes = await db.getClasses();
  console.log(`Đã nạp ${classes.length} classes từ SQLite.`);
  assert(classes.length >= 1, 'Phải có ít nhất 1 class');

  // 5. Kiểm tra Problems CRUD
  console.log('\n--- 5. Kiểm tra Problems CRUD ---');
  const problems = await db.getProblems();
  console.log(`Đã nạp ${problems.length} problems từ SQLite.`);
  assert(problems.length >= 1, 'Phải có problems');

  const firstProblem = await db.getProblem(problems[0].id);
  console.log('Đã đọc chi tiết bài tập:', firstProblem.code, '-', firstProblem.title);
  assert(firstProblem && firstProblem.code);

  // 6. Kiểm tra Contests CRUD
  console.log('\n--- 6. Kiểm tra Contests CRUD ---');
  const contests = await db.getContests();
  console.log(`Đã nạp ${contests.length} kỳ thi từ SQLite.`);
  assert(contests.length >= 1, 'Phải có contests');

  // 7. Kiểm tra Submissions CRUD
  console.log('\n--- 7. Kiểm tra Submissions CRUD ---');
  const newSub = await db.createSubmission({
    userId: testUser.id,
    problemId: firstProblem.id,
    contestId: contests[0].id,
    code: '#include <iostream>\nint main() { return 0; }',
    status: 'QUEUED'
  });
  console.log('Đã tạo bài nộp thành công:', newSub.id, 'Status:', newSub.status);
  assert(newSub && newSub.id);

  // Cập nhật kết quả chấm bài
  const updatedSub = await db.updateSubmission(newSub.id, {
    status: 'AC',
    score: 100,
    passedTests: 2,
    totalTests: 2,
    executionTime: 15,
    memoryUsed: 1.2,
    details: [
      { testIndex: 1, name: 'test01', status: 'AC', time: 5, memory: 1, scoreEarned: 50, message: null },
      { testIndex: 2, name: 'test02', status: 'AC', time: 7, memory: 1.2, scoreEarned: 50, message: null }
    ]
  });
  console.log('Đã cập nhật bài nộp:', updatedSub.id, 'Score:', updatedSub.score, 'Status:', updatedSub.status);
  assert.strictEqual(updatedSub.score, 100);
  assert.strictEqual(updatedSub.status, 'AC');

  // Đợi ghi DB bất đồng bộ hoàn tất
  await new Promise(r => setTimeout(r, 100));

  const subDetails = await db.getSubmissionWithCode(newSub.id);
  assert.strictEqual(subDetails.id, newSub.id);
  assert.strictEqual(subDetails.details.length, 2);

  // 8. Dọn dẹp bản ghi kiểm thử
  console.log('\n--- 8. Dọn dẹp bản ghi kiểm thử ---');
  await db.deleteUser(testUser.id);
  console.log('Đã xóa dữ liệu kiểm thử thành công.');

  console.log('\n🎉 TẤT CẢ CÁC BÀI KIỂM TRA SQLITE ZERO-CONFIG ĐỀU VƯỢT QUA 100%!');
}

runTests().then(() => {
  process.exit(0);
}).catch(err => {
  console.error('❌ LỖI KIỂM TRA SQLITE:', err);
  process.exit(1);
});
