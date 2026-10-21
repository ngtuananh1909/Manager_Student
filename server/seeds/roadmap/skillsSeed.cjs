'use strict';

/**
 * ChauCaoJudge — Canonical Skill Tag Registry (42 Skill Tags)
 * Used across Stages 1–9 for lesson `newSkills`, `reviewSkills`, problem `skills`, and student Skill Map.
 */

const SKILLS_SEED = [
  // Stage 1: C++ Basics (12 tags)
  {
    id: 'cpp_io',
    name: 'Cấu trúc C++ & Fast I/O',
    stageId: 'stage-1',
    category: 'C++ Basics',
    description: 'Khung chương trình chuẩn C++17, cin/cout, endl vs \\n và tối ưu tốc độ nhập xuất.'
  },
  {
    id: 'int_types_overflow',
    name: 'Kiểu số nguyên & Chống tràn số (long long)',
    stageId: 'stage-1',
    category: 'C++ Basics',
    description: 'Phân biệt phạm vi int (2×10^9) và long long (9×10^18), ép kiểu 1LL trước khi nhân.'
  },
  {
    id: 'arithmetic_mod_cast',
    name: 'Phép chia nguyên, chia dư (%) & Ép kiểu',
    stageId: 'stage-1',
    category: 'C++ Basics',
    description: 'Phép toán số học +, -, *, /, %, chia lấy nguyên trần (a + b - 1) / b và ép kiểu số thực.'
  },
  {
    id: 'branch_logic',
    name: 'Rẽ nhánh if/else & Toán tử logic',
    stageId: 'stage-1',
    category: 'C++ Basics',
    description: 'Câu lệnh điều kiện if/else if/else, toán tử &&, ||, ! và bài toán tính giá bậc thang.'
  },
  {
    id: 'loops_basic',
    name: 'Vòng lặp cơ bản (for, while, break/continue)',
    stageId: 'stage-1',
    category: 'C++ Basics',
    description: 'Vòng lặp xác định for, vòng lặp tách chữ số while, và điều khiển luồng break/continue.'
  },
  {
    id: 'loop_nested',
    name: 'Vòng lặp lồng nhau (Nested Loops)',
    stageId: 'stage-1',
    category: 'C++ Basics',
    description: 'Hai vòng lặp lồng nhau duyệt cặp chỉ số (i, j) hoặc in bảng ký tự 2 chiều.'
  },
  {
    id: 'array_1d',
    name: 'Mảng 1 chiều & Thao tác phần tử',
    stageId: 'stage-1',
    category: 'C++ Basics',
    description: 'Khai báo, duyệt mảng 1 chiều, tìm min/max kèm vị trí và đảo ngược mảng tại chỗ.'
  },
  {
    id: 'freq_array',
    name: 'Mảng đánh dấu & Đếm tần suất',
    stageId: 'stage-1',
    category: 'C++ Basics',
    description: 'Sử dụng mảng cnt[x] để đếm số lần xuất hiện và kiểm tra tồn tại trong O(1).'
  },
  {
    id: 'string_char',
    name: 'Ký tự ASCII & Xâu std::string',
    stageId: 'stage-1',
    category: 'C++ Basics',
    description: 'Bảng mã ASCII, chuyển đổi ký tự hoa/thường, duyệt xâu, kiểm tra đối xứng và đếm từ.'
  },
  {
    id: 'functions_ref',
    name: 'Hàm, Tham chiếu (&) & Phạm vi biến',
    stageId: 'stage-1',
    category: 'C++ Basics',
    description: 'Tách hàm con trả về giá trị, truyền tham chiếu void f(int &a) và phân biệt biến cục bộ/toàn cục.'
  },
  {
    id: 'array_2d',
    name: 'Mảng 2 chiều (Ma trận)',
    stageId: 'stage-1',
    category: 'C++ Basics',
    description: 'Nhập xuất ma trận N×M, duyệt theo hàng, cột, đường chéo chính và đường chéo phụ.'
  },
  {
    id: 'struct_records',
    name: 'Kiểu cấu trúc (struct)',
    stageId: 'stage-1',
    category: 'C++ Basics',
    description: 'Đóng gói bản ghi dữ liệu nhiều trường bằng struct và tìm kiếm bản ghi tối ưu.'
  },

  // Stage 2: Number Theory & Basic Math (5 tags)
  {
    id: 'divisors_primes_sqrt',
    name: 'Ước số & Số nguyên tố trong O(sqrt N)',
    stageId: 'stage-2',
    category: 'Number Theory',
    description: 'Tính chất chia hết, đếm/tổng ước, kiểm tra nguyên tố, phân tích thừa số và căn nguyên trong O(sqrt N).'
  },
  {
    id: 'gcd_lcm',
    name: 'Ước chung lớn nhất (Euclid GCD) & LCM',
    stageId: 'stage-2',
    category: 'Number Theory',
    description: 'Thuật toán Euclid O(log N), công thức lcm(a,b) = a / gcd(a,b) * b chống tràn và Euclid mở rộng.'
  },
  {
    id: 'sieve_spf',
    name: 'Sàng Eratosthenes & Sàng ước nguyên tố nhỏ nhất (SPF)',
    stageId: 'stage-2',
    category: 'Number Theory',
    description: 'Sàng nguyên tố O(N log log N), sàng SPF phân tích thừa số O(log N) mỗi truy vấn và hàm phi Euler.'
  },
  {
    id: 'mod_binpow_inv',
    name: 'Số học đồng dư, Lũy thừa nhị phân & Nghịch đảo Modulo',
    stageId: 'stage-2',
    category: 'Number Theory',
    description: 'Phép cộng/trừ/nhân modulo M, lũy thừa nhanh a^b mod M, định lý Fermat nhỏ và tổ hợp C(n,k) mod p.'
  },
  {
    id: 'bitwise_masks',
    name: 'Hệ cơ số, Phép toán Bit & Bitmask cơ bản',
    stageId: 'stage-2',
    category: 'Number Theory',
    description: 'Chuyển đổi hệ cơ số, các toán tử &, |, ^, ~, <<, >>, bật/tắt bit thứ k và __builtin_popcountll.'
  },

  // Stage 3: Ad-Hoc & Implementation (3 tags)
  {
    id: 'adhoc_simulation',
    name: 'Mô phỏng từng bước & Lưới 2D (dx, dy)',
    stageId: 'stage-3',
    category: 'Ad-Hoc & Implementation',
    description: 'Mô phỏng trạng thái, chu kỳ đồng dư, di chuyển hướng dx/dy trên bảng 2D và xử lý xâu/thời gian.'
  },
  {
    id: 'adhoc_invariants_constructive',
    name: 'Quy luật, Tính chẵn lẻ (Parity), Bất biến & Kiến tạo',
    stageId: 'stage-3',
    category: 'Ad-Hoc & Implementation',
    description: 'Quan sát quy luật toán học, tính bất biến chẵn lẻ, đếm phần bù và kiến tạo kết quả duy nhất.'
  },
  {
    id: 'bruteforce_pruning',
    name: 'Duyệt vét cạn có nhánh cận & Cố định biến',
    stageId: 'stage-3',
    category: 'Ad-Hoc & Implementation',
    description: 'Cắt tỉa sớm (pruning) trong tìm kiếm vét cạn và kỹ thuật cố định một biến giảm bậc độ phức tạp.'
  },

  // Stage 4: STL & Basic Data Structures (6 tags)
  {
    id: 'stl_vector_pair',
    name: 'Mảng động std::vector, pair & tuple',
    stageId: 'stage-4',
    category: 'STL & Data Structures',
    description: 'Quản lý mảng động vector, lưu trữ tọa độ/khoảng bằng pair và tuple.'
  },
  {
    id: 'stl_sort_cmp',
    name: 'Sắp xếp std::sort, Comparator tùy chỉnh & Hoán vị',
    stageId: 'stage-4',
    category: 'STL & Data Structures',
    description: 'Sắp xếp O(N log N), viết hàm so sánh (comparator) đa tiêu chí cho struct/pair và next_permutation.'
  },
  {
    id: 'bsearch_bounds_compress',
    name: 'Tìm kiếm nhị phân, lower_bound/upper_bound & Rời rạc hóa',
    stageId: 'stage-4',
    category: 'STL & Data Structures',
    description: 'Chặt nhị phân trên mảng sắp xếp, lower_bound, upper_bound và nén tọa độ bằng sort + unique.'
  },
  {
    id: 'stl_set_map',
    name: 'Tập hợp (set/multiset) & Ánh xạ (map/unordered_map)',
    stageId: 'stage-4',
    category: 'STL & Data Structures',
    description: 'Quản lý tập hợp tự sắp xếp, xóa phần tử trong multiset và đếm tần suất số lớn bằng map.'
  },
  {
    id: 'stl_stack_queue_deque',
    name: 'Ngăn xếp (stack), Hàng đợi (queue) & Hàng đợi 2 đầu (deque)',
    stageId: 'stage-4',
    category: 'STL & Data Structures',
    description: 'Cấu trúc LIFO stack (kiểm tra ngoặc), FIFO queue và thao tác hai đầu deque.'
  },
  {
    id: 'stl_pq',
    name: 'Hàng đợi ưu tiên (priority_queue / Heap)',
    stageId: 'stage-4',
    category: 'STL & Data Structures',
    description: 'Max-Heap và Min-Heap (greater<T>) lấy phần tử lớn nhất/nhỏ nhất trong O(log N).'
  },

  // Stage 5: Core Techniques (5 tags)
  {
    id: 'prefix_diff_arrays',
    name: 'Mảng cộng dồn 1D/2D (Prefix Sum) & Mảng hiệu (Difference Array)',
    stageId: 'stage-5',
    category: 'Core Techniques',
    description: 'Truy vấn tổng đoạn 1D, tổng hình chữ nhật 2D trong O(1) và cập nhật cộng đoạn offline bằng mảng hiệu.'
  },
  {
    id: 'two_pointers_window',
    name: 'Hai con trỏ (Two Pointers), Cửa sổ trượt & Ngăn xếp đơn điệu',
    stageId: 'stage-5',
    category: 'Core Techniques',
    description: 'Hai con trỏ O(N), cửa sổ trượt (sliding window) và monotonic stack/deque.'
  },
  {
    id: 'greedy_techniques',
    name: 'Thuật toán Tham lam (Greedy, Chọn đoạn & Exchange Argument)',
    stageId: 'stage-5',
    category: 'Core Techniques',
    description: 'Tham lam dựa trên sắp xếp, bài toán chọn đoạn (activity selection) và tham lam với priority_queue.'
  },
  {
    id: 'recursion_backtrack',
    name: 'Đệ quy, Quay lui (Backtracking) & Duyệt tập con Bitmask',
    stageId: 'stage-5',
    category: 'Core Techniques',
    description: 'Tư duy đệ quy, quay lui sinh tập con/hoán vị/N-Queens, duyệt bitmask 2^N và chia để trị.'
  },
  {
    id: 'bsearch_on_answer',
    name: 'Chặt nhị phân trên tập kết quả (Binary Search on Answer)',
    stageId: 'stage-5',
    category: 'Core Techniques',
    description: 'Xây dựng hàm kiểm tra đơn điệu check(mid) để tìm nghiệm tối ưu Min-Max / Max-Min.'
  },

  // Stage 6: Dynamic Programming (3 tags)
  {
    id: 'dp_1d_knapsack',
    name: 'Quy hoạch động 1D, Cái túi (Knapsack) & Đếm số cách mod p',
    stageId: 'stage-6',
    category: 'Dynamic Programming',
    description: 'Đệ quy có nhớ vs bảng phương án, Frog Jump, Kadane, Cái túi 0/1, Đổi tiền và QHĐ đếm modulo p.'
  },
  {
    id: 'dp_lis_lcs_grid',
    name: 'QHĐ Dãy con tăng (LIS), Xâu chung (LCS/Edit Distance) & Lưới 2D',
    stageId: 'stage-6',
    category: 'Dynamic Programming',
    description: 'LIS O(N^2) và O(N log N) kèm truy vết nghiệm, LCS, khoảng cách chỉnh sửa và QHĐ trên bảng lưới.'
  },
  {
    id: 'dp_advanced',
    name: 'QHĐ Nâng cao (QHĐ đoạn, Phân hoạch, Bitmask DP & Digit DP)',
    stageId: 'stage-6',
    category: 'Dynamic Programming',
    description: 'Range DP trên đoạn [L,R], Partition DP, QHĐ trạng thái Bitmask O(N·2^N) và QHĐ chữ số.'
  },

  // Stage 7: Graphs (4 tags)
  {
    id: 'graph_traversal_topo',
    name: 'Biểu diễn Đồ thị, DFS, BFS, Liên thông, Hai phía & Topo Sort',
    stageId: 'stage-7',
    category: 'Graphs',
    description: 'Danh sách kề, duyệt DFS/BFS, loang trên lưới 2D, kiểm tra chu trình/hai phía và sắp xếp Tô-pô + DAG DP.'
  },
  {
    id: 'graph_shortest_paths',
    name: 'Đường đi ngắn nhất (Dijkstra, Floyd-Warshall, Bellman-Ford, 0-1 BFS)',
    stageId: 'stage-7',
    category: 'Graphs',
    description: 'Dijkstra O((V+E) log V), Dijkstra mở rộng trạng thái, Floyd-Warshall O(V^3) và Bellman-Ford.'
  },
  {
    id: 'graph_dsu_mst',
    name: 'Cấu trúc DSU (Union-Find) & Cây khung nhỏ nhất (Kruskal / Prim)',
    stageId: 'stage-7',
    category: 'Graphs',
    description: 'Các tập hợp rời nhau DSU nén đường đi, thuật toán Kruskal và Prim tìm cây khung nhỏ nhất.'
  },
  {
    id: 'trees_diameter_dp',
    name: 'Thuật toán trên Cây (Đường kính, Kích thước cây con, Tree DP, Khớp/Cầu)',
    stageId: 'stage-7',
    category: 'Graphs',
    description: 'DFS trên cây, đường kính cây, quy hoạch động trên cây (Tree DP), khớp/cầu và thành phần liên thông mạnh.'
  },

  // Stage 8: Advanced Structures, Strings & Math (3 tags)
  {
    id: 'ds_range_queries',
    name: 'Cấu trúc Truy vấn đoạn (Fenwick BIT, Segment Tree, Sparse Table)',
    stageId: 'stage-8',
    category: 'Advanced',
    description: 'Binary Indexed Tree (BIT), Segment Tree cập nhật điểm/đoạn (Lazy) và Sparse Table RMQ O(1).'
  },
  {
    id: 'tree_lca',
    name: 'Tổ tiên chung gần nhất (LCA — Binary Lifting)',
    stageId: 'stage-8',
    category: 'Advanced',
    description: 'Kỹ thuật nhảy nhị phân tìm tổ tiên thứ k, LCA trong O(log N) và tính khoảng cách trên cây.'
  },
  {
    id: 'string_hash_kmp_trie',
    name: 'Xâu & Toán Nâng cao (String Hashing, KMP, Trie, Tổ hợp, Hình học, Nim)',
    stageId: 'stage-8',
    category: 'Advanced',
    description: 'Băm xâu đa thức O(1), KMP/Z-function, cây tiền tố Trie, bù trừ/Catalan, nhân ma trận, bao lồi và Nim.'
  },

  // Stage 9: Contest Practice (1 tag)
  {
    id: 'cp_contest_mastery',
    name: 'Chiến thuật Phòng thi, Subtask & Sinh test đối chứng (Stress Testing)',
    stageId: 'stage-9',
    category: 'Contest Practice',
    description: 'Phân bổ thời gian 180 phút, ăn điểm từng subtask, viết trình sinh test ngẫu nhiên và thi thử hỗn hợp.'
  }
];

for (const s of SKILLS_SEED) {
  if (!s.title) s.title = s.name;
}

const SKILL_ID_SET = new Set(SKILLS_SEED.map(s => s.id));

module.exports = {
  SKILLS_SEED,
  SKILL_ID_SET
};
