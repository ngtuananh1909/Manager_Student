/**
 * SCRIPT KHỞI TẠO ĐỀ THI DEMO CHUẨN KHKT CHO PHÒNG THI CHAUCAOJUDGE LAN
 * Sử dụng để tạo dữ liệu sạch ngay trên máy mới chỉ với 1 lệnh:
 *   node seed-demo-contest.cjs
 */

const fs = require('fs');
const path = require('path');
const db = require('./server/db.cjs');
const auth = require('./server/auth.cjs');

async function seedDemoContest() {
  console.log('====================================================');
  console.log('🚀 ĐANG KHỞI TẠO BỘ ĐỀ THI DEMO PHÒNG THI KHKT...');
  console.log('📁 Vị trí Data Dir:', db.DATA_DIR);
  console.log('====================================================');

  // 1. ĐẢM BẢO CÓ LỚP HỌC MẪU
  if (!db.data.classes || db.data.classes.length === 0) {
    db.data.classes = [
      { id: 'cls-demo', name: 'Phòng Thi Demo KHKT', grade: 10 }
    ];
    console.log('✅ Đã tạo lớp mẫu: Phòng Thi Demo KHKT');
  }

  // 2. TẠO HOẶC CẬP NHẬT TÀI KHOẢN GIÁO VIÊN & HỌC SINH MẪU
  const defaultPassword = 'admin'; // Mật khẩu demo dễ nhớ
  const demoHostPass = 'admin';
  const hashedUserPass = await auth.hashPassword(defaultPassword);
  const hashedHostPass = await auth.hashPassword(demoHostPass);

  // Tài khoản Giáo viên (Host)
  let teacherUser = db.getUser('giaovien');
  if (!teacherUser) {
    teacherUser = db.createUser({
      username: 'giaovien',
      passwordHash: hashedHostPass,
      fullName: 'Giáo Viên Coi Thi',
      role: 'host',
      classId: db.data.classes[0].id,
      classes: [db.data.classes[0].id]
    });
    console.log('✅ Đã tạo tài khoản Giáo viên: username "giaovien", password "admin"');
  } else {
    teacherUser.passwordHash = hashedHostPass;
    console.log('ℹ️ Tài khoản Giáo viên "giaovien" đã có sẵn (mật khẩu đặt lại về "admin")');
  }

  // Tài khoản Thí sinh 01 (Máy 2)
  let student1 = db.getUser('thisinh01');
  if (!student1) {
    student1 = db.createUser({
      username: 'thisinh01',
      passwordHash: hashedUserPass,
      fullName: 'Nguyễn Văn Thí Sinh',
      role: 'user',
      sbd: 'TS-001',
      room: 'Phòng 01',
      computerNumber: 'MAY-02',
      classId: db.data.classes[0].id,
      classes: [db.data.classes[0].id]
    });
    console.log('✅ Đã tạo tài khoản Thí sinh 1: username "thisinh01", password "admin"');
  } else {
    student1.passwordHash = hashedUserPass;
    console.log('ℹ️ Tài khoản Thí sinh "thisinh01" đã có sẵn');
  }

  // 3. TẠO 3 BÀI TẬP DEMO KINH ĐIỂN
  const demoProblemsData = [
    {
      code: 'TONG2SO',
      title: 'Tính tổng hai số nguyên',
      difficulty: 'Dễ',
      points: 30,
      timeLimit: 1000,
      memoryLimit: 256,
      category: 'C++11',
      ioMode: 'stdin',
      inputFile: 'TONG2SO.INP',
      outputFile: 'TONG2SO.OUT',
      description: 'Cho hai số nguyên A và B. Hãy tính và in ra tổng S = A + B.',
      statementHtml: `
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6;">
          <h2 style="color: #2563eb; border-bottom: 2px solid #2563eb; padding-bottom: 6px;">BÀI 1: TÍNH TỔNG HAI SỐ (TONG2SO)</h2>
          <p><strong>Điểm số:</strong> 30 điểm | <strong>Giới hạn thời gian:</strong> 1.0 giây | <strong>Giới hạn bộ nhớ:</strong> 256 MB</p>
          <p><strong>Tên file mã nguồn:</strong> <code>TONG2SO.CPP</code> (hoặc <code>TONG2SO.PY</code>)</p>
          <p><strong>Tên file dữ liệu (nếu dùng freopen):</strong> <code>TONG2SO.INP</code> / <code>TONG2SO.OUT</code></p>
          
          <h3 style="color: #1e40af; margin-top: 18px;">1. Đề bài</h3>
          <p>Trong giờ học Tin học, thầy giáo yêu cầu Nam viết một chương trình tính tổng của hai số nguyên $A$ và $B$. Em hãy giúp Nam viết chương trình này.</p>
          
          <h3 style="color: #1e40af;">2. Dữ liệu vào (Input)</h3>
          <ul>
            <li>Gồm một dòng duy nhất chứa hai số nguyên $A$ và $B$ cách nhau bởi dấu cách ($-10^9 \\le A, B \\le 10^9$).</li>
          </ul>

          <h3 style="color: #1e40af;">3. Dữ liệu ra (Output)</h3>
          <ul>
            <li>In ra một số nguyên duy nhất là tổng $A + B$.</li>
          </ul>

          <h3 style="color: #1e40af;">4. Ví dụ mẫu</h3>
          <table border="1" cellpadding="8" style="border-collapse: collapse; width: 100%; border-color: #cbd5e1; margin-bottom: 12px;">
            <tr style="background-color: #f1f5f9;">
              <th style="width: 30%;">TONG2SO.INP</th>
              <th style="width: 30%;">TONG2SO.OUT</th>
              <th>Giải thích</th>
            </tr>
            <tr>
              <td><code>5 7</code></td>
              <td><code>12</code></td>
              <td>$5 + 7 = 12$</td>
            </tr>
            <tr>
              <td><code>-10 15</code></td>
              <td><code>5</code></td>
              <td>$(-10) + 15 = 5$</td>
            </tr>
          </table>

          <h3 style="color: #1e40af;">5. Subtasks & Thang điểm</h3>
          <ul>
            <li><strong>Subtask 1 (40% số điểm):</strong> $0 \\le A, B \\le 10^3$.</li>
            <li><strong>Subtask 2 (30% số điểm):</strong> $-10^6 \\le A, B \\le 10^6$.</li>
            <li><strong>Subtask 3 (30% số điểm):</strong> $-10^9 \\le A, B \\le 10^9$ (Cần lưu ý kiểu dữ liệu).</li>
          </ul>
        </div>
      `,
      samples: [
        { input: "5 7\n", output: "12\n" },
        { input: "-10 15\n", output: "5\n" }
      ],
      sampleCode: `#include <iostream>\nusing namespace std;\n\nint main() {\n    long long a, b;\n    if (cin >> a >> b) {\n        cout << a + b << endl;\n    }\n    return 0;\n}\n`,
      testCases: [
        { id: 'tc-tong-1', name: 'Test 01 (Sample 1)', input: '5 7\n', expectedOutput: '12\n', isSample: true, score: 6 },
        { id: 'tc-tong-2', name: 'Test 02 (Sample 2)', input: '-10 15\n', expectedOutput: '5\n', isSample: true, score: 6 },
        { id: 'tc-tong-3', name: 'Test 03 (Số 0)', input: '0 99\n', expectedOutput: '99\n', isSample: false, score: 6 },
        { id: 'tc-tong-4', name: 'Test 04 (Số âm)', input: '-45 -55\n', expectedOutput: '-100\n', isSample: false, score: 6 },
        { id: 'tc-tong-5', name: 'Test 05 (Số lớn 10^9)', input: '1000000000 1000000000\n', expectedOutput: '2000000000\n', isSample: false, score: 6 }
      ]
    },
    {
      code: 'DEMCHAN',
      title: 'Đếm và tính tổng các số chẵn',
      difficulty: 'Trung bình',
      points: 35,
      timeLimit: 1000,
      memoryLimit: 256,
      category: 'C++11',
      ioMode: 'stdin',
      inputFile: 'DEMCHAN.INP',
      outputFile: 'DEMCHAN.OUT',
      description: 'Cho dãy N số nguyên. Đếm số lượng số chẵn và tính tổng của chúng.',
      statementHtml: `
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6;">
          <h2 style="color: #2563eb; border-bottom: 2px solid #2563eb; padding-bottom: 6px;">BÀI 2: ĐẾM SỐ CHẴN (DEMCHAN)</h2>
          <p><strong>Điểm số:</strong> 35 điểm | <strong>Giới hạn thời gian:</strong> 1.0 giây | <strong>Giới hạn bộ nhớ:</strong> 256 MB</p>
          <p><strong>Tên file mã nguồn:</strong> <code>DEMCHAN.CPP</code> (hoặc <code>DEMCHAN.PY</code>)</p>
          <p><strong>Tên file dữ liệu:</strong> <code>DEMCHAN.INP</code> / <code>DEMCHAN.OUT</code></p>
          
          <h3 style="color: #1e40af; margin-top: 18px;">1. Đề bài</h3>
          <p>Cho dãy gồm $N$ số nguyên $A_1, A_2, \\dots, A_N$. Hãy lập trình xác định trong dãy có bao nhiêu số chẵn và in ra tổng của tất cả các số chẵn đó.</p>
          
          <h3 style="color: #1e40af;">2. Dữ liệu vào (Input)</h3>
          <ul>
            <li>Dòng thứ nhất chứa số nguyên dương $N$ ($1 \\le N \\le 10^5$).</li>
            <li>Dòng thứ hai chứa $N$ số nguyên $A_1, A_2, \\dots, A_N$ ($-10^6 \\le A_i \\le 10^6$).</li>
          </ul>

          <h3 style="color: #1e40af;">3. Dữ liệu ra (Output)</h3>
          <ul>
            <li>In ra hai số nguyên cách nhau một dấu cách: Số lượng số chẵn và Tổng các số chẵn. Nếu không có số chẵn nào, in ra <code>0 0</code>.</li>
          </ul>

          <h3 style="color: #1e40af;">4. Ví dụ mẫu</h3>
          <table border="1" cellpadding="8" style="border-collapse: collapse; width: 100%; border-color: #cbd5e1; margin-bottom: 12px;">
            <tr style="background-color: #f1f5f9;">
              <th style="width: 30%;">DEMCHAN.INP</th>
              <th style="width: 30%;">DEMCHAN.OUT</th>
              <th>Giải thích</th>
            </tr>
            <tr>
              <td><code>5<br>1 2 3 4 5</code></td>
              <td><code>2 6</code></td>
              <td>Có 2 số chẵn là 2 và 4. Tổng là 2 + 4 = 6.</td>
            </tr>
            <tr>
              <td><code>3<br>1 3 5</code></td>
              <td><code>0 0</code></td>
              <td>Không có số chẵn nào.</td>
            </tr>
          </table>
        </div>
      `,
      samples: [
        { input: "5\n1 2 3 4 5\n", output: "2 6\n" },
        { input: "3\n1 3 5\n", output: "0 0\n" }
      ],
      sampleCode: `#include <iostream>\nusing namespace std;\n\nint main() {\n    int n;\n    if (!(cin >> n)) return 0;\n    int cnt = 0;\n    long long sum = 0;\n    for (int i = 0; i < n; i++) {\n        long long x;\n        cin >> x;\n        if (x % 2 == 0) {\n            cnt++;\n            sum += x;\n        }\n    }\n    cout << cnt << " " << sum << endl;\n    return 0;\n}\n`,
      testCases: [
        { id: 'tc-dc-1', name: 'Test 01 (Sample 1)', input: '5\n1 2 3 4 5\n', expectedOutput: '2 6\n', isSample: true, score: 7 },
        { id: 'tc-dc-2', name: 'Test 02 (Toàn lẻ)', input: '3\n1 3 5\n', expectedOutput: '0 0\n', isSample: true, score: 7 },
        { id: 'tc-dc-3', name: 'Test 03 (Toàn chẵn)', input: '4\n2 4 6 8\n', expectedOutput: '4 20\n', isSample: false, score: 7 },
        { id: 'tc-dc-4', name: 'Test 04 (Số âm)', input: '5\n-4 -2 0 1 3\n', expectedOutput: '3 -6\n', isSample: false, score: 7 },
        { id: 'tc-dc-5', name: 'Test 05 (Dãy lớn)', input: '8\n10 15 20 25 30 35 40 45\n', expectedOutput: '4 100\n', isSample: false, score: 7 }
      ]
    },
    {
      code: 'PALIN',
      title: 'Kiểm tra chuỗi đối xứng',
      difficulty: 'Trung bình',
      points: 35,
      timeLimit: 1000,
      memoryLimit: 256,
      category: 'C++11',
      ioMode: 'stdin',
      inputFile: 'PALIN.INP',
      outputFile: 'PALIN.OUT',
      description: 'Kiểm tra xem chuỗi ký tự có đối xứng hay không. In ra YES hoặc NO.',
      statementHtml: `
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6;">
          <h2 style="color: #2563eb; border-bottom: 2px solid #2563eb; padding-bottom: 6px;">BÀI 3: CHUỖI ĐỐI XỨNG (PALIN)</h2>
          <p><strong>Điểm số:</strong> 35 điểm | <strong>Giới hạn thời gian:</strong> 1.0 giây | <strong>Giới hạn bộ nhớ:</strong> 256 MB</p>
          <p><strong>Tên file mã nguồn:</strong> <code>PALIN.CPP</code> (hoặc <code>PALIN.PY</code>)</p>
          <p><strong>Tên file dữ liệu:</strong> <code>PALIN.INP</code> / <code>PALIN.OUT</code></p>
          
          <h3 style="color: #1e40af; margin-top: 18px;">1. Đề bài</h3>
          <p>Một chuỗi ký tự được gọi là <em>đối xứng</em> (Palindrome) nếu ta đọc xuôi hay đọc ngược đều nhận được kết quả như nhau (ví dụ: "radar", "level", "12321"). Cho một chuỗi $S$ chỉ gồm các ký tự chữ cái in thường không có dấu cách. Em hãy viết chương trình kiểm tra xem chuỗi $S$ có phải là chuỗi đối xứng hay không.</p>
          
          <h3 style="color: #1e40af;">2. Dữ liệu vào (Input)</h3>
          <ul>
            <li>Một dòng duy nhất chứa chuỗi $S$ ($1 \\le |S| \\le 1000$).</li>
          </ul>

          <h3 style="color: #1e40af;">3. Dữ liệu ra (Output)</h3>
          <ul>
            <li>In ra <code>YES</code> nếu chuỗi $S$ đối xứng, ngược lại in ra <code>NO</code>.</li>
          </ul>

          <h3 style="color: #1e40af;">4. Ví dụ mẫu</h3>
          <table border="1" cellpadding="8" style="border-collapse: collapse; width: 100%; border-color: #cbd5e1; margin-bottom: 12px;">
            <tr style="background-color: #f1f5f9;">
              <th style="width: 30%;">PALIN.INP</th>
              <th style="width: 30%;">PALIN.OUT</th>
              <th>Giải thích</th>
            </tr>
            <tr>
              <td><code>radar</code></td>
              <td><code>YES</code></td>
              <td>Đọc xuôi và ngược đều là "radar".</td>
            </tr>
            <tr>
              <td><code>chaucao</code></td>
              <td><code>NO</code></td>
              <td>Đọc ngược lại là "oacuahc" khác ban đầu.</td>
            </tr>
          </table>
        </div>
      `,
      samples: [
        { input: "radar\n", output: "YES\n" },
        { input: "chaucao\n", output: "NO\n" }
      ],
      sampleCode: `#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {\n    string s;\n    if (cin >> s) {\n        int l = 0, r = s.length() - 1;\n        bool ok = true;\n        while (l < r) {\n            if (s[l] != s[r]) {\n                ok = false;\n                break;\n            }\n            l++; r--;\n        }\n        if (ok) cout << "YES\\n";\n        else cout << "NO\\n";\n    }\n    return 0;\n}\n`,
      testCases: [
        { id: 'tc-palin-1', name: 'Test 01 (Sample 1)', input: 'radar\n', expectedOutput: 'YES\n', isSample: true, score: 7 },
        { id: 'tc-palin-2', name: 'Test 02 (Sample 2)', input: 'chaucao\n', expectedOutput: 'NO\n', isSample: true, score: 7 },
        { id: 'tc-palin-3', name: 'Test 03 (1 ký tự)', input: 'a\n', expectedOutput: 'YES\n', isSample: false, score: 7 },
        { id: 'tc-palin-4', name: 'Test 04 (Độ dài chẵn)', input: 'noon\n', expectedOutput: 'YES\n', isSample: false, score: 7 },
        { id: 'tc-palin-5', name: 'Test 05 (Chuỗi dài đối xứng)', input: 'abccba\n', expectedOutput: 'YES\n', isSample: false, score: 7 }
      ]
    }
  ];

  const createdProblemIds = [];

  for (const probData of demoProblemsData) {
    // Kiểm tra xem bài đã tồn tại chưa (theo mã code)
    let existing = (db.data.problems || []).find(p => p.code === probData.code);
    if (!existing) {
      existing = db.createProblem(probData);
      console.log(`✅ Đã tạo bài tập mới: [${probData.code}] ${probData.title}`);
    } else {
      // Cập nhật lại thông tin bài tập
      existing.title = probData.title;
      existing.points = probData.points;
      existing.statementHtml = probData.statementHtml;
      existing.samples = probData.samples;
      existing.sampleCode = probData.sampleCode;
      existing.ioMode = probData.ioMode;
      existing.inputFile = probData.inputFile;
      existing.outputFile = probData.outputFile;
      db.setProblemTestCases(existing.id, probData.testCases);
      console.log(`ℹ️ Đã cập nhật bài tập có sẵn: [${probData.code}] ${probData.title}`);
    }
    createdProblemIds.push(existing.id);
  }

  // 4. TẠO KỲ THI DEMO CHUẨN
  const contestTitle = 'HỘI THI KHOA HỌC KỸ THUẬT - DEMO PHÒNG THI';
  let demoContest = (db.data.contests || []).find(c => c.title === contestTitle);

  const startTime = new Date(Date.now() - 10 * 60 * 1000).toISOString(); // Bắt đầu trước 10 phút
  const endTime = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(); // Kéo dài thêm 4 tiếng

  if (!demoContest) {
    demoContest = db.createContest({
      title: contestTitle,
      description: 'Đề thi mẫu phục vụ thuyết trình KHKT: Nộp bài qua LAN, chấm trực tiếp tức thì, giám sát thời gian thực.',
      mode: 'offline',
      scopeType: 'ALL',
      targetGrades: [],
      targetClasses: [],
      targetStudents: [],
      totalScore: 100,
      durationMinutes: 120,
      status: 'running',
      gradingMode: 'direct',
      scoringMode: 'LIVE_BEST',
      problemIds: createdProblemIds,
      antiCheat: {
        preventTabSwitch: true,
        maxTabViolations: 3,
        preventCopyPaste: false
      },
      startTime: startTime,
      endTime: endTime
    });
    console.log(`✅ Đã tạo Kỳ thi Demo: "${contestTitle}" (ID: ${demoContest.id})`);
  } else {
    demoContest.problemIds = createdProblemIds;
    demoContest.status = 'running';
    demoContest.startTime = startTime;
    demoContest.endTime = endTime;
    demoContest.antiCheat = {
      preventTabSwitch: true,
      maxTabViolations: 3,
      preventCopyPaste: false
    };
    console.log(`ℹ️ Đã kích hoạt lại Kỳ thi Demo: "${contestTitle}" (Trạng thái: running)`);
  }

  // Lưu toàn bộ dữ liệu an toàn vào đĩa
  db.save();
  db.flushSync();

  console.log('====================================================');
  console.log('🎉 KHỞI TẠO DỮ LIỆU DEMO THÀNH CÔNG!');
  console.log('----------------------------------------------------');
  console.log('👤 TÀI KHOẢN GIÁO VIÊN: username "giaovien" | pass "admin"');
  console.log('👤 TÀI KHOẢN THÍ SINH:  username "thisinh01" | pass "admin"');
  console.log('🏆 KỲ THI DEMO:         "' + contestTitle + '"');
  console.log('📝 CÁC BÀI TẬP:         1. TONG2SO (30đ)');
  console.log('                        2. DEMCHAN (35đ)');
  console.log('                        3. PALIN   (35đ)');
  console.log('====================================================');
}

seedDemoContest()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('❌ Lỗi khi khởi tạo demo:', err);
    process.exit(1);
  });
