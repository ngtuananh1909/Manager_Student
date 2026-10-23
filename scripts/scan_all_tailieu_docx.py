import os
import sys
import docx

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')

tailieu_dir = r'D:\Manager_Student\TaiLieu\TaiLieu'
docx_files = [f for f in os.listdir(tailieu_dir) if f.endswith('.docx')]

print(f"Found {len(docx_files)} docx files.")

for f in sorted(docx_files):
    filepath = os.path.join(tailieu_dir, f)
    try:
        doc = docx.Document(filepath)
        paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        title = paragraphs[0] if paragraphs else "No text"
        # look for headings or bold lines or "Bài" / "Problem"
        problems = []
        for p in paragraphs:
            low = p.lower()
            if any(low.startswith(x) for x in ['bài ', 'bài toán', 'ví dụ ', 'problem ', 'bài tập ']) and len(p) < 100:
                problems.append(p)
            elif (low.startswith('1.') or low.startswith('2.') or low.startswith('3.') or low.startswith('4.')) and len(p) < 80:
                if any(k in low for k in ['bài', 'đề', 'thuật', 'tìm', 'xâu', 'đếm', 'tính']):
                    problems.append(p)
        print(f"\n==========================================")
        print(f"FILE: {f}")
        print(f"Title / First line: {title}")
        print(f"Total paragraphs: {len(paragraphs)}, Tables: {len(doc.tables)}")
        print(f"Sample problem headings found ({len(problems)}):")
        for p in problems[:8]:
            print(f"  - {p}")
    except Exception as e:
        print(f"Error reading {f}: {e}")
