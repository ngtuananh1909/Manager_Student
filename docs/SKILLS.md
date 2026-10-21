# Canonical Skill Tags (`docs/SKILLS.md`)

This document lists the **42 canonical skill tags** across the 9 Stages of the ChauCaoJudge 26-week C++ Competitive Programming Curriculum (`server/seeds/roadmap/skillsSeed.cjs`).

## Pedagogical Rules for Skills
- **Stage 1 (`stage-1`)**: Foundational C++ lessons may introduce 1–2 closely coupled syntax primitives per lesson.
- **Stages 2–9 (`stage-2`..`stage-9`)**: Every lesson may introduce **at most 1 `newSkill`** (`lesson.newSkills.length <= 1`).
- **Spaced Retrieval (`reviewSkills`)**: Every lesson from Week 2 onward explicitly lists 1–3 earlier skills in `reviewSkills`, and every Stage includes dedicated combined/review lessons and checkpoint problems.

## Skill Tag Registry (42 Skills)

| # | Skill ID | Title | Stage Introduced | Week | Description |
|---|---|---|---|---|---|
| 1 | `cpp_io_structure` | Cấu trúc chương trình C++ & Fast I/O | `stage-1` | 1 | Header chuẩn, `main()`, `cin`/`cout`, `ios::sync_with_stdio(false); cin.tie(nullptr);`. |
| 2 | `cpp_types_overflow` | Kiểu dữ liệu, giới hạn tràn số & ép kiểu | `stage-1` | 1 | `int`, `long long`, `double`, `bool`, giới hạn $2 \times 10^9$ vs $9 \times 10^{18}$, ép kiểu `1LL * a * b`. |
| 3 | `cpp_arithmetic_mod` | Toán tử số học, chia nguyên & chia lấy dư | `stage-1` | 1 | `+`, `-`, `*`, `/`, `%`, tách chữ số, làm tròn lên `(a + b - 1) / b`. |
| 4 | `cpp_conditionals` | Rẽ nhánh `if/else`, toán tử logic & `switch` | `stage-1` | 1 | Biểu thức điều kiện, `&&`, `||`, `!`, `if/else if/else`, `switch-case`. |
| 5 | `cpp_loops_1d` | Vòng lặp `for`, `while`, `do-while` & `break/continue` | `stage-1` | 2 | Lặp xác định và không xác định, cộng dồn, đếm theo điều kiện. |
| 6 | `cpp_nested_loops` | Vòng lặp lồng nhau & duyệt cặp chỉ số | `stage-1` | 2 | Hai vòng lặp lồng nhau duyệt bảng/cặp $(i, j)$ và khái niệm ban đầu về $O(N^2)$. |
| 7 | `cpp_arrays_1d` | Mảng 1 chiều & mảng đánh dấu tần suất | `stage-1` | 2 | Duyệt mảng, tìm min/max, đảo mảng, chèn/xóa, mảng đếm tần suất (frequency array). |
| 8 | `cpp_char_string` | Ký tự ASCII & xâu `std::string` | `stage-1` | 2 | Bảng mã ASCII, `char`, `std::string`, `substr`, `find`, đối xứng (palindrome). |
| 9 | `cpp_functions_scope` | Hàm, tham trị/tham chiếu & phạm vi biến | `stage-1` | 3 | Tách hàm, truyền tham trị vs tham chiếu (`&`), biến cục bộ vs toàn cục. |
| 10 | `cpp_arrays_2d_struct_file` | Mảng 2 chiều, `struct`, File I/O & khái niệm $O(N)$ | `stage-1` | 3 | Ma trận 2D, `struct`, `freopen` chuẩn thi HSG, ước lượng số phép toán. |
| 11 | `nt_divisors_sqrt` | Ước số & kiểm tra nguyên tố trong $O(\sqrt{N})$ | `stage-2` | 3 | Duyệt ước theo cặp $(i, N/i)$ đến $\sqrt{N}$, đếm/tổng ước, kiểm tra nguyên tố. |
| 12 | `nt_gcd_lcm_euclid` | ƯCLN & BCNN (Thuật toán Euclid) | `stage-2` | 4 | Thuật toán Euclid $O(\log(\min(a,b)))$, `std::gcd`, tránh tràn số khi tính `lcm = (a / gcd) * b`. |
| 13 | `nt_sieve_spf` | Sàng Eratosthenes & Sàng ước nguyên tố nhỏ nhất (SPF) | `stage-2` | 5 | Sàng nguyên tố $O(N \log \log N)$, mảng `spf[x]` phân tích thừa số nguyên tố trong $O(\log X)$. |
| 14 | `nt_mod_pow_inv_comb` | Đồng dư, Lũy thừa nhanh, Nghịch đảo mod & Tổ hợp $\bmod P$ | `stage-2` | 5 | Đồng dư thức, Binary Exponentiation $O(\log B)$, định lý Fermat nhỏ, tính $C(N, K) \bmod P$. |
| 15 | `nt_bases_bits_math` | Hệ cơ số, Toán tử Bit (Bitwise) & Công thức tổng | `stage-2` | 6 | Chuyển đổi cơ số, `&`, `|`, `^`, `<<`, `>>`, `__builtin_popcountll`, cấp số cộng/nhân. |
| 16 | `adhoc_simulation` | Mô phỏng (Simulation) & Duyệt bảng 2D theo hướng | `stage-3` | 6 | Mô phỏng chính xác quy tắc đề bài, mảng hướng `dx[4], dy[4]`, kiểm tra biên. |
| 17 | `adhoc_invariants_constructive` | Bất biến (Parity/Invariants), Quy luật & Kiến tạo | `stage-3` | 7 | Tính chẵn lẻ, bất biến, tìm chu kỳ, kiến tạo cấu hình có duy nhất một đáp án hợp lệ. |
| 18 | `adhoc_pruned_bruteforce` | Xử lý xâu nâng cao & vét cạn có nhánh cận (Pruning) | `stage-3` | 8 | Tách từ, chuẩn hóa xâu, nén RLE, duyệt vét cạn kết hợp điều kiện dừng sớm. |
| 19 | `stl_vector_pair_sort` | `std::vector`, `std::pair/tuple` & `std::sort` với Comparator | `stage-4` | 8 | Mảng động `vector`, `pair`, sắp xếp $O(N \log N)$ và viết comparator tuỳ chỉnh. |
| 20 | `bsearch_bounds_compress` | Tìm kiếm nhị phân, `lower_bound`/`upper_bound` & Rời rạc hóa | `stage-4` | 9 | Binary search trên mảng đã sắp, `lower_bound`, `upper_bound`, `sort + unique` nén tọa độ. |
| 21 | `stl_set_map` | Tập hợp `std::set`/`multiset` & Ánh xạ `std::map` | `stage-4` | 9 | Cây tìm kiếm nhị phân cân bằng $O(\log N)$, đếm tần suất số lớn, truy vấn cận trên `set`. |
| 22 | `stl_stack_queue_deque` | Ngăn xếp `stack`, Hàng đợi `queue`/`deque` & `priority_queue` | `stage-4` | 10 | LIFO, FIFO, hàng đợi hai đầu `deque`, hàng đợi ưu tiên (Heap) min/max $O(\log N)$. |
| 23 | `prefix_diff_1d_2d` | Mảng cộng dồn (Prefix Sum) & Mảng hiệu (Difference Array) 1D/2D | `stage-5` | 10 | Truy vấn tổng đoạn $[L, R]$ và hình chữ nhật 2D trong $O(1)$, cập nhật cộng đoạn trong $O(1)$. |
| 24 | `two_pointers_window` | Hai con trỏ (Two Pointers) & Cửa sổ trượt (Sliding Window) | `stage-5` | 11 | Kỹ thuật hai con trỏ cùng chiều/ngược chiều và cửa sổ trượt giảm $O(N^2)$ xuống $O(N)$. |
| 25 | `monotonic_stack_queue` | Ngăn xếp đơn điệu & Hàng đợi đơn điệu (Monotonic Stack/Queue) | `stage-5` | 12 | Tìm phần tử lớn/nhỏ hơn gần nhất và min/max trên cửa sổ trượt kích thước $K$ trong $O(N)$. |
| 26 | `greedy_strategies` | Chiến lược Tham lam (Greedy) & Exchange Argument | `stage-5` | 12 | Chọn lịch hoạt động (Activity Selection), sắp xếp tham lam, tham lam kết hợp Heap. |
| 27 | `recursion_backtracking_bitmask` | Đệ quy, Quay lui (Backtracking) & Duyệt tập con bằng Bitmask | `stage-5` | 13 | Sinh nhị phân, tập con, hoán vị, bài toán N-Queens, duyệt $2^N$ tập con bằng bitmask. |
| 28 | `bsearch_on_answer_dnc` | Tìm kiếm nhị phân trên kết quả (BS on Answer) & Chia để trị | `stage-5` | 13 | Hàm kiểm tra đơn điệu `check(mid)` (tối소 hóa cực đại / tối đa hóa cực tiểu), Divide & Conquer. |
| 29 | `dp_1d_foundations` | Quy hoạch động 1 chiều (1D DP): Memoization & Bottom-Up | `stage-6` | 14 | Khái niệm trạng thái, công thức chuyển, cơ sở QHĐ, bài toán bậc thang, Frog Jump, Kadane. |
| 30 | `dp_knapsack_coin` | QHĐ Cái túi (0/1 & Unbounded Knapsack) & Đổi tiền | `stage-6` | 15 | Knapsack 0/1 duyệt ngược trọng lượng, Unbounded Knapsack duyệt xuôi, Subset Sum, Coin Change. |
| 31 | `dp_lis_lcs_string` | Dãy con tăng dài nhất (LIS $O(N^2)$ & $O(N \log N)$), LCS & Edit Distance | `stage-6` | 16 | LIS cơ bản và tối ưu bằng `lower_bound`, xâu con chung dài nhất (LCS), khoảng cách Levenshtein. |
| 32 | `dp_grid_interval` | QHĐ trên lưới 2D (Grid DP) & QHĐ trên đoạn (Interval/Partition DP) | `stage-6` | 17 | Đường đi trên bảng có vật cản, chia đoạn tối ưu $dp[l][r]$ theo độ dài đoạn tăng dần. |
| 33 | `dp_bitmask_tree_digit` | QHĐ trạng thái Bitmask, QHĐ trên Cây & Digit DP cơ bản | `stage-6` | 17 | Bitmask DP $O(2^N \cdot N^2)$, DP trên cây bằng DFS, nhập môn Digit DP và đếm $\bmod 10^9+7$. |
| 34 | `graph_repr_dfs_bfs` | Biểu diễn đồ thị, Duyệt chiều sâu (DFS) & Duyệt chiều rộng (BFS) | `stage-7` | 18 | Danh sách kề, ma trận kề, thành phần liên thông, Flood Fill, đường đi ngắn nhất không trọng số. |
| 35 | `graph_topo_cycle_bipartite` | Kiểm tra chu trình, Đồ thị hai phía (Bipartite) & Sắp xếp Topo | `stage-7` | 19 | Tô màu 2 màu, phát hiện chu trình có hướng/vô hướng, thuật toán Kahn & DFS Topo Sort, QHĐ trên DAG. |
| 36 | `graph_shortest_paths` | Đường đi ngắn nhất có trọng số: Dijkstra, Bellman-Ford & Floyd-Warshall | `stage-7` | 20 | Dijkstra với `priority_queue` $O((V+E)\log V)$, truy vết đường đi, 0-1 BFS, Bellman-Ford, Floyd. |
| 37 | `graph_dsu_mst` | Cấu trúc Disjoint Set Union (DSU) & Cây khung nhỏ nhất (MST) | `stage-7` | 21 | DSU nén đường + gộp theo kích thước, thuật toán Kruskal và Prim tìm cây khung nhỏ nhất. |
| 38 | `graph_trees_bridges_scc` | Thuật toán trên Cây (Đường kính, Subtree) & Cầu, Khớp, SCC (Tarjan) | `stage-7` | 21 | Đường kính cây, kích thước cây con, mảng `num`/`low` của Tarjan tìm cầu, khớp và TPLT mạnh. |
| 39 | `ds_fenwick_segtree_sparse` | Cây Fenwick (BIT), Segment Tree (Lazy) & Sparse Table (RMQ) | `stage-8` | 22 | BIT cập nhật điểm/tổng tiền tố, Segment Tree + Lazy Propagation, Sparse Table RMQ $O(1)$. |
| 40 | `str_hashing_kmp_trie` | Băm xâu (Rolling Hash), Thuật toán KMP/Z-Function & Cây tiền tố Trie | `stage-8` | 23 | Rolling Hash $O(1)$ so sánh xâu con, mảng tiền tố KMP & hàm Z $O(N)$, cây Trie. |
| 41 | `tree_lca_binary_lifting` | Tổ tiên chung gần nhất (LCA) bằng Binary Lifting & Khoảng cách trên Cây | `stage-8` | 24 | Bảng nhảy `up[u][k]` tổ tiên thứ $2^k$, tìm LCA và khoảng cách giữa hai đỉnh trên cây trong $O(\log N)$. |
| 42 | `adv_comb_matrix_geo_game` | Bao hàm - Loại trừ, Nhân ma trận, Hình học (Tích có hướng) & Lý thuyết trò chơi | `stage-8` | 25 | Inclusion-Exclusion, Catalan, lũy thừa ma trận $O(K^3 \log N)$, Cross Product/Convex Hull, Nim/Grundy. |
