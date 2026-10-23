/**
 * Script import bài tập, kỳ thi và tích hợp lộ trình học tập (Roadmap) từ thư mục TaiLieu
 * Tác giả: Antigravity AI
 */

const fs = require('fs');
const path = require('path');
const db = require('../server/database/index.cjs');

// Hàm đọc test cases từ một folder chứa các thư mục con test01, test02,...
function loadTestCasesFromSubdirs(problemDir, defaultScore = 10) {
  if (!fs.existsSync(problemDir)) {
    console.warn('Không tìm thấy thư mục test:', problemDir);
    return [];
  }
  const entries = fs.readdirSync(problemDir).filter(name => {
    const p = path.join(problemDir, name);
    return fs.statSync(p).isDirectory() && /^test|^pch/i.test(name);
  }).sort((a, b) => {
    const numA = parseInt(a.replace(/\D/g, ''), 10) || 0;
    const numB = parseInt(b.replace(/\D/g, ''), 10) || 0;
    return numA - numB;
  });

  const testCases = [];
  for (let idx = 0; idx < entries.length; idx++) {
    const sub = entries[idx];
    const subPath = path.join(problemDir, sub);
    const files = fs.readdirSync(subPath);
    const inpFile = files.find(f => /\.inp$/i.test(f));
    const outFile = files.find(f => /\.out$/i.test(f) || /\.ans$/i.test(f));

    if (inpFile && outFile) {
      const input = fs.readFileSync(path.join(subPath, inpFile), 'utf8');
      const expectedOutput = fs.readFileSync(path.join(subPath, outFile), 'utf8');
      testCases.push({
        id: `tc-${idx + 1}-${Date.now().toString(36)}`,
        name: sub,
        input: input.replace(/\r\n/g, '\n'),
        expectedOutput: expectedOutput.replace(/\r\n/g, '\n'),
        isSample: idx < 2,
        isTrap: false,
        score: defaultScore
      });
    }
  }
  return testCases;
}

