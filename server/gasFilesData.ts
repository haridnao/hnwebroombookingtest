import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { GasModuleSpec, SheetSchemaSpec } from '../src/types/classroom.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GAS_DIR = path.resolve(__dirname, '..', 'gas');

function readGasFile(filename: string): string {
  const resolved = path.resolve(GAS_DIR, filename);
  if (!resolved.startsWith(GAS_DIR + path.sep)) {
    throw new Error('Invalid GAS filename');
  }
  return fs.readFileSync(resolved, 'utf8');
}

export function loadGasModules(): GasModuleSpec[] {
  return [
    {
      filename: 'Config.gs',
      title: 'ค่าคงที่และโครงสร้างคอลัมน์',
      purpose: 'กำหนดชื่อชีตทั้ง 5 แท็บ, Schema คอลัมน์, ตัวช่วย JSON response และคำนวณเวลาทับซ้อน',
      code: readGasFile('Config.gs'),
    },
    {
      filename: 'DbService.gs',
      title: 'โมดูลอ่าน/เขียน Google Sheets',
      purpose: 'จัดการ SpreadsheetApp อ่านตารางเป็น Object array, appendRow และอัปเดตแถวตาม Primary Key',
      code: readGasFile('DbService.gs'),
    },
    {
      filename: 'AuthService.gs',
      title: 'โมดูลตรวจสอบสิทธิ์ผู้ใช้',
      purpose: 'ตรวจสอบสถานะบัญชี Role (STUDENT / TEACHER / ADMIN) และสิทธิ์จองตาม allowed_roles_csv',
      code: readGasFile('AuthService.gs'),
    },
    {
      filename: 'RoomService.gs',
      title: 'โมดูลห้องเรียนและสถานะ',
      purpose: 'แปลงข้อมูลห้องจากชีต Rooms และดึง State รวมของห้อง การจอง ผู้ใช้ และ UsageLog',
      code: readGasFile('RoomService.gs'),
    },
    {
      filename: 'BookingService.gs',
      title: 'โมดูลจองห้อง & LockService',
      purpose: 'ใช้ LockService.getScriptLock() ป้องกันการจองซ้อนพร้อมกัน ตรวจ overlap ก่อนบันทึก และจัดการเช็กอิน/เช็กเอาต์',
      code: readGasFile('BookingService.gs'),
    },
    {
      filename: 'AdminService.gs',
      title: 'โมดูลผู้ดูแลระบบ',
      purpose: 'เปิด/ปิดสถานะห้องปรับปรุง และแก้ไขค่า Settings ในชีต Settings',
      code: readGasFile('AdminService.gs'),
    },
    {
      filename: 'SetupSeed.gs',
      title: 'สคริปต์สร้างชีตและข้อมูลตัวอย่าง',
      purpose: 'รัน setupDatabaseAndSeed() ครั้งแรกเพื่อสร้างทั้ง 5 ชีตและใส่ข้อมูลอาคาร 1 อัตโนมัติ',
      code: readGasFile('SetupSeed.gs'),
    },
    {
      filename: 'Code.gs',
      title: 'API Router (doGet / doPost)',
      purpose: 'จุดรับ Request จากหน้าเว็บ Three.js และส่งผลลัพธ์กลับเป็น JSON',
      code: readGasFile('Code.gs'),
    },
  ];
}

