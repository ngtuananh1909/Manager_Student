import os
import sys
import docx

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')

tailieu_dir = r'D:\Manager_Student\TaiLieu\TaiLieu'

target_files = [
    'Tin - Chuyên Hưng Yên - Hưng Yên.docx',
    'Tin 1 - Chuyên Thái Bình - Thái Bình.docx',
    'Tin - Chuyên Bắc Ninh - Bắc Ninh.docx',
    'Tin - Chuyên Hạ Long - Quảng Ninh.docx',
    'Tin - Chuyên Lam Sơn - Thanh Hóa.docx',
    'Tin - Chuyên Trần Phú - Hải Phòng.docx',
    'Tin - Chuyên Nguyễn Trãi - Hải Dương.docx',
    'Tin - Chuyên Lê Hồng Phong - Nam Định.docx',
    'Tin - Chuyên Lê Quý Đôn - Quảng Trị.docx',
    'Tin - Chuyên Lê Thánh Tông - Quảng Nam.docx',
    'Tin - Chuyên Tuyên Quang - Tuyên Quang.docx',
    'Tin - Chuyên Vĩnh Phúc - Vĩnh Phúc.docx',
    'Tin - Chuyên Quốc học Huế - Huế.docx',
    'Tin  - Chu Văn An - Bình Định.docx'
]

for fname in target_files:
    fpath = os.path.join(tailieu_dir, fname)
    if not os.path.exists(fpath):
        print(f"File not found: {fname}")
        continue
    
    doc = docx.Document(fpath)
    paras = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    print(f"\n=======================================================")
    print(f"DOCUMENT: {fname}")
    print(f"Paragraphs: {len(paras)}, Tables: {len(doc.tables)}")
    
    # Print first 5 non-empty paragraphs to identify topic
    print("--- HEAD ---")
    for p in paras[:5]:
        print("  ", p[:120])
        
    # Search for problem headings
    prob_indices = []
    for idx, p in enumerate(paras):
        low = p.lower()
        if (low.startswith('bài ') or low.startswith('bài toán') or low.startswith('problem') or 
            (len(p) < 80 and any(p.startswith(f'{i}.') for i in range(1, 25)) and any(w in low for w in ['bài', 'đề', 'tìm', 'đếm', 'tính', 'xâu', 'cặp', 'dãy', 'tổng', 'cây', 'đoạn', 'tam giác', 'đường', 'số']))):
            prob_indices.append((idx, p))
            
    print(f"--- DETECTED PROBLEMS ({len(prob_indices)}) ---")
    for idx, heading in prob_indices[:15]:
        print(f"   [{idx}] {heading}")
