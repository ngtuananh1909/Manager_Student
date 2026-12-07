import sys
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

sys.stdout.reconfigure(encoding='utf-8')

def set_cell_background(cell, hex_color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    tcPr.append(shd)

def set_cell_margins(cell, top=100, bottom=100, left=150, right=150):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = parse_xml(f'<w:tcMar {nsdecls("w")}><w:top w:w="{top}" w:type="dxa"/><w:bottom w:w="{bottom}" w:type="dxa"/><w:left w:w="{left}" w:type="dxa"/><w:right w:w="{right}" w:type="dxa"/></w:tcMar>')
    tcPr.append(tcMar)

def set_table_borders(table, color="D3D3D3", sz="4", val="single"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(f'<w:tblBorders {nsdecls("w")}><w:top w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/><w:left w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/><w:bottom w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/><w:right w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/><w:insideH w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/><w:insideV w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/></w:tblBorders>')
    tblPr.append(borders)

doc = docx.Document()

# Margins
sections = doc.sections
for s in sections:
    s.top_margin = Inches(0.75)
    s.bottom_margin = Inches(0.75)
    s.left_margin = Inches(0.8)
    s.right_margin = Inches(0.8)

# Default style font
style = doc.styles['Normal']
font = style.font
font.name = 'Times New Roman'
font.size = Pt(12)
font.color.rgb = RGBColor(0x1e, 0x29, 0x3b)

# --- HEADER TABLE ---
hdr_table = doc.add_table(rows=1, cols=2)
hdr_table.alignment = WD_TABLE_ALIGNMENT.CENTER
hdr_table.autofit = False

left_cell = hdr_table.cell(0, 0)
left_cell.width = Inches(3.2)
p_left = left_cell.paragraphs[0]
p_left.alignment = WD_ALIGN_PARAGRAPH.CENTER
r1 = p_left.add_run("SỞ GIÁO DỤC VÀ ĐÀO TẠO\n")
r1.font.bold = True
r1.font.size = Pt(11)
r2 = p_left.add_run("TRƯỜNG THPT CHUYÊN / THCS\n")
r2.font.bold = True
r2.font.size = Pt(11)
r3 = p_left.add_run("HỘI THI KHKT 2026\n")
r3.font.bold = True
r3.font.color.rgb = RGBColor(0x02, 0x84, 0xc7)
r4 = p_left.add_run("(Đề chính thức - Đề gồm 02 trang)")
r4.font.italic = True
r4.font.size = Pt(10)

right_cell = hdr_table.cell(0, 1)
right_cell.width = Inches(3.6)
p_right = right_cell.paragraphs[0]
p_right.alignment = WD_ALIGN_PARAGRAPH.CENTER
r5 = p_right.add_run("KỲ THI KHẢO SÁT CHẤT LƯỢNG TIN HỌC TRẺ\n")
r5.font.bold = True
r5.font.size = Pt(11)
r6 = p_right.add_run("NĂM HỌC 2026 - 2027\n")
r6.font.bold = True
r6.font.size = Pt(11)
r7 = p_right.add_run("Môn thi: TIN HỌC - BẢNG KHỐI PHỔ THÔNG\n")
r7.font.bold = True
r7.font.color.rgb = RGBColor(0xb9, 0x1c, 0x1c)
r8 = p_right.add_run("Thời gian làm bài: 120 phút (Không kể phát đề)")
r8.font.italic = True
r8.font.size = Pt(10)

p_space = doc.add_paragraph()
p_space.paragraph_format.space_before = Pt(8)
p_space.paragraph_format.space_after = Pt(4)

# --- OVERVIEW TABLE ---
p_title = doc.add_paragraph()
r_title = p_title.add_run("TỔNG QUAN ĐỀ THI")
r_title.font.bold = True
r_title.font.size = Pt(13)
r_title.font.color.rgb = RGBColor(0x1e, 0x3a, 0x8a)
p_title.paragraph_format.space_after = Pt(6)

ov_table = doc.add_table(rows=4, cols=6)
ov_table.alignment = WD_TABLE_ALIGNMENT.CENTER
set_table_borders(ov_table, color="94A3B8")

headers = ["Bài", "Tên bài", "File mã nguồn", "File dữ liệu vào", "File dữ liệu ra", "Điểm"]
col_widths = [Inches(0.6), Inches(2.2), Inches(1.3), Inches(1.2), Inches(1.2), Inches(0.7)]

for col_idx, h in enumerate(headers):
    cell = ov_table.cell(0, col_idx)
    cell.width = col_widths[col_idx]
    set_cell_background(cell, "F1F5F9")
    set_cell_margins(cell, top=120, bottom=120, left=100, right=100)
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(h)
    run.font.bold = True
    run.font.size = Pt(11)

rows_data = [
    ["1", "TÍNH TỔNG HAI SỐ", "TONG2SO.CPP", "TONG2SO.INP", "TONG2SO.OUT", "30"],
    ["2", "ĐẾM SỐ LƯỢNG SỐ CHẴN", "DEMCHAN.CPP", "DEMCHAN.INP", "DEMCHAN.OUT", "35"],
    ["3", "KIỂM TRA CHUỖI ĐỐI XỨNG", "PALIN.CPP", "PALIN.INP", "PALIN.OUT", "35"]
]

for row_idx, r_data in enumerate(rows_data, start=1):
    for col_idx, val in enumerate(r_data):
        cell = ov_table.cell(row_idx, col_idx)
        cell.width = col_widths[col_idx]
        set_cell_margins(cell, top=100, bottom=100, left=100, right=100)
        p = cell.paragraphs[0]
        if col_idx in (0, 2, 3, 4, 5):
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        else:
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        run = p.add_run(val)
        run.font.size = Pt(10.5)
        if col_idx in (1, 5):
            run.font.bold = True

p_note = doc.add_paragraph()
r_note = p_note.add_run("Quy định: ")
r_note.font.bold = True
p_note.add_run("Thí sinh có thể sử dụng cấu trúc nhập xuất chuẩn (cin/cout, input()/print()) hoặc sử dụng tệp freopen tương ứng. Hệ thống ChauCaoJudge LAN tự động tương thích cả hai hình thức.")
p_note.paragraph_format.space_before = Pt(6)
p_note.paragraph_format.space_after = Pt(14)

# ==================== BÀI 1 ====================
p_b1 = doc.add_paragraph()
r_b1 = p_b1.add_run("BÀI 1: TÍNH TỔNG HAI SỐ (TONG2SO) — 30.0 ĐIỂM")
r_b1.font.bold = True
r_b1.font.size = Pt(12.5)
r_b1.font.color.rgb = RGBColor(0x02, 0x84, 0xc7)

p1_body = doc.add_paragraph()
p1_body.add_run("Trong một tiết học Lập trình, thầy giáo yêu cầu Nam viết một chương trình tính tổng của hai số nguyên A và B để làm quen với thao tác nhập dữ liệu và xử lý số nguyên lớn. Em hãy lập trình giúp Nam thực hiện yêu cầu này.\n")
r_req1 = p1_body.add_run("Dữ liệu vào (Input): ")
r_req1.font.bold = True
p1_body.add_run("Nhập từ file ")
r_inp1 = p1_body.add_run("TONG2SO.INP")
r_inp1.font.bold = True
p1_body.add_run(" (hoặc nhập từ bàn phím):\n• Gồm một dòng duy nhất chứa hai số nguyên A và B cách nhau bởi dấu cách (-10^9 ≤ A, B ≤ 10^9).\n")

r_out1_lbl = p1_body.add_run("Kết quả ra (Output): ")
r_out1_lbl.font.bold = True
p1_body.add_run("Ghi ra file ")
r_out1 = p1_body.add_run("TONG2SO.OUT")
r_out1.font.bold = True
p1_body.add_run(" (hoặc in ra màn hình):\n• Gồm một số nguyên duy nhất là tổng A + B.\n")

r_sub1_lbl = p1_body.add_run("Giới hạn thang điểm (Subtasks):\n")
r_sub1_lbl.font.bold = True
p1_body.add_run("• Subtask 1 (40% số điểm): 0 ≤ A, B ≤ 10^3.\n• Subtask 2 (30% số điểm): -10^6 ≤ A, B ≤ 10^6.\n• Subtask 3 (30% số điểm): -10^9 ≤ A, B ≤ 10^9 (Thí sinh cần lưu ý kiểu số nguyên 64-bit).\n")

# Bảng ví dụ Bài 1
tbl1 = doc.add_table(rows=3, cols=3)
tbl1.alignment = WD_TABLE_ALIGNMENT.CENTER
set_table_borders(tbl1, color="94A3B8")

tbl1_hdrs = ["TONG2SO.INP", "TONG2SO.OUT", "Giải thích"]
tbl1_widths = [Inches(1.8), Inches(1.8), Inches(3.2)]
for c_idx, h in enumerate(tbl1_hdrs):
    c = tbl1.cell(0, c_idx)
    c.width = tbl1_widths[c_idx]
    set_cell_background(c, "F1F5F9")
    set_cell_margins(c, top=80, bottom=80, left=100, right=100)
    p = c.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(h)
    r.font.bold = True

ex1_data = [
    ["5 7", "12", "5 + 7 = 12"],
    ["-10 15", "5", "(-10) + 15 = 5"]
]
for r_idx, row in enumerate(ex1_data, start=1):
    for c_idx, val in enumerate(row):
        c = tbl1.cell(r_idx, c_idx)
        c.width = tbl1_widths[c_idx]
        set_cell_margins(c, top=80, bottom=80, left=100, right=100)
        p = c.paragraphs[0]
        p.add_run(val)

p_sep1 = doc.add_paragraph()
p_sep1.paragraph_format.space_before = Pt(10)

# ==================== BÀI 2 ====================
p_b2 = doc.add_paragraph()
r_b2 = p_b2.add_run("BÀI 2: ĐẾM SỐ LƯỢNG SỐ CHẴN (DEMCHAN) — 35.0 ĐIỂM")
r_b2.font.bold = True
r_b2.font.size = Pt(12.5)
r_b2.font.color.rgb = RGBColor(0x02, 0x84, 0xc7)

p2_body = doc.add_paragraph()
p2_body.add_run("Cho một dãy gồm N số nguyên A1, A2, ..., AN. Để phục vụ thống kê phân loại dữ liệu số học, em hãy viết chương trình đếm xem trong dãy có bao nhiêu số chẵn và tính tổng của tất cả các số chẵn đó.\n")
r_req2 = p2_body.add_run("Dữ liệu vào (Input): ")
r_req2.font.bold = True
p2_body.add_run("Nhập từ file ")
r_inp2 = p2_body.add_run("DEMCHAN.INP")
r_inp2.font.bold = True
p2_body.add_run(" (hoặc nhập từ bàn phím):\n• Dòng 1: Chứa số nguyên dương N (1 ≤ N ≤ 10^5).\n• Dòng 2: Chứa N số nguyên A1, A2, ..., AN cách nhau bởi dấu cách (-10^6 ≤ Ai ≤ 10^6).\n")

r_out2_lbl = p2_body.add_run("Kết quả ra (Output): ")
r_out2_lbl.font.bold = True
p2_body.add_run("Ghi ra file ")
r_out2 = p2_body.add_run("DEMCHAN.OUT")
r_out2.font.bold = True
p2_body.add_run(" (hoặc in ra màn hình):\n• In ra hai số nguyên cách nhau một dấu cách: Số lượng số chẵn và Tổng các số chẵn. Nếu trong dãy không có số chẵn nào, in ra 0 0.\n")

# Bảng ví dụ Bài 2
tbl2 = doc.add_table(rows=3, cols=3)
tbl2.alignment = WD_TABLE_ALIGNMENT.CENTER
set_table_borders(tbl2, color="94A3B8")

for c_idx, h in enumerate(["DEMCHAN.INP", "DEMCHAN.OUT", "Giải thích"]):
    c = tbl2.cell(0, c_idx)
    c.width = tbl1_widths[c_idx]
    set_cell_background(c, "F1F5F9")
    set_cell_margins(c, top=80, bottom=80, left=100, right=100)
    p = c.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(h)
    r.font.bold = True

ex2_data = [
    ["5\n1 2 3 4 5", "2 6", "Có 2 số chẵn là 2 và 4. Tổng là 2 + 4 = 6."],
    ["3\n1 3 5", "0 0", "Dãy không có số chẵn nào."]
]
for r_idx, row in enumerate(ex2_data, start=1):
    for c_idx, val in enumerate(row):
        c = tbl2.cell(r_idx, c_idx)
        c.width = tbl1_widths[c_idx]
        set_cell_margins(c, top=80, bottom=80, left=100, right=100)
        p = c.paragraphs[0]
        p.add_run(val)

p_sep2 = doc.add_paragraph()
p_sep2.paragraph_format.space_before = Pt(10)

# ==================== BÀI 3 ====================
p_b3 = doc.add_paragraph()
r_b3 = p_b3.add_run("BÀI 3: KIỂM TRA CHUỖI ĐỐI XỨNG (PALIN) — 35.0 ĐIỂM")
r_b3.font.bold = True
r_b3.font.size = Pt(12.5)
r_b3.font.color.rgb = RGBColor(0x02, 0x84, 0xc7)

p3_body = doc.add_paragraph()
p3_body.add_run("Một chuỗi ký tự được gọi là đối xứng (Palindrome) nếu ta đọc từ trái sang phải hay từ phải sang trái đều thu được chuỗi giống nhau (ví dụ: radar, level, 12321). Cho một chuỗi S chỉ gồm các chữ cái in thường không chứa dấu cách. Em hãy lập trình kiểm tra xem chuỗi S có phải là chuỗi đối xứng hay không.\n")
r_req3 = p3_body.add_run("Dữ liệu vào (Input): ")
r_req3.font.bold = True
p3_body.add_run("Nhập từ file ")
r_inp3 = p3_body.add_run("PALIN.INP")
r_inp3.font.bold = True
p3_body.add_run(" (hoặc nhập từ bàn phím):\n• Một dòng duy nhất chứa chuỗi S (độ dài 1 ≤ |S| ≤ 1000, chỉ gồm các ký tự 'a' đến 'z').\n")

r_out3_lbl = p3_body.add_run("Kết quả ra (Output): ")
r_out3_lbl.font.bold = True
p3_body.add_run("Ghi ra file ")
r_out3 = p3_body.add_run("PALIN.OUT")
r_out3.font.bold = True
p3_body.add_run(" (hoặc in ra màn hình):\n• In ra chuỗi YES nếu chuỗi đối xứng, ngược lại in ra NO.\n")

# Bảng ví dụ Bài 3
tbl3 = doc.add_table(rows=3, cols=3)
tbl3.alignment = WD_TABLE_ALIGNMENT.CENTER
set_table_borders(tbl3, color="94A3B8")

for c_idx, h in enumerate(["PALIN.INP", "PALIN.OUT", "Giải thích"]):
    c = tbl3.cell(0, c_idx)
    c.width = tbl1_widths[c_idx]
    set_cell_background(c, "F1F5F9")
    set_cell_margins(c, top=80, bottom=80, left=100, right=100)
    p = c.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(h)
    r.font.bold = True

ex3_data = [
    ["radar", "YES", "Đọc xuôi và ngược đều là 'radar'."],
    ["chaucao", "NO", "Đọc ngược lại là 'oacuahc' khác ban đầu."]
]
for r_idx, row in enumerate(ex3_data, start=1):
    for c_idx, val in enumerate(row):
        c = tbl3.cell(r_idx, c_idx)
        c.width = tbl1_widths[c_idx]
        set_cell_margins(c, top=80, bottom=80, left=100, right=100)
        p = c.paragraphs[0]
        p.add_run(val)

p_end = doc.add_paragraph()
p_end.alignment = WD_ALIGN_PARAGRAPH.CENTER
r_end = p_end.add_run("\n----------------------- HẾT / THE END -----------------------")
r_end.font.italic = True
r_end.font.bold = True
r_end.font.color.rgb = RGBColor(0x64, 0x74, 0x8b)

doc_path = "De_Thi_Mau_KHKT_ChauCaoJudge.docx"
doc.save(doc_path)
print(f"✅ Đã tạo thành công file Word đề thi: {doc_path}")