export const SHEET_SCHEMAS: SheetSchemaSpec[] = [
  {
    sheetName: 'Rooms',
    roleDescription: 'เก็บข้อมูลห้องเรียนทั้งหมดในอาคาร พร้อมพิกัด 3D ความจุ อุปกรณ์ และสิทธิ์บทบาทที่จองได้',
    columns: [
      { name: 'room_id', type: 'STRING (PK)', note: 'รหัสห้อง เช่น RM-101' },
      { name: 'building_name', type: 'STRING', note: 'ชื่ออาคาร เช่น อาคาร 1' },
      { name: 'floor / wing', type: 'NUMBER / STRING', note: 'ชั้น และปีกอาคาร (LEFT / RIGHT)' },
      { name: 'room_code / room_name', type: 'STRING', note: 'เลขห้อง 101 และชื่อภาษาไทย' },
      { name: 'room_type / capacity', type: 'STRING / NUMBER', note: 'ประเภทห้อง และความจุสูงสุด' },
      { name: 'equipment_json', type: 'JSON STRING', note: 'รายการอุปกรณ์ในห้อง' },
      { name: 'allowed_roles_csv', type: 'CSV STRING', note: 'เช่น TEACHER,STUDENT,ADMIN' },
      { name: 'is_active', type: 'BOOLEAN', note: 'true = เปิดใช้งาน, false = ปิดปรับปรุง' },
      { name: 'grid_x / grid_z', type: 'NUMBER', note: 'พิกัดวางห้องบนแผนผัง 3D' },
    ],
  },
  {
    sheetName: 'Bookings',
    roleDescription: 'เก็บรายการจองและแยกสถานะ BOOKED (จองแล้ว) ออกจาก IN_USE (เช็กอิน/ผู้ดูแลยืนยัน)',
    columns: [
      { name: 'booking_id', type: 'STRING (PK)', note: 'เช่น BK-20261208-001' },
      { name: 'room_id / user_id', type: 'STRING (FK)', note: 'อ้างอิง Rooms และ Users' },
      { name: 'booking_date', type: 'DATE (YYYY-MM-DD)', note: 'วันที่ใช้งาน' },
      { name: 'start_time / end_time', type: 'TIME (HH:mm)', note: 'เวลาเริ่มต้นและสิ้นสุด' },
      { name: 'purpose / attendee_count', type: 'STRING / NUMBER', note: 'วัตถุประสงค์และจำนวนผู้เข้าใช้' },
      { name: 'status', type: 'ENUM', note: 'BOOKED | IN_USE | COMPLETED | CANCELLED' },
      { name: 'checked_in_at / checked_in_by', type: 'ISO / STRING', note: 'เวลาและผู้ยืนยันการเช็กอิน' },
      { name: 'checked_out_at', type: 'ISO STRING', note: 'เวลาจบการใช้งาน' },
    ],
  },
  {
    sheetName: 'Users',
    roleDescription: 'กำหนดบัญชีผู้ใช้งานและบทบาท (STUDENT, TEACHER, ADMIN) สำหรับตรวจสอบสิทธิ์',
    columns: [
      { name: 'user_id', type: 'STRING (PK)', note: 'เช่น USR-T01, USR-S01, USR-A01' },
      { name: 'email', type: 'STRING', note: 'อีเมลประจำตัว' },
      { name: 'full_name', type: 'STRING', note: 'ชื่อ-นามสกุลที่แสดงในระบบ' },
      { name: 'role', type: 'ENUM', note: 'STUDENT | TEACHER | ADMIN' },
      { name: 'department', type: 'STRING', note: 'กลุ่มสาระ / ชั้นเรียน / ฝ่าย' },
      { name: 'is_active', type: 'BOOLEAN', note: 'สถานะการใช้งานบัญชี' },
    ],
  },
  {
    sheetName: 'UsageLog',
    roleDescription: 'บันทึกประวัติการจอง เช็กอิน ผู้ดูแลยืนยันใช้งาน จบการใช้งาน และยกเลิก (Audit Trail)',
    columns: [
      { name: 'log_id', type: 'STRING (PK)', note: 'รหัสประวัติ' },
      { name: 'booking_id / room_id', type: 'STRING (FK)', note: 'รายการจองและห้องที่เกี่ยวข้อง' },
      { name: 'actor_user_id / actor_name', type: 'STRING', note: 'ผู้ทำรายการ' },
      {
        name: 'action_type',
        type: 'ENUM',
        note: 'BOOKING_CREATED | USER_CHECKIN | ADMIN_CONFIRM_IN_USE | AUTO_REALTIME_CHECKIN | AUTO_TEACHER_CHECKIN | CHECK_OUT | AUTO_CHECKOUT | BOOKING_CANCELLED',
      },
      { name: 'note / timestamp', type: 'STRING / ISO', note: 'รายละเอียดและเวลาบันทึก' },
    ],
  },
  {
    sheetName: 'Settings',
    roleDescription: 'ค่าคอนฟิกระบบแบบ Key-Value เช่น เวลาเปิด-ปิด จำนวนชั่วโมงจองสูงสุด และหน้าต่างเวลาเช็กอิน',
    columns: [
      { name: 'setting_key', type: 'STRING (PK)', note: 'คีย์ตั้งค่า เช่น max_booking_hours' },
      { name: 'setting_value', type: 'STRING', note: 'ค่าที่กำหนด' },
      { name: 'description', type: 'STRING', note: 'คำอธิบายการตั้งค่า' },
    ],
  },
];