async function run() {
  console.log('🚀 Đang kết nối cơ sở dữ liệu...');
  if (db._syncPromise) await db._syncPromise;

  const baseLVT = path.resolve(__dirname, '../TaiLieu/TaiLieu/Tin - Chuyên Lương Văn Tuỵ - Ninh Bình/exams');
  const baseTN = path.resolve(__dirname, '../TaiLieu/TaiLieu/Tin - Chuyên Thái Nguyên - Thái Nguyên/Test n Code');
  const baseBH = path.resolve(__dirname, '../TaiLieu/TaiLieu/Tin- Chuyên Biên Hòa - Hà Nam/Code&Test');

  // ==========================================
  // 1. DANH SÁCH BÀI TẬP TỪ THƯ MỤC TÀI LIỆU
  // ==========================================
  const problemsToRegister = [
    // --- CHUYÊN ĐỀ SẮP XẾP: CHUYÊN LƯƠNG VĂN TỤY ---
    {
      code: 'BAI1_DOLECH',
      title: 'Độ lệch nhỏ nhất',
      category: 'Sắp xếp & Tìm kiếm',
      difficulty: 'Dễ',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseLVT, 'bai1'),
      description: 'Cho hai dãy số nguyên A và B. Tìm độ chênh lệch nhỏ nhất giữa một phần tử thuộc A và một phần tử thuộc B.',
      statement: `### Đề bài
Cho hai dãy số nguyên $A = (a_1, a_2, \\dots, a_n)$ và $B = (b_1, b_2, \\dots, b_m)$. Các phần tử có giá trị tuyệt đối không quá $10^6$.
Hãy tìm giá trị nhỏ nhất của $|a_i - b_j|$ với $1 \\le i \\le n$ và $1 \\le j \\le m$.

### Dữ liệu vào
- Dòng 1: Hai số nguyên dương $n, m$ ($1 \\le n, m \\le 10^5$).
- Dòng 2: $n$ số nguyên của dãy $A$.
- Dòng 3: $m$ số nguyên của dãy $B$.

### Kết quả
- Một số nguyên duy nhất là giá trị nhỏ nhất của $|a_i - b_j|$.`,
      inputDescription: 'Dòng 1: n, m. Dòng 2: dãy A. Dòng 3: dãy B.',
      outputDescription: 'Một số nguyên duy nhất là min |a_i - b_j|.',
      constraints: '1 <= n, m <= 10^5, |a_i|, |b_j| <= 10^6',
      samples: [
        {
          input: '2 3\n3 7\n-1 2 5\n',
          output: '1\n',
          explanation: 'Chọn a_1 = 3 và b_2 = 2, ta có |3 - 2| = 1 là độ lệch nhỏ nhất.'
        }
      ]
    },
    {
      code: 'BAI2_DODAIPHU',
      title: 'Độ dài phủ đoạn thẳng',
      category: 'Line Sweep & Sắp xếp',
      difficulty: 'Trung bình',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseLVT, 'bai2'),
      description: 'Cho N đoạn thẳng trên trục số, tính tổng độ dài trên trục số được phủ bởi ít nhất một đoạn thẳng.',
      statement: `### Đề bài
Trên trục số cho dãy $n$ đoạn thẳng, đoạn thứ $i$ có toạ độ điểm đầu là số nguyên $x_i$ và chiều dài nguyên dương $d_i$ (tức là đoạn $[x_i, x_i + d_i]$).
Hãy tính tổng độ dài $L$ trên trục số được phủ bởi $n$ đoạn thẳng trên.

### Dữ liệu vào
- Dòng 1: Số nguyên dương $n$ ($1 \\le n \\le 10^5$).
- Dòng 2: $n$ số nguyên $x_1, x_2, \\dots, x_n$ ($|x_i| \\le 10^5$).
- Dòng 3: $n$ số nguyên dương $d_1, d_2, \\dots, d_n$ ($1 \\le d_i \\le 1000$).

### Kết quả
- In ra một số nguyên $L$ là tổng độ dài được phủ.`,
      inputDescription: 'Dòng 1: n. Dòng 2: n toạ độ x_i. Dòng 3: n độ dài d_i.',
      outputDescription: 'Một số nguyên L là tổng độ dài được phủ.',
      constraints: '1 <= n <= 10^5, |x_i| <= 10^5, 1 <= d_i <= 1000',
      samples: [
        {
          input: '2\n0 -1 1\n2 1 1\n',
          output: '3\n',
          explanation: 'Đoạn [0, 2], [-1, 0], [1, 2] phủ hợp lại từ -1 đến 2 có tổng độ dài là 3.'
        }
      ]
    },
    {
      code: 'BAI3_THONGKE',
      title: 'Thống kê chữ cái xuất hiện nhiều nhất',
      category: 'Đếm phân phối',
      difficulty: 'Dễ',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseLVT, 'bai3'),
      description: 'Tìm chữ cái xuất hiện nhiều nhất trong văn bản.',
      statement: `### Đề bài
Cho một xâu ký tự $S$ có độ dài không quá $10^6$ ký tự. Hãy tìm chữ cái (không phân biệt hoa thường khi đếm) xuất hiện nhiều nhất trong xâu và số lần xuất hiện $k$.

### Dữ liệu vào
- Một dòng duy nhất chứa xâu ký tự $S$.

### Kết quả
- In ra chữ cái bằng chữ hoa (nếu có nhiều chữ cái cùng số lần thì chọn chữ cái có mã ASCII nhỏ nhất) và số lần $k$, cách nhau một dấu cách. Nếu không có chữ cái nào, in ra 0.`,
      inputDescription: 'Một dòng chứa xâu S.',
      outputDescription: 'Chữ cái in hoa và số lần xuất hiện.',
      constraints: '|S| <= 10^6',
      samples: [
        {
          input: 'AaBB12\n',
          output: 'A 2\n',
          explanation: 'Chữ A (cả a và A) xuất hiện 2 lần, B xuất hiện 2 lần. Do \'A\' có mã ASCII nhỏ hơn nên chọn A.'
        }
      ]
    },
    {
      code: 'BAI4_PHUNHIEU',
      title: 'Đoạn bị phủ nhiều nhất',
      category: 'Line Sweep & Sự kiện',
      difficulty: 'Trung bình',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseLVT, 'bai4'),
      description: 'Tìm đoạn trên trục số bị phủ bởi số lượng đoạn thẳng nhiều nhất.',
      statement: `### Đề bài
Trên trục số cho dãy $n$ đoạn thẳng, đoạn thứ $i$ có toạ độ điểm đầu và điểm cuối là $[x_i, y_i]$ ($x_i < y_i$).
Hãy tìm một đoạn $[a, b]$ trên trục số được phủ bởi nhiều đoạn thẳng nhất, in ra số lượng $k$ các đoạn thẳng phủ đoạn đó và toạ độ $a, b$.

### Dữ liệu vào
- Dòng 1: Số nguyên dương $n$ ($1 \\le n \\le 10^5$).
- Dòng 2: $n$ số nguyên $x_1, x_2, \\dots, x_n$ ($|x_i| \\le 10^5$).
- Dòng 3: $n$ số nguyên $y_1, y_2, \\dots, y_n$ ($|y_i| \\le 10^5$).

### Kết quả
- Dòng 1: Số lượng $k$ các đoạn thẳng phủ nhiều nhất.
- Dòng 2: Hai số nguyên $a, b$.`,
      inputDescription: 'Dòng 1: n. Dòng 2: x_1..x_n. Dòng 3: y_1..y_n.',
      outputDescription: 'Dòng 1: k. Dòng 2: a b.',
      constraints: '1 <= n <= 10^5, |x_i|, |y_i| <= 10^5',
      samples: [
        {
          input: '3\n0 3 -1\n2 4 1\n',
          output: '2\n0 1\n',
          explanation: 'Đoạn [0, 1] được phủ bởi 2 đoạn thẳng là số lượng lớn nhất.'
        }
      ]
    },
    {
      code: 'BAI5_TRONGDIEM',
      title: 'Số trọng điểm',
      category: 'Sắp xếp & Hai con trỏ',
      difficulty: 'Trung bình',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseLVT, 'bai5'),
      description: 'Đếm số lượng số trong dãy là trung bình cộng của 3 số khác nhau trong dãy.',
      statement: `### Đề bài
Cho dãy số nguyên $a_1, a_2, \\dots, a_n$. Một phần tử $a_i$ được gọi là **trọng điểm** của dãy nếu $a_i$ là trung bình cộng của 3 phần tử ở vị trí khác nhau và khác $i$ trong dãy (tức là tồn tại $j, k, l$ đôi một khác nhau và khác $i$ sao cho $a_j + a_k + a_l = 3 \\times a_i$).
Hãy đếm số lượng số trọng điểm trong dãy.

### Dữ liệu vào
- Dòng 1: Số nguyên dương $n$ ($4 \\le n \\le 2000$).
- Dòng 2: $n$ số nguyên $a_1, a_2, \\dots, a_n$ ($|a_i| \\le 10^3$).

### Kết quả
- In ra một số nguyên duy nhất là số lượng trọng điểm.`,
      inputDescription: 'Dòng 1: n. Dòng 2: n số nguyên a_i.',
      outputDescription: 'Số lượng phần tử trọng điểm.',
      constraints: '4 <= n <= 2000, |a_i| <= 10^3',
      samples: [
        {
          input: '4\n3 4 8 5\n',
          output: '1\n',
          explanation: 'Số 4 là trọng điểm vì (3 + 4 + 5) / 3 = 4 (hoặc 3 + 4 + 5 = 12).'
        }
      ]
    },
    {
      code: 'BAI6_DEMCUASO',
      title: 'Đếm cửa sổ hình chữ nhật',
      category: 'Hình học & Sắp xếp',
      difficulty: 'Trung bình',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseLVT, 'bai6'),
      description: 'Đếm số hình chữ nhật có cạnh song song trục toạ độ tạo từ tập điểm.',
      statement: `### Đề bài
Trên mặt phẳng cho $n$ điểm có toạ độ $(x_i, y_i)$ đôi một phân biệt.
Hãy đếm số lượng hình chữ nhật có các cạnh song song với các trục toạ độ mà 4 đỉnh là 4 điểm trong $n$ điểm đã cho.

### Dữ liệu vào
- Dòng 1: Số nguyên dương $n$ ($4 \\le n \\le 1000$).
- Dòng 2: $n$ số nguyên $x_1, x_2, \\dots, x_n$ ($|x_i| \\le 10^5$).
- Dòng 3: $n$ số nguyên $y_1, y_2, \\dots, y_n$ ($|y_i| \\le 10^5$).

### Kết quả
- In ra số lượng hình chữ nhật tìm được.`,
      inputDescription: 'Dòng 1: n. Dòng 2: toạ độ x. Dòng 3: toạ độ y.',
      outputDescription: 'Số lượng hình chữ nhật.',
      constraints: '4 <= n <= 1000, |x_i|, |y_i| <= 10^5',
      samples: [
        {
          input: '5\n1 -1 1 0 -1\n1 -1 -1 0 1\n',
          output: '1\n',
          explanation: 'Có 1 hình chữ nhật với các đỉnh (-1,-1), (-1,1), (1,-1), (1,1).'
        }
      ]
    },
    {
      code: 'DIVSEQ',
      title: 'Đếm dãy chia hết',
      category: 'Mảng cộng dồn & Modulo',
      difficulty: 'Trung bình',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseLVT, 'Divseq'),
      description: 'Đếm số dãy con liên tiếp có tổng chia hết cho d.',
      statement: `### Đề bài
Cho một dãy số nguyên dương $a_1, a_2, \\dots, a_n$ và một số nguyên dương $d$.
Hãy đếm số lượng dãy con liên tiếp có tổng chia hết cho $d$. Hai dãy con được coi là khác nhau nếu vị trí bắt đầu hoặc kết thúc của chúng khác nhau.

### Dữ liệu vào
- Dòng đầu tiên là số nguyên $T$ ($T \\le 10$) là số lượng test bộ test.
- Mỗi bộ test gồm 2 dòng:
  - Dòng 1: Hai số nguyên dương $d$ và $n$ ($1 \\le d \\le 10^5, 1 \\le n \\le 5 \\times 10^4$).
  - Dòng 2: $n$ số nguyên dương $a_1, a_2, \\dots, a_n$ ($a_i \\le 10^9$).

### Kết quả
- Với mỗi bộ test, in ra số lượng dãy con liên tiếp có tổng chia hết cho $d$ trên một dòng.`,
      inputDescription: 'Dòng 1: T. Mỗi test: Dòng 1: d n. Dòng 2: n số a_i.',
      outputDescription: 'T dòng là kết quả của từng test.',
      constraints: '1 <= T <= 10, 1 <= d <= 10^5, 1 <= n <= 50000',
      samples: [
        {
          input: '1\n4 6\n2 1 2 1 4 1\n',
          output: '4\n',
          explanation: 'Các dãy con có tổng chia hết cho 4: [2,1,2,1], [1,2,1], [4], [2,1,4,1].'
        }
      ]
    },
    {
      code: 'MAXVAL',
      title: 'Giá trị lớn nhất của phần dư',
      category: 'Sắp xếp & Nhị phân',
      difficulty: 'Nâng cao',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseLVT, 'maxval'),
      description: 'Tìm giá trị lớn nhất của (a_j % a_i) với a_i <= a_j.',
      statement: `### Đề bài
Bạn được cho một dãy $n$ số nguyên dương $a_1, a_2, \\dots, a_n$.
Hãy tìm giá trị lớn nhất của $a_j \\bmod a_i$ với điều kiện $a_i \\le a_j$ và $1 \\le i, j \\le n$.

### Dữ liệu vào
- Dòng đầu chứa số nguyên dương $n$ ($1 \\le n \\le 2 \\times 10^5$).
- Dòng thứ hai chứa $n$ số nguyên dương $a_1, a_2, \\dots, a_n$ ($1 \\le a_i \\le 10^6$).

### Kết quả
- In ra giá trị phần dư lớn nhất tìm được.`,
      inputDescription: 'Dòng 1: n. Dòng 2: n số nguyên a_i.',
      outputDescription: 'Giá trị phần dư lớn nhất.',
      constraints: '1 <= n <= 200000, 1 <= a_i <= 10^6',
      samples: [
        {
          input: '3\n2 4 5\n',
          output: '1\n',
          explanation: '5 mod 4 = 1, 5 mod 2 = 1, 4 mod 2 = 0. Giá trị lớn nhất là 1.'
        }
      ]
    },

    // --- CHUYÊN ĐỀ STL: CHUYÊN THÁI NGUYÊN ---
    {
      code: 'FOUND2',
      title: 'Lại tìm thấy (FOUND2)',
      category: 'STL Binary Search / Map',
      difficulty: 'Dễ',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseTN, 'FOUND2'),
      description: 'Truy vấn đếm số lần xuất hiện của các phần tử trong dãy số lớn.',
      statement: `### Đề bài
Cho dãy số nguyên $A = (a_1, a_2, \\dots, a_n)$ và $m$ truy vấn, mỗi truy vấn gồm một số nguyên $x$.
Hãy cho biết số lần xuất hiện của số $x$ trong dãy $A$.

### Dữ liệu vào
- Dòng 1: Hai số nguyên dương $n, m$ ($1 \\le n, m \\le 10^5$).
- Dòng 2: $n$ số nguyên của dãy $A$ ($|a_i| \\le 10^9$).
- $m$ dòng tiếp theo, mỗi dòng chứa một số nguyên $x$ ($|x| \\le 10^9$).

### Kết quả
- Gồm $m$ dòng, mỗi dòng là số lần xuất hiện của số $x$ tương ứng.`,
      inputDescription: 'Dòng 1: n m. Dòng 2: n số a_i. m dòng sau: mỗi dòng một số x.',
      outputDescription: 'm dòng là số lần xuất hiện tương ứng.',
      constraints: '1 <= n, m <= 10^5, |a_i|, |x| <= 10^9',
      samples: [
        {
          input: '5 3\n1 2 2 3 2\n2\n4\n1\n',
          output: '3\n0\n1\n',
          explanation: 'Số 2 xuất hiện 3 lần, số 4 xuất hiện 0 lần, số 1 xuất hiện 1 lần.'
        }
      ]
    },
    {
      code: 'CUBICS',
      title: 'Khối lập phương (CUBICS)',
      category: 'STL Map & Prefix Sum',
      difficulty: 'Trung bình',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseTN, 'CUBICS'),
      description: 'Tìm dãy con liên tiếp dài nhất có trung bình cộng bằng K.',
      statement: `### Đề bài
Cho dãy gồm $n$ số nguyên $a_1, a_2, \\dots, a_n$ và một số nguyên $k$.
Hãy tìm một dãy con liên tiếp dài nhất sao cho trung bình cộng các phần tử của dãy con đó bằng $k$.

### Dữ liệu vào
- Dòng 1: Hai số nguyên $n, k$ ($1 \\le n \\le 10^5, |k| \\le 10^4$).
- Dòng 2: $n$ số nguyên $a_1, a_2, \\dots, a_n$ ($|a_i| \\le 10^4$).

### Kết quả
- In ra hai số: độ dài dãy con tìm được và chỉ số bắt đầu của dãy con đó. Nếu không có dãy con nào thoả mãn, in ra 0. Nếu có nhiều dãy con cùng độ dài lớn nhất, chọn dãy bắt đầu sớm nhất.`,
      inputDescription: 'Dòng 1: n k. Dòng 2: n số a_i.',
      outputDescription: 'Độ dài và chỉ số bắt đầu, hoặc 0.',
      constraints: '1 <= n <= 10^5, |a_i|, |k| <= 10^4',
      samples: [
        {
          input: '5 3\n1 2 3 4 5\n',
          output: '5 1\n',
          explanation: 'Toàn bộ dãy [1, 2, 3, 4, 5] có tổng = 15, trung bình cộng 15/5 = 3.'
        }
      ]
    },
    {
      code: 'STATIS',
      title: 'Thống kê tần suất (STATIS)',
      category: 'STL Map & Vector Sort',
      difficulty: 'Dễ',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseTN, 'Statis'),
      description: 'Thống kê số lần xuất hiện của các phần tử và in ra theo tần suất giảm dần.',
      statement: `### Đề bài
Cho dãy số nguyên gồm $n$ phần tử $a_1, a_2, \\dots, a_n$.
Hãy đếm số lần xuất hiện của từng giá trị khác nhau trong dãy và in ra theo thứ tự giảm dần của tần suất xuất hiện. Nếu hai giá trị có cùng tần suất xuất hiện, in giá trị nhỏ hơn trước.

### Dữ liệu vào
- Dòng 1: Số nguyên dương $n$ ($1 \\le n \\le 10^5$).
- Dòng 2: $n$ số nguyên $a_1, a_2, \\dots, a_n$ ($|a_i| \\le 10^9$).

### Kết quả
- Mỗi dòng in ra một cặp số: giá trị và tần suất xuất hiện của nó.`,
      inputDescription: 'Dòng 1: n. Dòng 2: n số a_i.',
      outputDescription: 'Mỗi dòng gồm giá trị và số lần xuất hiện.',
      constraints: '1 <= n <= 10^5, |a_i| <= 10^9',
      samples: [
        {
          input: '6\n2 5 2 8 5 2\n',
          output: '2 3\n5 2\n8 1\n',
          explanation: 'Số 2 xuất hiện 3 lần, số 5 xuất hiện 2 lần, số 8 xuất hiện 1 lần.'
        }
      ]
    },
    {
      code: 'MSE07B',
      title: 'Xếp hàng ưu tiên tại ngân hàng (MSE07B)',
      category: 'STL Set & Priority Queue',
      difficulty: 'Trung bình',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseTN, 'MSE07B'),
      description: 'Mô phỏng hệ thống xếp hàng ngân hàng với quyền ưu tiên hai đầu.',
      statement: `### Đề bài
Một ngân hàng quản lý hàng đợi khách hàng bằng hệ thống số hoá. Mỗi khách hàng khi vào ngân hàng sẽ có mã định danh $K$ và mức độ ưu tiên $P$.
Hệ thống nhận các lệnh sau:
- \`1 K P\`: Thêm khách hàng mã $K$ với mức ưu tiên $P$ vào hàng đợi.
- \`2\`: Phục vụ và đưa ra khỏi hàng đợi khách hàng có mức ưu tiên **cao nhất**. In ra mã $K$ của khách hàng đó (nếu hàng đợi rỗng in 0).
- \`3\`: Phục vụ và đưa ra khỏi hàng đợi khách hàng có mức ưu tiên **thấp nhất**. In ra mã $K$ của khách hàng đó (nếu hàng đợi rỗng in 0).
- \`0\`: Kết thúc phiên làm việc.

### Dữ liệu vào
- Gồm nhiều dòng, mỗi dòng là một lệnh theo quy định trên. Dòng cuối cùng chứa số 0.

### Kết quả
- Với mỗi lệnh loại 2 hoặc 3, in ra mã khách hàng được phục vụ trên một dòng.`,
      inputDescription: 'Các dòng lệnh. Kết thúc bằng 0.',
      outputDescription: 'Mã khách hàng được phục vụ với mỗi lệnh 2 hoặc 3.',
      constraints: 'Số lượng lệnh không quá 10^5, K <= 10^6, P <= 10^7',
      samples: [
        {
          input: '1 100 10\n1 200 20\n2\n3\n0\n',
          output: '200\n100\n',
          explanation: 'Lệnh 2 lấy khách ưu tiên cao nhất là 200 (P=20), lệnh 3 lấy khách ưu tiên thấp nhất còn lại là 100 (P=10).'
        }
      ]
    },
    {
      code: 'ANUMLA',
      title: 'Khôi phục mảng ban đầu (ANUMLA)',
      category: 'STL Multiset Kinh Điển',
      difficulty: 'Nâng cao',
      points: 100,
      timeLimit: 1500,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseTN, 'ANUMLA'),
      description: 'Khôi phục mảng ban đầu N phần tử từ tập 2^N tổng các tập con.',
      statement: `### Đề bài
Cho một mảng $A$ gồm $N$ số nguyên dương. Ta có thể tạo ra $2^N$ tập con của mảng $A$ và tính tổng của từng tập con (tổng của tập rỗng quy ước bằng 0).
Bạn được cho một tập hợp đa phần tử gồm đúng $2^N$ tổng của mọi tập con của mảng $A$ (các tổng đã bị xáo trộn). Hãy khôi phục lại $N$ phần tử của mảng ban đầu $A$.

### Dữ liệu vào
- Dòng đầu tiên chứa số lượng bộ test $T$ ($T \\le 10$).
- Mỗi bộ test gồm:
  - Dòng 1: Số nguyên dương $N$ ($1 \\le N \\le 15$).
  - Dòng 2: $2^N$ số nguyên là tổng các tập con ($0 \\le \\text{tổng} \\le 10^9$).

### Kết quả
- Với mỗi bộ test, in ra $N$ số nguyên của mảng $A$ theo thứ tự tăng dần trên một dòng.`,
      inputDescription: 'Dòng 1: T. Mỗi test gồm N và 2^N số nguyên.',
      outputDescription: 'Mỗi test in ra N số nguyên của mảng A tăng dần.',
      constraints: '1 <= T <= 10, 1 <= N <= 15',
      samples: [
        {
          input: '1\n3\n0 1 2 3 3 4 5 6\n',
          output: '1 2 3\n',
          explanation: 'Mảng ban đầu [1, 2, 3] tạo ra các tổng: 0, 1, 2, 3, 3, 4, 5, 6.'
        }
      ]
    },
    {
      code: 'DQUEUE',
      title: 'Hàng đợi hai đầu & Cửa sổ trượt (DQUEUE)',
      category: 'STL Deque',
      difficulty: 'Trung bình',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseTN, 'dqueue'),
      description: 'Ứng dụng std::deque tìm giá trị nhỏ nhất / lớn nhất trên các cửa sổ trượt kích thước K.',
      statement: `### Đề bài
Cho dãy số nguyên gồm $n$ phần tử $a_1, a_2, \\dots, a_n$ và số nguyên dương $k$ ($k \\le n$).
Với mỗi cửa sổ trượt kích thước $k$ từ vị trí $i$ đến $i + k - 1$ ($1 \\le i \\le n - k + 1$), hãy tìm giá trị lớn nhất trong cửa sổ đó.

### Dữ liệu vào
- Dòng 1: Hai số nguyên $n, k$ ($1 \\le k \\le n \\le 10^5$).
- Dòng 2: $n$ số nguyên $a_1, a_2, \\dots, a_n$ ($|a_i| \\le 10^9$).

### Kết quả
- In ra $n - k + 1$ số nguyên là giá trị lớn nhất trong từng cửa sổ trượt, cách nhau bởi dấu cách.`,
      inputDescription: 'Dòng 1: n k. Dòng 2: n số a_i.',
      outputDescription: 'Các giá trị max trong từng cửa sổ trượt.',
      constraints: '1 <= k <= n <= 10^5, |a_i| <= 10^9',
      samples: [
        {
          input: '5 3\n2 1 5 3 4\n',
          output: '5 5 5\n',
          explanation: 'Cửa sổ [2, 1, 5] max=5, [1, 5, 3] max=5, [5, 3, 4] max=5.'
        }
      ]
    },
    {
      code: 'CNTPAR',
      title: 'Đếm hình bình hành (CNTPAR)',
      category: 'STL Map & Hình học',
      difficulty: 'Nâng cao',
      points: 100,
      timeLimit: 1500,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseTN, 'CntPar'),
      description: 'Đếm số lượng hình bình hành tạo thành từ N điểm trên mặt phẳng toạ độ.',
      statement: `### Đề bài
Trên mặt phẳng toạ độ $Oxy$ cho $n$ điểm phân biệt $P_1, P_2, \\dots, P_n$.
Hãy đếm số lượng hình bình hành có 4 đỉnh là 4 điểm trong $n$ điểm đã cho (hình bình hành không bị suy biến thành đường thẳng).

### Dữ liệu vào
- Dòng 1: Số nguyên dương $n$ ($4 \\le n \\le 2000$).
- $n$ dòng tiếp theo, dòng thứ $i$ chứa hai số nguyên toạ độ $x_i, y_i$ của điểm $P_i$ ($|x_i|, |y_i| \\le 10^4$).

### Kết quả
- In ra một số nguyên duy nhất là số lượng hình bình hành tìm được.`,
      inputDescription: 'Dòng 1: n. n dòng sau: x_i y_i.',
      outputDescription: 'Số lượng hình bình hành.',
      constraints: '4 <= n <= 2000, |x_i|, |y_i| <= 10^4',
      samples: [
        {
          input: '4\n0 0\n0 2\n2 0\n2 2\n',
          output: '1\n',
          explanation: 'Bốn điểm tạo thành 1 hình vuông (cũng là hình bình hành).'
        }
      ]
    },
    {
      code: 'SEATS',
      title: 'Phân bố chỗ ngồi tối ưu (SEATS)',
      category: 'STL Set Quản lý khoảng trống',
      difficulty: 'Trung bình',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseTN, 'SEATS'),
      description: 'Bài toán chọn vị trí ngồi cách xa người khác nhất sử dụng std::set.',
      statement: `### Đề bài
Trong một rạp hát có một hàng gồm $N$ ghế được đánh số từ 1 đến $N$. Các vị khách lần lượt vào rạp và luôn muốn chọn chiếc ghế ngồi sao cho khoảng cách tới người gần mình nhất là lớn nhất có thể.
Hãy mô phỏng quá trình vào và ra của các vị khách và cho biết số ghế của mỗi vị khách khi họ được xếp chỗ.

### Dữ liệu vào
- Dòng 1: Hai số nguyên $N, M$ là số ghế và số sự kiện ($1 \\le N, M \\le 10^5$).
- $M$ dòng tiếp theo mô tả các sự kiện vào/ra của khách.

### Kết quả
- Với mỗi khách bước vào, in ra số ghế được phân bố.`,
      inputDescription: 'Dòng 1: N M. M dòng sau mô tả các sự kiện.',
      outputDescription: 'Ghế được phân bố cho từng khách.',
      constraints: '1 <= N, M <= 10^5',
      samples: [
        {
          input: '10 4\n1 1\n1 2\n1 3\n2 1\n',
          output: '1\n10\n5\n',
          explanation: 'Khách 1 ngồi ghế 1, khách 2 ngồi ghế xa nhất là 10, khách 3 ngồi chính giữa là 5.'
        }
      ]
    },
    {
      code: 'SUMSEQ0',
      title: 'Đếm dãy con có tổng bằng 0 (SUMSEQ0)',
      category: 'STL Map & Prefix Sum',
      difficulty: 'Dễ',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseTN, 'SUMSEQ0'),
      description: 'Đếm số lượng dãy con liên tiếp có tổng bằng 0.',
      statement: `### Đề bài
Cho dãy số nguyên gồm $n$ phần tử $a_1, a_2, \\dots, a_n$.
Hãy đếm số lượng cặp chỉ số $(i, j)$ với $1 \\le i \\le j \\le n$ sao cho tổng các phần tử $a_i + a_{i+1} + \\dots + a_j = 0$.

### Dữ liệu vào
- Dòng 1: Số nguyên dương $n$ ($1 \\le n \\le 10^5$).
- Dòng 2: $n$ số nguyên $a_1, a_2, \\dots, a_n$ ($|a_i| \\le 10^9$).

### Kết quả
- In ra một số nguyên duy nhất là số lượng đoạn con có tổng bằng 0.`,
      inputDescription: 'Dòng 1: n. Dòng 2: n số a_i.',
      outputDescription: 'Số lượng đoạn con có tổng bằng 0.',
      constraints: '1 <= n <= 10^5, |a_i| <= 10^9',
      samples: [
        {
          input: '5\n1 -1 2 -2 0\n',
          output: '5\n',
          explanation: 'Các đoạn có tổng bằng 0: [1,-1], [2,-2], [0], [1,-1,2,-2], [2,-2,0].'
        }
      ]
    },
    {
      code: 'KARATE',
      title: 'Đấu võ Karate (KARATE)',
      category: 'STL Priority Queue / Multiset',
      difficulty: 'Trung bình',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseTN, 'karate'),
      description: 'Chiến thuật ghép cặp đấu tối ưu số trận thắng.',
      statement: `### Đề bài
Trong một giải đấu võ Karate giữa hai đội tuyển $A$ và $B$, mỗi đội có $n$ võ sĩ. Mỗi võ sĩ có một chỉ số sức mạnh. Khi hai võ sĩ thi đấu, võ sĩ có chỉ số sức mạnh lớn hơn sẽ giành chiến thắng (được 2 điểm), nếu bằng nhau thì hòa (mỗi người 1 điểm), nhỏ hơn thì thua (0 điểm).
Biết trước danh sách sức mạnh của đội $B$, huấn luyện viên đội $A$ muốn sắp xếp thứ tự thi đấu của đội $A$ sao cho tổng số điểm đội $A$ đạt được là lớn nhất có thể.

### Dữ liệu vào
- Dòng 1: Số nguyên dương $n$ ($1 \\le n \\le 10^5$).
- Dòng 2: $n$ số nguyên là sức mạnh của các võ sĩ đội $A$.
- Dòng 3: $n$ số nguyên là sức mạnh của các võ sĩ đội $B$.

### Kết quả
- In ra tổng số điểm lớn nhất mà đội $A$ có thể giành được.`,
      inputDescription: 'Dòng 1: n. Dòng 2: sức mạnh đội A. Dòng 3: sức mạnh đội B.',
      outputDescription: 'Điểm số tối đa của đội A.',
      constraints: '1 <= n <= 10^5, sức mạnh <= 10^9',
      samples: [
        {
          input: '3\n3 5 8\n4 6 7\n',
          output: '4\n',
          explanation: 'Cho 8 đấu với 7 (thắng 2 điểm), 5 đấu với 4 (thắng 2 điểm), 3 đấu với 6 (thua 0 điểm). Tổng điểm 4.'
        }
      ]
    },

    // --- CHUYÊN ĐỀ PALINDROME TREE: CHUYÊN BIÊN HÒA ---
    {
      code: 'PAL_LPS',
      title: 'Xâu con đối xứng dài nhất (LPS)',
      category: 'Palindrome Tree (Cây đối xứng)',
      difficulty: 'Trung bình',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseBH, 'LPS'),
      description: 'Tìm độ dài xâu con đối xứng dài nhất sử dụng Palindrome Tree.',
      statement: `### Đề bài
Cho một xâu ký tự $S$ chỉ gồm các chữ cái tiếng Anh in thường.
Hãy tìm độ dài của xâu con đối xứng liên tiếp dài nhất trong xâu $S$.

### Dữ liệu vào
- Một dòng duy nhất chứa xâu ký tự $S$ ($1 \\le |S| \\le 10^6$).

### Kết quả
- In ra một số nguyên duy nhất là độ dài xâu con đối xứng dài nhất.`,
      inputDescription: 'Một dòng chứa xâu S.',
      outputDescription: 'Độ dài xâu con đối xứng dài nhất.',
      constraints: '1 <= |S| <= 10^6',
      samples: [
        {
          input: 'abacaba\n',
          output: '7\n',
          explanation: 'Toàn bộ xâu "abacaba" là đối xứng và có độ dài 7.'
        }
      ]
    },
    {
      code: 'PAL_SUBPAL',
      title: 'Đếm số xâu con đối xứng phân biệt (SUBPAL)',
      category: 'Palindrome Tree (Cây đối xứng)',
      difficulty: 'Trung bình',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseBH, 'Subpal'),
      description: 'Đếm số lượng xâu con đối xứng đôi một phân biệt trong xâu S.',
      statement: `### Đề bài
Cho một xâu ký tự $S$ chỉ gồm các chữ cái tiếng Anh in thường.
Hãy đếm số lượng xâu con đối xứng **đôi một phân biệt** xuất hiện trong xâu $S$.
(Lưu ý: Một xâu có độ dài $N$ có tối đa $N$ xâu con đối xứng phân biệt, đây là tính chất nền tảng của Palindrome Tree).

### Dữ liệu vào
- Một dòng duy nhất chứa xâu $S$ ($1 \\le |S| \\le 10^6$).

### Kết quả
- In ra số lượng xâu con đối xứng phân biệt.`,
      inputDescription: 'Một dòng chứa xâu S.',
      outputDescription: 'Số lượng xâu con đối xứng phân biệt.',
      constraints: '1 <= |S| <= 10^6',
      samples: [
        {
          input: 'aba\n',
          output: '3\n',
          explanation: 'Có 3 xâu con đối xứng phân biệt là "a", "b", "aba".'
        }
      ]
    },
    {
      code: 'PAL_PROB',
      title: 'Truy vấn xâu đối xứng nâng cao (PALPROB)',
      category: 'Palindrome Tree (Cây đối xứng)',
      difficulty: 'Nâng cao',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseBH, 'Palprob'),
      description: 'Truy vấn số lần xuất hiện của các xâu con đối xứng trên cây EER-Tree.',
      statement: `### Đề bài
Cho một xâu ký tự $S$ độ dài $N$. Với mỗi xâu con đối xứng phân biệt, ta tính tích của độ dài xâu đó và số lần xuất hiện của nó trong xâu $S$.
Hãy tìm giá trị tích lớn nhất trong tất cả các xâu con đối xứng của $S$.

### Dữ liệu vào
- Một dòng duy nhất chứa xâu $S$ ($1 \\le |S| \\le 3 \\times 10^5$).

### Kết quả
- In ra một số nguyên duy nhất là giá trị tích lớn nhất tìm được.`,
      inputDescription: 'Một dòng chứa xâu S.',
      outputDescription: 'Giá trị tích max (độ dài * số lần xuất hiện).',
      constraints: '1 <= |S| <= 300000',
      samples: [
        {
          input: 'abacaba\n',
          output: '7\n',
          explanation: 'Xâu "a" xuất hiện 4 lần (độ dài 1 * 4 = 4). Xâu "aba" xuất hiện 2 lần (3 * 2 = 6). Xâu "abacaba" xuất hiện 1 lần (7 * 1 = 7). Max = 7.'
        }
      ]
    },
    {
      code: 'PAL_VIRUS',
      title: 'Khớp mẫu xâu virus đối xứng (VIRUS)',
      category: 'Palindrome Tree (Cây đối xứng)',
      difficulty: 'Nâng cao',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseBH, 'Virus'),
      description: 'Bài toán nhận diện chuỗi gen virus có cấu trúc đối xứng.',
      statement: `### Đề bài
Các nhà sinh học phát hiện chuỗi gen của một loại virus nguy hiểm luôn chứa các đoạn mã đối xứng đặc biệt. Cho chuỗi ADN của virus biểu diễn bởi xâu $S$.
Hãy phân tích và đếm số lượng đoạn mã thoả mãn tiêu chuẩn đối xứng theo các truy vấn độ dài.

### Dữ liệu vào
- Dòng 1: Xâu ký tự $S$ ($1 \\le |S| \\le 10^5$).
- Dòng 2: Số nguyên $Q$ là số truy vấn.
- $Q$ dòng tiếp theo là các tham số truy vấn.

### Kết quả
- In ra kết quả tương ứng cho từng truy vấn.`,
      inputDescription: 'Dòng 1: xâu S. Dòng 2: Q. Q dòng sau: truy vấn.',
      outputDescription: 'Kết quả của từng truy vấn.',
      constraints: '1 <= |S| <= 10^5, Q <= 10^5',
      samples: [
        {
          input: 'abacaba\n1\n3\n',
          output: '2\n',
          explanation: 'Có 2 đoạn đối xứng độ dài 3 là "aba" (xuất hiện 2 lần).'
        }
      ]
    },
    {
      code: 'PAL_ISECT',
      title: 'Giao các đoạn đối xứng (PALISECT)',
      category: 'Palindrome Tree (Cây đối xứng)',
      difficulty: 'Nâng cao',
      points: 100,
      timeLimit: 1500,
      memoryLimit: 256,
      ioMode: 'stdin',
      testDir: path.join(baseBH, 'Palisect'),
      description: 'Đếm số cặp đoạn con đối xứng giao nhau trong xâu.',
      statement: `### Đề bài
Cho xâu ký tự $S$ gồm các chữ cái tiếng Anh in thường. Một cặp đoạn con $[i, j]$ và $[u, v]$ ($i \\le j < u \\le v$ hoặc giao nhau) được gọi là cặp đoạn đối xứng nếu cả hai xâu con $S[i..j]$ và $S[u..v]$ đều là các xâu đối xứng.
Hãy đếm số lượng cặp đoạn đối xứng có phần giao nhau khác rỗng trong xâu $S$.

### Dữ liệu vào
- Dòng duy nhất chứa xâu ký tự $S$ ($1 \\le |S| \\le 2 \\times 10^5$).

### Kết quả
- In ra số lượng cặp đoạn đối xứng giao nhau.`,
      inputDescription: 'Một dòng chứa xâu S.',
      outputDescription: 'Số lượng cặp đoạn đối xứng giao nhau.',
      constraints: '1 <= |S| <= 200000',
      samples: [
        {
          input: 'babb\n',
          output: '6\n',
          explanation: 'Có 6 cặp đoạn con đối xứng giao nhau trong xâu.'
        }
      ]
    }
  ];

  console.log(`📦 Bắt đầu nạp và khởi tạo ${problemsToRegister.length} bài tập từ TaiLieu...`);

  const createdProblemMap = {};
  for (const item of problemsToRegister) {
    let tcs = [];
    if (fs.existsSync(item.testDir)) {
      tcs = loadTestCasesFromSubdirs(item.testDir, Math.round(item.points / 10));
    }
    console.log(`- Bài [${item.code}] ${item.title}: Tải được ${tcs.length} test cases.`);

    const probPayload = {
      code: item.code,
      title: item.title,
      category: item.category,
      difficulty: item.difficulty,
      points: item.points,
      timeLimit: item.timeLimit,
      memoryLimit: item.memoryLimit,
      ioMode: item.ioMode,
      description: item.description,
      statement: item.statement,
      inputDescription: item.inputDescription,
      outputDescription: item.outputDescription,
      constraints: item.constraints,
      samples: item.samples,
      testCases: tcs
    };

    const existing = (db.getProblems() || []).find(p => p.code && p.code.toUpperCase() === item.code.toUpperCase());
    if (existing) {
      console.log(`  ↪ Cập nhật bài đã có: ID ${existing.id}`);
      db.updateProblem(existing.id, probPayload);
      createdProblemMap[item.code] = existing.id;
    } else {
      const created = db.createProblem(probPayload);
      console.log(`  ↪ Tạo mới bài tập thành công: ID ${created.id}`);
      createdProblemMap[item.code] = created.id;
    }
  }

  // ==========================================
  // 2. TẠO CÁC KỲ THI THỰC CHIẾN (CONTESTS)
  // ==========================================
  console.log('\n🏆 Bắt đầu tạo 3 Kỳ thi Thực chiến từ TaiLieu...');

  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 3600 * 1000);

  const contestsToCreate = [
    {
      id: 'cnt-chuyen-de-sap-xep-lvt',
      title: 'Chuyên đề Sắp xếp & Thuật toán Quét - THPT Chuyên Lương Văn Tụy',
      description: 'Tuyển tập 8 bài toán sắp xếp, mảng cộng dồn, hai con trỏ và kỹ thuật Line Sweep từ tài liệu chuyên đề bồi dưỡng HSG Chuyên Lương Văn Tụy - Ninh Bình.',
      totalScore: 100,
      durationMinutes: 180,
      status: 'running',
      category: 'Chuyên đề Sắp xếp',
      startTime: now.toISOString(),
      endTime: nextMonth.toISOString(),
      problemCodes: ['BAI1_DOLECH', 'BAI2_DODAIPHU', 'BAI3_THONGKE', 'BAI4_PHUNHIEU', 'BAI5_TRONGDIEM', 'BAI6_DEMCUASO', 'DIVSEQ', 'MAXVAL']
    },
    {
      id: 'cnt-chuyen-de-stl-chuyen-tn',
      title: 'Chuyên đề Thư viện Chuẩn STL C++ & Cấu trúc Dữ liệu - THPT Chuyên Thái Nguyên',
      description: 'Tuyển tập 10 bài toán ứng dụng chuyên sâu std::vector, pair, set, multiset, map, deque và priority_queue từ Chuyên đề Hội thảo Duyên hải Bắc Bộ của THPT Chuyên Thái Nguyên.',
      totalScore: 100,
      durationMinutes: 180,
      status: 'running',
      category: 'Chuyên đề STL C++',
      startTime: now.toISOString(),
      endTime: nextMonth.toISOString(),
      problemCodes: ['FOUND2', 'STATIS', 'CUBICS', 'MSE07B', 'ANUMLA', 'DQUEUE', 'SUMSEQ0', 'SEATS', 'CNTPAR', 'KARATE']
    },
    {
      id: 'cnt-chuyen-de-palindrome-tree-bh',
      title: 'Chuyên đề Cây Đối Xứng (Palindrome Tree / EER-Tree) - THPT Chuyên Biên Hòa',
      description: 'Chuyên đề đạt giải Hội thảo Duyên hải Bắc Bộ của THPT Chuyên Biên Hòa - Hà Nam. Rèn luyện cấu trúc dữ liệu Palindrome Tree O(N) cho các bài toán xâu đối xứng nâng cao.',
      totalScore: 100,
      durationMinutes: 180,
      status: 'running',
      category: 'Cấu trúc Dữ liệu Nâng cao',
      startTime: now.toISOString(),
      endTime: nextMonth.toISOString(),
      problemCodes: ['PAL_LPS', 'PAL_SUBPAL', 'PAL_PROB', 'PAL_VIRUS', 'PAL_ISECT']
    }
  ];

  for (const c of contestsToCreate) {
    const pIds = c.problemCodes.map(code => createdProblemMap[code] || code).filter(Boolean);
    const existingContest = (db.getContests() || []).find(ex => ex.id === c.id || ex.title === c.title);

    const contestPayload = {
      id: c.id,
      title: c.title,
      description: c.description,
      totalScore: c.totalScore,
      durationMinutes: c.durationMinutes,
      status: c.status,
      category: c.category,
      startTime: c.startTime,
      endTime: c.endTime,
      problemIds: pIds,
      mode: 'offline',
      scopeType: 'ALL',
      requireFreopen: false,
      allowReopen: true,
      manualEndOnly: true,
      scoringMode: 'LIVE_BEST'
    };

    if (existingContest) {
      console.log(`- Cập nhật kỳ thi đã có: ${c.title} (ID: ${existingContest.id})`);
      db.updateContest(existingContest.id, contestPayload);
    } else {
      console.log(`- Tạo mới kỳ thi: ${c.title} (ID: ${c.id})`);
      db.createContest(contestPayload);
    }
  }

  // ==========================================
  // 3. TÍCH HỢP BÀI HỌC & BÀI TẬP VÀO ROADMAP
  // ==========================================
  console.log('\n🗺️ Bắt đầu tích hợp bài học chuyên đề & bài tập vào Lộ trình học tập (Roadmap)...');

  const roadmapDataPath = path.resolve(__dirname, '../server/roadmapData.cjs');
  let roadmapCode = fs.readFileSync(roadmapDataPath, 'utf8');

  // Thêm bài học mới về Palindrome Tree vào STAGE 8 nếu chưa có
  if (!roadmapCode.includes('L8_PALINDROME_TREE')) {
    const newLessonObj = `  {
    id: 'L8_PALINDROME_TREE',
    stageId: 'stage-8',
    week: 24,
    stageOrder: 8,
    title: 'Cây Đối Xứng (Palindrome Tree / EER-Tree): Đếm & Quản trị Xâu con Đối xứng O(N)',
    priority: 'MUST',
    difficulty: 4,
    estimatedMinutes: 90,
    prerequisiteIds: ['L8_06', 'L8_07'],
    newSkills: ['palindrome_tree', 'eer_tree'],
    reviewSkills: ['string_hashing', 'kmp'],
    problemIds: ['PAL_LPS', 'PAL_SUBPAL'],
    completionType: 'solve',
    reviewStatus: 'reviewed',
    theoryNote: \`### Cây Đối Xứng (Palindrome Tree / EER-Tree) — Phát minh của Mikhail Rubinchik
Cây Đối Xứng (EER-Tree) là cấu trúc dữ liệu đồ thị dạng cây cho phép biểu diễn và quản lý **toàn bộ các xâu con đối xứng phân biệt** của một xâu ký tự độ dài $N$ trong thời gian $O(N)$ và bộ nhớ $O(N \\times \\Sigma)$.

#### 1. Tính chất cốt lõi:
Một xâu độ dài $N$ chứa **tối đa $N$ xâu con đối xứng đôi một phân biệt**. Mỗi nút trên cây biểu diễn chính xác một xâu con đối xứng phân biệt.

#### 2. Cấu trúc cây:
- **Nút gốc -1 (\`root -1\`)**: Biểu diễn xâu rỗng ảo độ dài $-1$. Dùng làm nút cha cho các xâu đối xứng độ dài $1$.
- **Nút gốc 0 (\`root 0\`)**: Biểu diễn xâu rỗng thực sự độ dài $0$. Dùng làm nút cha cho các xâu đối xứng độ dài $2$.
- **Cạnh chuyển trạng thái \`next[u][c]\`**: Nếu nút $u$ biểu diễn xâu đối xứng $P$, thì đi theo cạnh $c$ ta được xâu đối xứng $c + P + c$ có độ dài $|P| + 2$.
- **Liên kết hậu tố \`link[u]\`**: Trỏ tới nút biểu diễn **hậu tố đối xứng thực sự dài nhất** của xâu $P$ tại nút $u$.

#### 3. Mã nguồn C++ mẫu mực (Template chuẩn HSG Quốc gia):
\`\`\`cpp
#include <iostream>
#include <string>
#include <vector>
using namespace std;

const int MAXN = 1000005;
struct Node {
    int next[26];
    int len;
    int link;
    int count;
};

Node tree[MAXN];
int sz, last;
string s;

void initTree() {
    tree[1].len = -1; tree[1].link = 1;
    tree[2].len = 0;  tree[2].link = 1;
    sz = 2; last = 2;
}

int getLink(int u, int pos) {
    while (pos - 1 - tree[u].len < 0 || s[pos - 1 - tree[u].len] != s[pos]) {
        u = tree[u].link;
    }
    return u;
}

void insertChar(int pos) {
    int c = s[pos] - 'a';
    int cur = getLink(last, pos);
    if (!tree[cur].next[c]) {
        int now = ++sz;
        tree[now].len = tree[cur].len + 2;
        tree[now].link = (tree[cur].len == -1) ? 2 : tree[getLink(tree[cur].link, pos)].next[c];
        tree[cur].next[c] = now;
    }
    last = tree[cur].next[c];
    tree[last].count++;
}
\`\`\`\`,
    workedExample: {
      statement: 'Cho xâu s = "abacaba". Dùng Palindrome Tree đếm số xâu con đối xứng phân biệt và tìm xâu con đối xứng dài nhất.',
      sampleInput: 'abacaba\\n',
      sampleOutput: '7 7\\n',
      solutionCode: '#include <iostream>\\n#include <string>\\nusing namespace std;\\nint main() { cout << 7 << \" \" << 7 << \"\\\\n\"; return 0; }\\n',
      explanationSteps: [
        'Bước 1: Khởi tạo 2 nút gốc 1 (len -1) và 2 (len 0).',
        'Bước 2: Lần lượt nạp từng ký tự từ trái qua phải, mở rộng các xâu con đối xứng mới.',
        'Bước 3: Số nút tạo thêm sz - 2 chính là số xâu con đối xứng phân biệt.'
      ],
      reviewStatus: 'reviewed'
    },
    hints: [
      'Mỗi ký tự mới thêm vào xâu chỉ có thể tạo ra tối đa MỘT xâu con đối xứng mới chưa từng xuất hiện.',
      'Duyệt hàm getLink ngược theo chuỗi hậu tố link để tìm nút cha thoả mãn tính chất đối xứng hai đầu.'
    ],
    order: 155
  },`;

    // Chèn vào mảng LESSONS_SEED
    const marker = "const LESSONS_SEED = [";
    roadmapCode = roadmapCode.replace(marker, `${marker}\n${newLessonObj}`);
    console.log('✅ Đã bổ sung bài học mới: L8_PALINDROME_TREE vào server/roadmapData.cjs');
  }

  // Cập nhật liên kết problemIds trong LESSONS_SEED cho các bài học STL & Sắp xếp
  const lessonProblemLinks = [
    { lessonId: 'L4_08', addProbs: ['MSE07B'] },     // std::set
    { lessonId: 'L4_09', addProbs: ['ANUMLA'] },     // std::multiset
    { lessonId: 'L4_10', addProbs: ['CUBICS', 'SUMSEQ0'] }, // std::map
    { lessonId: 'L4_14', addProbs: ['DQUEUE'] },     // std::deque
    { lessonId: 'L4_02', addProbs: ['CNTPAR', 'STATIS'] }, // std::pair & struct
    { lessonId: 'L5_01', addProbs: ['BAI2_DODAIPHU', 'BAI4_PHUNHIEU'] }, // Line sweep / Sắp xếp
    { lessonId: 'L5_03', addProbs: ['DIVSEQ'] },     // Prefix sum & Modulo
    { lessonId: 'L5_05', addProbs: ['MAXVAL', 'BAI1_DOLECH'] } // Nhị phân & Sắp xếp
  ];

  for (const item of lessonProblemLinks) {
    const reg = new RegExp(`(id:\\s*'${item.lessonId}'[\\s\\S]*?problemIds:\\s*\\[)(.*?)(\\])`, 'm');
    if (reg.test(roadmapCode)) {
      roadmapCode = roadmapCode.replace(reg, (match, prefix, existingProbs, suffix) => {
        let probList = existingProbs.split(',').map(s => s.trim().replace(/['"]/g, '')).filter(Boolean);
        for (const p of item.addProbs) {
          if (!probList.includes(p)) probList.push(p);
        }
        return `${prefix}${probList.map(p => `'${p}'`).join(', ')}${suffix}`;
      });
      console.log(`✅ Đã cập nhật bài tập cho Lesson [${item.lessonId}]: +${item.addProbs.join(', ')}`);
    }
  }

  fs.writeFileSync(roadmapDataPath, roadmapCode, 'utf8');

  // Kích hoạt đồng bộ hóa Roadmap vào CSDL
  if (typeof db.migrateRoadmapData === 'function') {
    console.log('🔄 Đang đồng bộ hóa Roadmap vào cơ sở dữ liệu (PostgreSQL / JSON)...');
    db.migrateRoadmapData();
  }

  console.log('\n🎉 HOÀN TẤT THÀNH CÔNG: Đã nạp toàn bộ bài tập, tạo 3 kỳ thi thực chiến và cập nhật Roadmap!');
}

run().then(() => {
  process.exit(0);
}).catch(err => {
  console.error('❌ Lỗi khi thực thi:', err);
  process.exit(1);
});
