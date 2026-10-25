'use strict';

// CHẠY TRÊN DATABASE TEST RIÊNG BIỆT (chaucaojudge_test)
process.env.PG_DATABASE = 'chaucaojudge_test';

const assert = require('assert');
const express = require('express');
const http = require('http');
const pool = require('../server/database/pool.cjs');
const antiRoteRepo = require('../server/database/repos/antiRote.cjs');
const antiRoteEngine = require('../server/antiRoteEngine.cjs');
const settingsRepo = require('../server/database/repos/settings.cjs');
const antiRoteRouter = require('../server/antiRoteRoutes.cjs');

// Thiết lập Express Test Server
function createTestApp() {
  const app = express();
  app.use(express.json());

  // Middleware giả lập phiên đăng nhập linh hoạt theo headers
  app.use((req, res, next) => {
    const userId = req.headers['x-test-user-id'] || 'test-student-default';
    const role = req.headers['x-test-role'] || 'user';
    const username = req.headers['x-test-username'] || userId;
    req.user = { id: userId, username, role };
    next();
  });

  app.use('/api/anti-rote', antiRoteRouter);
  return app;
}

async function runStep5Tests() {
  console.log(`🧪 Bắt đầu chạy Bộ Test Bước 5 (Giao diện học sinh 6 bước, Phân quyền & Bảo mật) trên [${process.env.PG_DATABASE}]...\n`);

  const app = createTestApp();
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api/anti-rote`;

  const now = Date.now();
  const testIds = [];

  try {
    // =========================================================================
    // TEST-STEP5-01: Học sinh giả đi hết 6 bước của một chủ đề
    // API trạng thái các bước trả đúng bước mở/khóa ở mỗi giai đoạn
    // =========================================================================
    {
      const userId = `student-flow-${now}`;
      const topicId = `topic-test-flow-${now}`;
      const probGoc = `prob-goc-${now}`;
      const probBienThe = `prob-bt-${now}`;
      const probTimLoi = `prob-tl-${now}`;
      const probKiemTra1 = `prob-kt1-${now}`;
      const probKiemTra2 = `prob-kt2-${now}`;
      const probKiemTra3 = `prob-kt3-${now}`;

      testIds.push({ userId, topicId });

      // 1. Tạo user và các bài tập đủ 4 loại
      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Học Sinh Flow', 'user')`, [userId, `u_flow_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai, points, gioi_han_phut) VALUES 
        ($1, 'PGOC_${now}', 'Bài Gốc', $2, 'goc', 100, 15),
        ($3, 'PBT_${now}', 'Bài Biến Thể', $2, 'bien_the', 100, 20),
        ($4, 'PTL_${now}', 'Bài Tìm Lỗi', $2, 'tim_loi', 100, 20),
        ($5, 'PKT1_${now}', 'Bài Kiểm Tra 1', $2, 'kiem_tra', 100, 30),
        ($6, 'PKT2_${now}', 'Bài Kiểm Tra 2', $2, 'kiem_tra', 100, 30),
        ($7, 'PKT3_${now}', 'Bài Kiểm Tra 3', $2, 'kiem_tra', 100, 30)
      `, [probGoc, topicId, probBienThe, probTimLoi, probKiemTra1, probKiemTra2, probKiemTra3]);

      // 2. Tạo câu hỏi trắc nghiệm tư duy Bước 2
      const qId = Math.floor(Math.random() * 800000) + 100000;
      await pool.query(`
        INSERT INTO prediction_question (id, topic_id, code, cau_hoi, dap_an, dap_an_dung, giai_thich, thu_tu)
        VALUES ($1, $2, 'int a = 5;', 'Giá trị của a?', '["3", "4", "5", "6"]'::jsonb, 2, 'a được gán 5', 1)
      `, [qId, topicId]);

      // KIỂM TRA TRẠNG THÁI BAN ĐẦU:
      // Bước 1 (Lý thuyết) mở, Bước 2 (Đoán trước) mở, các bài sau chưa AC
      let stepRes = await fetch(`${baseUrl}/topics/${topicId}/steps`, {
        headers: { 'x-test-user-id': userId, 'x-test-role': 'user' }
      });
      let stepData = await stepRes.json();
      assert.strictEqual(stepRes.status, 200);
      assert.strictEqual(stepData.steps[0].isUnlocked, true, 'Bước 1 lý thuyết phải mở');
      assert.strictEqual(stepData.steps[1].isUnlocked, true, 'Bước 2 trắc nghiệm tư duy phải mở');
      assert.strictEqual(stepData.steps[1].isCompleted, false, 'Bước 2 chưa hoàn thành');

      // HỌC SINH LÀM BƯỚC 2: Trả lời trắc nghiệm đoán trước
      const ansRes = await fetch(`${baseUrl}/predictions/${qId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-user-id': userId, 'x-test-role': 'user' },
        body: JSON.stringify({ chosenIndex: 2 })
      });
      const ansData = await ansRes.json();
      assert.strictEqual(ansRes.status, 200);
      assert.strictEqual(ansData.dung, true, 'Trả lời đúng câu trắc nghiệm');

      // Tái kiểm tra bước 2: đã completed
      stepRes = await fetch(`${baseUrl}/topics/${topicId}/steps`, {
        headers: { 'x-test-user-id': userId, 'x-test-role': 'user' }
      });
      stepData = await stepRes.json();
      assert.strictEqual(stepData.steps[1].isCompleted, true, 'Bước 2 đã hoàn thành sau khi trả lời');

      // HỌC SINH LÀM BƯỚC 3: Nộp bài gốc AC
      await pool.query(`
        INSERT INTO submissions (id, user_id, problem_id, status, score, topic_id, loai_bai, code, submitted_at)
        VALUES ($1, $2, $3, 'AC', 100, $4, 'goc', 'int main(){}', NOW())
      `, [`sub-goc-${now}`, userId, probGoc, topicId]);

      stepRes = await fetch(`${baseUrl}/topics/${topicId}/steps`, {
        headers: { 'x-test-user-id': userId, 'x-test-role': 'user' }
      });
      stepData = await stepRes.json();
      assert.strictEqual(stepData.steps[2].isCompleted, true, 'Bước 3 (Bài gốc) đã hoàn thành');
      assert.strictEqual(stepData.steps[3].isUnlocked, true, 'Bước 4 (Bài biến thể) phải mở');

      // HỌC SINH LÀM BƯỚC 4: Nộp bài biến thể AC
      await pool.query(`
        INSERT INTO submissions (id, user_id, problem_id, status, score, topic_id, loai_bai, code, submitted_at)
        VALUES ($1, $2, $3, 'AC', 100, $4, 'bien_the', 'int main(){}', NOW())
      `, [`sub-bt-${now}`, userId, probBienThe, topicId]);

      stepRes = await fetch(`${baseUrl}/topics/${topicId}/steps`, {
        headers: { 'x-test-user-id': userId, 'x-test-role': 'user' }
      });
      stepData = await stepRes.json();
      assert.strictEqual(stepData.steps[3].isCompleted, true, 'Bước 4 (Bài biến thể) đã hoàn thành');
      assert.strictEqual(stepData.steps[4].isUnlocked, true, 'Bước 5 (Bài tìm lỗi) phải mở');

      // HỌC SINH LÀM BƯỚC 5: Nộp bài tìm lỗi AC
      await pool.query(`
        INSERT INTO submissions (id, user_id, problem_id, status, score, topic_id, loai_bai, code, submitted_at)
        VALUES ($1, $2, $3, 'AC', 100, $4, 'tim_loi', 'int main(){}', NOW())
      `, [`sub-tl-${now}`, userId, probTimLoi, topicId]);

      stepRes = await fetch(`${baseUrl}/topics/${topicId}/steps`, {
        headers: { 'x-test-user-id': userId, 'x-test-role': 'user' }
      });
      stepData = await stepRes.json();
      assert.strictEqual(stepData.steps[4].isCompleted, true, 'Bước 5 (Bài tìm lỗi) đã hoàn thành');
      assert.strictEqual(stepData.examStep.isUnlocked, true, 'Bước Kiểm tra cuối chủ đề phải mở');

      // HỌC SINH BẮT ĐẦU BÀI KIỂM TRA CUỐI CHỦ ĐỀ
      const examStartRes = await fetch(`${baseUrl}/topics/${topicId}/exam-session`, {
        method: 'POST',
        headers: { 'x-test-user-id': userId, 'x-test-role': 'user' }
      });
      const examStartData = await examStartRes.json();
      assert.strictEqual(examStartRes.status, 200);
      assert.strictEqual(examStartData.problems.length, 3, 'Phiên kiểm tra phải có 3 bài');
      assert.strictEqual(examStartData.gioiHanPhut, 30, 'Phải lấy đúng giới hạn 30 phút từ bài kiểm tra');

      // Học sinh nộp bài thi kiểm tra
      const testProbId = examStartData.problems[0].id;
      await pool.query(`
        INSERT INTO submissions (id, user_id, problem_id, status, score, topic_id, loai_bai, code, submitted_at)
        VALUES ($1, $2, $3, 'AC', 100, $4, 'kiem_tra', 'int main(){}', NOW())
      `, [`sub-kt-${now}`, userId, testProbId, topicId]);

      // Nộp hoàn thành phiên thi
      await antiRoteRepo.updateExamSessionStatus(examStartData.session.id, 'da_nop');

      // Tính lại mastery
      const mastery = await antiRoteEngine.computeMastery(userId, topicId);
      assert(mastery.diem >= 60, `Điểm mastery (${mastery.diem}) phải đạt ngưỡng`);
      assert(['tam_dat', 'dat'].includes(mastery.trangThai), `Trạng thái phải là tam_dat hoặc dat (thực tế: ${mastery.trangThai})`);

      // Kiểm tra lịch ôn (Bước 6) đã được kích hoạt
      const reviews = await antiRoteRepo.getReviewSchedules(userId, topicId);
      assert.strictEqual(reviews.length, 3, 'Phải kích hoạt 3 mốc ôn tập ngắt quãng (+3, +7, +14)');

      console.log('✅ TEST-STEP5-01: Học sinh giả đi hết 6 bước thành công, API trạng thái các bước mở/khóa chính xác từng giai đoạn');
    }

    // =========================================================================
    // TEST-STEP5-02: Học sinh (role 'user') gọi các endpoint giáo viên -> 403 Forbidden
    // =========================================================================
    {
      const studentHeaders = { 'x-test-user-id': 'hacker-student', 'x-test-role': 'user' };
      const hostHeaders = { 'x-test-user-id': 'teacher-host', 'x-test-role': 'host' };

      // Danh sách các endpoint chỉ dành cho giáo viên (Host-only)
      const hostOnlyEndpoints = [
        { method: 'GET', url: `${baseUrl}/config` },
        { method: 'PUT', url: `${baseUrl}/config`, body: { canonical_hash_ratio: 0.35 } },
        { method: 'GET', url: `${baseUrl}/flags` },
        { method: 'PUT', url: `${baseUrl}/flags/flag-dummy-id/status`, body: { trangThai: 'da_xem' } },
        { method: 'GET', url: `${baseUrl}/flag-signals` },
        { method: 'POST', url: `${baseUrl}/scan-inactive` },
        { method: 'GET', url: `${baseUrl}/code-hashes` },
        { method: 'PUT', url: `${baseUrl}/topics/topic-1/lesson`, body: { tieuDe: 'Test', noiDungMarkdown: 'Content' } }
      ];

      for (const ep of hostOnlyEndpoints) {
        const res = await fetch(ep.url, {
          method: ep.method,
          headers: { ...studentHeaders, 'Content-Type': 'application/json' },
          body: ep.body ? JSON.stringify(ep.body) : undefined
        });
        assert.strictEqual(
          res.status, 
          403, 
          `Học sinh gọi [${ep.method} ${ep.url}] phải trả về 403 Forbidden nhưng nhận được ${res.status}`
        );
      }

      // Kiểm tra cùng các endpoint này khi giáo viên (role 'host') gọi -> Không bị 403
      const hostConfigRes = await fetch(`${baseUrl}/config`, { headers: hostHeaders });
      assert.strictEqual(hostConfigRes.status, 200, 'Giáo viên gọi GET /config phải 200');

      const hostSignalsRes = await fetch(`${baseUrl}/flag-signals`, { headers: hostHeaders });
      assert.strictEqual(hostSignalsRes.status, 200, 'Giáo viên gọi GET /flag-signals phải 200');

      const hostHashesRes = await fetch(`${baseUrl}/code-hashes`, { headers: hostHeaders });
      assert.strictEqual(hostHashesRes.status, 200, 'Giáo viên gọi GET /code-hashes phải 200');

      console.log('✅ TEST-STEP5-02: Học sinh (role "user") gọi các endpoint giáo viên đều bị từ chối 403 Forbidden; giáo viên (host) được phép truy cập');
    }

    // =========================================================================
    // TEST-STEP5-03: Bảo vệ dữ liệu riêng tư (Data Isolation)
    // Học sinh chỉ xem được mastery, lịch ôn, câu đoán trước, gợi ý của CHÍNH MÌNH
    // =========================================================================
    {
      const studentA = `student-a-${now}`;
      const studentB = `student-b-${now}`;
      testIds.push({ userId: studentA }, { userId: studentB });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES 
        ($1, 'student_a_${now}', 'hash', 'Student A', 'user'),
        ($2, 'student_b_${now}', 'hash', 'Student B', 'user')
      `, [studentA, studentB]);

      // Học sinh A cố tình truy cập mastery của học sinh B
      const stealMasteryRes = await fetch(`${baseUrl}/mastery/${studentB}`, {
        headers: { 'x-test-user-id': studentA, 'x-test-role': 'user' }
      });
      assert.strictEqual(
        stealMasteryRes.status, 
        403, 
        'Học sinh A gọi /mastery/:studentB phải bị 403 Forbidden'
      );

      const stealTopicMasteryRes = await fetch(`${baseUrl}/topics/topic-1/mastery/${studentB}`, {
        headers: { 'x-test-user-id': studentA, 'x-test-role': 'user' }
      });
      assert.strictEqual(
        stealTopicMasteryRes.status, 
        403, 
        'Học sinh A gọi /topics/:topicId/mastery/:studentB phải bị 403 Forbidden'
      );

      // Học sinh A xem mastery của CHÍNH MÌNH -> 200 OK
      const ownMasteryRes = await fetch(`${baseUrl}/mastery/${studentA}`, {
        headers: { 'x-test-user-id': studentA, 'x-test-role': 'user' }
      });
      assert.strictEqual(ownMasteryRes.status, 200, 'Học sinh A xem mastery của chính mình phải 200 OK');

      // Giáo viên xem mastery của học sinh B -> 200 OK
      const hostViewRes = await fetch(`${baseUrl}/mastery/${studentB}`, {
        headers: { 'x-test-user-id': 'teacher-host', 'x-test-role': 'host' }
      });
      assert.strictEqual(hostViewRes.status, 200, 'Giáo viên xem mastery của học sinh phải 200 OK');

      console.log('✅ TEST-STEP5-03: Bảo vệ dữ liệu cá nhân chặt chẽ: học sinh xem dữ liệu của người khác bị 403, xem của chính mình thành công');
    }

    // =========================================================================
    // TEST-STEP5-04: Phiên thi dùng đúng gioi_han_phut của bài/chủ đề, không dùng số cứng;
    // Tải lại trang vẫn đúng giờ còn lại (lấy từ ket_thuc_luc của server)
    // =========================================================================
    {
      const userId = `student-timer-${now}`;
      const topicId = `topic-test-timer-${now}`;
      const prob1 = `p-kt-timer1-${now}`;
      const prob2 = `p-kt-timer2-${now}`;
      const prob3 = `p-kt-timer3-${now}`;
      testIds.push({ userId, topicId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Student Timer', 'user')`, [userId, `u_timer_${now}`]);
      // Cấu hình bài kiểm tra với giới hạn thời gian cụ thể: 25 phút
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai, points, gioi_han_phut) VALUES 
        ($1, 'PT1_${now}', 'Bài Thi 1', $2, 'kiem_tra', 100, 25),
        ($3, 'PT2_${now}', 'Bài Thi 2', $2, 'kiem_tra', 100, 25),
        ($4, 'PT3_${now}', 'Bài Thi 3', $2, 'kiem_tra', 100, 25)
      `, [prob1, topicId, prob2, prob3]);

      // 1. Kiểm tra API GET exam-info trả đúng 25 phút
      const infoRes = await fetch(`${baseUrl}/topics/${topicId}/exam-info`, {
        headers: { 'x-test-user-id': userId, 'x-test-role': 'user' }
      });
      const infoData = await infoRes.json();
      assert.strictEqual(infoRes.status, 200);
      assert.strictEqual(infoData.gioiHanPhut, 25, 'Thông tin bài thi trước khi bắt đầu phải lấy đúng 25 phút từ đề bài');

      // 2. Bắt đầu phiên thi
      const startRes = await fetch(`${baseUrl}/topics/${topicId}/exam-session`, {
        method: 'POST',
        headers: { 'x-test-user-id': userId, 'x-test-role': 'user' }
      });
      const startData = await startRes.json();
      assert.strictEqual(startRes.status, 200);
      assert.strictEqual(startData.gioiHanPhut, 25, 'Phiên thi phải dùng 25 phút, không dùng số cứng 45');
      // 25 phút = 1500 giây (+- 5s chênh lệch do mạng và truy vấn DB)
      assert(startData.remainingSeconds >= 1490 && startData.remainingSeconds <= 1500, `Số giây ban đầu phải xấp xỉ 1500s (thực tế: ${startData.remainingSeconds})`);

      const initialRemaining = startData.remainingSeconds;
      const initialSessionId = startData.session.id;

      // Giả lập thời gian trôi qua: chờ 1.5 giây
      await new Promise(r => setTimeout(r, 1500));

      // 3. Tải lại trang: gọi lại POST /exam-session để lấy phiên đang diễn ra
      const reloadRes = await fetch(`${baseUrl}/topics/${topicId}/exam-session`, {
        method: 'POST',
        headers: { 'x-test-user-id': userId, 'x-test-role': 'user' }
      });
      const reloadData = await reloadRes.json();
      assert.strictEqual(reloadRes.status, 200);
      assert.strictEqual(reloadData.session.id, initialSessionId, 'Phải trả về đúng phiên đang làm dở');
      // Thời gian còn lại phải giảm đi đúng khoảng thời gian đã trôi qua, KHÔNG ĐƯỢC reset về 1500s
      assert(
        reloadData.remainingSeconds < initialRemaining, 
        `Khi tải lại trang, thời gian còn lại (${reloadData.remainingSeconds}s) phải nhỏ hơn thời gian lúc đầu (${initialRemaining}s)`
      );
      assert(
        reloadData.remainingSeconds >= initialRemaining - 5,
        `Thời gian còn lại không được nhảy quá xa (thực tế: ${reloadData.remainingSeconds}s vs ban đầu: ${initialRemaining}s)`
      );

      console.log('✅ TEST-STEP5-04: Phiên thi dùng đúng gioi_han_phut động (25 phút); tải lại trang duy trì đúng thời gian đếm ngược từ server ket_thuc_luc');
    }

    // =========================================================================
    // TEST-STEP5-05: Bài học lý thuyết Bước 1 (topic_lesson) & CRUD giáo viên
    // =========================================================================
    {
      const topicId = `topic-lesson-${now}`;
      const teacherHeaders = { 'x-test-user-id': 'teacher-lesson', 'x-test-role': 'host' };
      const studentHeaders = { 'x-test-user-id': 'student-lesson', 'x-test-role': 'user' };

      // 1. Giáo viên cập nhật bài học lý thuyết Bước 1
      const updateRes = await fetch(`${baseUrl}/topics/${topicId}/lesson`, {
        method: 'PUT',
        headers: { ...teacherHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tieuDe: 'Thuật Toán Hai Con Trỏ Cốt Lõi',
          noiDungMarkdown: '### 1. Nguyên lý\nSử dụng hai biến chỉ số $L, R$ di chuyển trên mảng đã sắp xếp.'
        })
      });
      const updateData = await updateRes.json();
      assert.strictEqual(updateRes.status, 200);
      assert.strictEqual(updateData.tieuDe, 'Thuật Toán Hai Con Trỏ Cốt Lõi');

      // 2. Học sinh lấy bài học lý thuyết
      const getRes = await fetch(`${baseUrl}/topics/${topicId}/lesson`, {
        headers: studentHeaders
      });
      const getData = await getRes.json();
      assert.strictEqual(getRes.status, 200);
      assert.strictEqual(getData.tieuDe, 'Thuật Toán Hai Con Trỏ Cốt Lõi');
      assert(getData.noiDungMarkdown.includes('Nguyên lý'), 'Nội dung markdown phải chứa dữ liệu giáo viên đã nhập');

      console.log('✅ TEST-STEP5-05: Bảng topic_lesson lưu trữ bài học lý thuyết Bước 1 chuẩn xác, giáo viên cập nhật và học sinh xem được markdown đầy đủ');
    }

    console.log('\n🎉 TẤT CẢ 5 NHÓM TEST BƯỚC 5 ĐỀU ĐẠT 100% TRÊN [chaucaojudge_test]!\n');
    server.close();
    process.exit(0);
  } finally {
    // Dọn dẹp dữ liệu test
    for (const item of testIds) {
      if (item.userId) {
        await pool.query('DELETE FROM exam_session WHERE user_id = $1', [item.userId]).catch(() => {});
        await pool.query('DELETE FROM review_schedule WHERE user_id = $1', [item.userId]).catch(() => {});
        await pool.query('DELETE FROM prediction_answer WHERE user_id = $1', [item.userId]).catch(() => {});
        await pool.query('DELETE FROM submissions WHERE user_id = $1', [item.userId]).catch(() => {});
        await pool.query('DELETE FROM mastery WHERE user_id = $1', [item.userId]).catch(() => {});
        await pool.query('DELETE FROM users WHERE id = $1', [item.userId]).catch(() => {});
      }
      if (item.topicId) {
        await pool.query('DELETE FROM prediction_question WHERE topic_id = $1', [item.topicId]).catch(() => {});
        await pool.query('DELETE FROM topic_lesson WHERE topic_id = $1', [item.topicId]).catch(() => {});
        await pool.query('DELETE FROM problems WHERE topic_id = $1', [item.topicId]).catch(() => {});
      }
    }
    server.close();
    process.exit(0);
  }
}

runStep5Tests().catch(err => {
  console.error('❌ TEST BƯỚC 5 THẤT BẠI:', err);
  process.exit(1);
});
