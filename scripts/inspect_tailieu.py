import os
import sys
import zipfile

# Set stdout to UTF-8
if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')

tailieu_dir = r'D:\Manager_Student\TaiLieu\TaiLieu'
print("Files in TaiLieu:")
for item in sorted(os.listdir(tailieu_dir)):
    p = os.path.join(tailieu_dir, item)
    if os.path.isdir(p):
        print(f" [DIR]  {item}")
    else:
        print(f" [FILE] {item} ({os.path.getsize(p)} bytes)")

zip_path = os.path.join(tailieu_dir, '5. CHUYEN DE TIN - HMNHUT.zip')
if os.path.exists(zip_path):
    print("\nContents of 5. CHUYEN DE TIN - HMNHUT.zip:")
    with zipfile.ZipFile(zip_path, 'r') as z:
        dirs = set()
        for name in z.namelist():
            parts = name.split('/')
            if len(parts) > 1:
                dirs.add(parts[0])
            elif not name.endswith('/'):
                dirs.add("[Root File] " + name)
        for d in sorted(dirs):
            print("  ", d)
