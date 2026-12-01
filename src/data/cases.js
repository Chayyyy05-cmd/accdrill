import { CASES_VAT } from './cases-vat.js';
import { CASES_WHT } from './cases-wht.js';
import { CASES_PAYROLL } from './cases-payroll.js';
import { CASES_ASSETS } from './cases-assets.js';
import { CASES_CLOSING } from './cases-closing.js';

export const CATEGORIES = [
  {
    id: 'cat-vat',
    number: 1,
    title: 'ซื้อ-ขายสินค้า & ภาษีมูลค่าเพิ่ม (VAT 7%)',
    shortTitle: 'ซื้อขาย & VAT 7%',
    badge: 'ภ.พ.30',
    description: 'ใบกำกับภาษี ถอด VAT ส่วนลดการค้า/เงินสด ภาษีซื้อยังไม่ถึงกำหนด ภาษีซื้อต้องห้าม และปิด VAT สิ้นเดือน'
  },
  {
    id: 'cat-wht',
    number: 2,
    title: 'ค่าใช้จ่ายบริการ & ภาษีหัก ณ ที่จ่าย (WHT)',
    shortTitle: 'บริการ & หัก ณ ที่จ่าย',
    badge: 'ภ.ง.ด.3 / 53',
    description: 'อัตราหัก 1% ขนส่ง, 2% โฆษณา, 3% บริการ/จ้างทำของ, 5% ค่าเช่า, ออกภาษีให้ตลอดไป และ 50 ทวิ'
  },
  {
    id: 'cat-payroll',
    number: 3,
    title: 'เงินเดือน ประกันสังคม & เงินสดย่อย',
    shortTitle: 'Payroll & เงินสดย่อย',
    badge: 'ภ.ง.ด.1 / สปส.',
    description: 'เพดานประกันสังคม 750 บาท สมทบนายจ้าง กองทุนสำรองเลี้ยงชีพ เงินทดรองจ่าย ระบบ Imprest และโบนัสค้างจ่าย'
  },
  {
    id: 'cat-assets',
    number: 4,
    title: 'สินทรัพย์ถาวร ค่าเสื่อมราคา & เงินกู้',
    shortTitle: 'สินทรัพย์ & ค่าเสื่อม',
    badge: 'TFRS / พ.ร.ฎ.145',
    description: 'ต้นทุนเครื่องจักร VAT รถยนต์นั่ง ค่าเสื่อมเส้นตรง กำไร/ขาดทุนจำหน่ายสินทรัพย์ ซอฟต์แวร์ และค่างวดเงินกู้'
  },
  {
    id: 'cat-closing',
    number: 5,
    title: 'รายการปรับปรุงสิ้นงวด & ปิดงบการเงิน',
    shortTitle: 'ปรับปรุง & ปิดงบ',
    badge: 'ภ.ง.ด.50 / ปิดงบ',
    description: 'จ่ายล่วงหน้า รับล่วงหน้า ค้างจ่าย ค้างรับ วัสดุใช้ไป ค่าเผื่อหนี้สงสัยจะสูญ NRV ต้นทุนขาย และภาษีนิติบุคคล'
  }
];

export const CASES = [
  ...CASES_VAT,
  ...CASES_WHT,
  ...CASES_PAYROLL,
  ...CASES_ASSETS,
  ...CASES_CLOSING
];

const CASE_MAP = new Map(CASES.map((c) => [c.id, c]));

export function getCaseById(id) {
  return CASE_MAP.get(String(id)) || null;
}

export function getCategoryById(id) {
  return CATEGORIES.find((c) => c.id === id) || null;
}
