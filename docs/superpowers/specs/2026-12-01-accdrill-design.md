# AccDrill — Design Specification

## Intent & Goal
**AccDrill** คือเว็บแอปแบบ Offline-first PWA สำหรับฝึกปฏิบัติการลงบัญชีไทยจากเอกสารและสถานการณ์ธุรกิจจริง **วันละ 15 นาที** ครอบคลุม **50 เคส ใน 5 หมวดหลัก** เพื่อให้นักศึกษาบัญชี นักบัญชีจบใหม่ และผู้ทำบัญชีฝึกความแม่นยำเรื่องผังบัญชี เดบิต/เครดิต ภาษีมูลค่าเพิ่ม (VAT 7%) ภาษีหัก ณ ที่จ่าย (WHT 1%/2%/3%/5%) เงินเดือนประกันสังคม สินทรัพย์ถาวร และการปรับปรุงปิดงบสิ้นงวด

## Core Architecture (Static Vanilla ES Modules + Offline PWA)
- **Zero-build Static ES Modules** (`index.html`, `src/styles/main.css`, `src/data/*.js`, `src/core/*.js`, `src/ui/app.js`) เพื่อความเสถียรสูงสุดบน GitHub Pages (`./` relative paths รองรับ subpath `/<repo>/` 100%)
- **5 หมวด × 10 เคส = 50 เคส**:
  1. `cat-vat`: ซื้อ-ขายสินค้า & ภาษีมูลค่าเพิ่ม (VAT 7%)
  2. `cat-wht`: ค่าใช้จ่ายบริการ & ภาษีหัก ณ ที่จ่าย (WHT 1%/2%/3%/5%)
  3. `cat-payroll`: เงินเดือน ประกันสังคม & สวัสดิการพนักงาน
  4. `cat-assets`: สินทรัพย์ถาวร ค่าเสื่อมราคา & เงินกู้
  5. `cat-closing`: รายการปรับปรุงสิ้นงวด & ปิดงบการเงิน
- **Daily 15-Minute Drill Engine**:
  - จับเวลาฝึก 15:00 นาที (`900` วินาที) พัก/เริ่มต่อได้
  - จัดคิวอัตโนมัติ (Spaced Repetition): ดึงเคสที่เคยทำผิดขึ้นมาทบทวนก่อน ตามด้วยเคสใหม่กระจายครบ 5 หมวด หรือเลือกเจาะหมวด/เลือกเคสเดี่ยวได้
  - เครื่องคิดเลขด่วนในหน้าทำโจทย์ (`+VAT 7%`, `ถอด VAT 7/107`, `WHT 1%/2%/3%/5%`)
  - ตรวจสมุดรายวันแบบไม่ยึดลำดับบรรทัด (Order-independent Dr./Cr. matching) พร้อมคำอธิบายวิธีคิดและข้อควรระวังทางภาษีสรรพากร/TFRS
- **Aesthetic Direction**:
  - โทนสมุดบัญชีปกเขียวเดินทองยุคใหม่ (Archival Ledger Ivory `#FAF8F3`, Deep Forest Ink `#145346`, Warm Brass `#B9852B`, Tabular Numerals `IBM Plex Sans Thai` + `IBM Plex Mono`)
