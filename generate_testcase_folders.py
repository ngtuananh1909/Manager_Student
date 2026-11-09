import sys
import os
import shutil
import zipfile

sys.stdout.reconfigure(encoding='utf-8')

base_dir = "Bo_Test_Demo"
if os.path.exists(base_dir):
    shutil.rmtree(base_dir)

problems_data = {
    "tong2so": [
        ("test01", "5 7\n", "12\n"),
        ("test02", "-10 15\n", "5\n"),
        ("test03", "0 99\n", "99\n"),
        ("test04", "-45 -55\n", "-100\n"),
        ("test05", "1000000000 1000000000\n", "2000000000\n")
    ],
    "demchan": [
        ("test01", "5\n1 2 3 4 5\n", "2 6\n"),
        ("test02", "3\n1 3 5\n", "0 0\n"),
        ("test03", "4\n2 4 6 8\n", "4 20\n"),
        ("test04", "5\n-4 -2 0 1 3\n", "3 -6\n"),
        ("test05", "8\n10 15 20 25 30 35 40 45\n", "4 100\n")
    ],
    "palin": [
        ("test01", "radar\n", "YES\n"),
        ("test02", "chaucao\n", "NO\n"),
        ("test03", "a\n", "YES\n"),
        ("test04", "noon\n", "YES\n"),
        ("test05", "abccba\n", "YES\n")
    ]
}

for prob_code, tests in problems_data.items():
    prob_dir = os.path.join(base_dir, prob_code)
    os.makedirs(prob_dir, exist_ok=True)
    for test_name, inp_content, out_content in tests:
        test_dir = os.path.join(prob_dir, test_name)
        os.makedirs(test_dir, exist_ok=True)
        inp_file = os.path.join(test_dir, f"{prob_code}.inp")
        out_file = os.path.join(test_dir, f"{prob_code}.out")
        with open(inp_file, "w", encoding="utf-8") as f:
            f.write(inp_content)
        with open(out_file, "w", encoding="utf-8") as f:
            f.write(out_content)

print(f"✅ Đã tạo thư mục testcases chuẩn: {base_dir}")

# Nén thành file zip Bo_Test_Demo.zip
zip_filename = "Bo_Test_Demo.zip"
with zipfile.ZipFile(zip_filename, 'w', zipfile.ZIP_DEFLATED) as zipf:
    for root, dirs, files in os.walk(base_dir):
        for file in files:
            full_path = os.path.join(root, file)
            rel_path = os.path.relpath(full_path, ".")
            zipf.write(full_path, rel_path)

print(f"📦 Đã đóng gói file zip: {zip_filename}")
