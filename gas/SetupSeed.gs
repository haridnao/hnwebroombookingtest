/**
 * SetupSeed.gs
 * รันฟังก์ชัน setupDatabaseAndSeed() เพียงครั้งเดียวเพื่อสร้างทั้ง 5 ชีตพร้อมข้อมูลตัวอย่างอาคาร 1
 */

function setupDatabaseAndSeed() {
  var ss = getSpreadsheet_();
  var today = formatIsoDate_(new Date());

  Object.keys(SCHEMAS).forEach(function (sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    } else {
      sheet.clearContents();
    }
    var headers = SCHEMAS[sheetName];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#E2E8F0');
    sheet.setFrozenRows(1);
  });

  var seedUsers = [
    ['USR-T01', 'ajarn.nicha@school.ac.th', 'อ.ณิชา พัฒนากูล', 'TEACHER', 'กลุ่มสาระวิทยาศาสตร์และเทคโนโลยี', true],
    ['USR-T02', 'ajarn.kitti@school.ac.th', 'อ.กิตติ วิทยาการ', 'TEACHER', 'กลุ่มสาระคณิตศาสตร์และคอมพิวเตอร์', true],
    ['USR-S01', 'student.tonkla@school.ac.th', 'นายต้นกล้า วงศ์สวัสดิ์', 'STUDENT', 'ชั้นมัธยมศึกษาปีที่ 5/1', true],
    ['USR-A01', 'admin.somchai@school.ac.th', 'คุณสมชาย ดูแลอาคาร', 'ADMIN', 'ฝ่ายอาคารสถานที่และโสตฯ', true]
  ];
  seedUsers.forEach(function (row) { getSheet_(SHEET_NAMES.USERS).appendRow(row); });

  var seedRooms = [
    ['RM-101', 'อาคาร 1 — อาคารเรียนนวัตกรรม', 1, 'LEFT', '101', 'ห้องเรียนอัจฉริยะ 101', 'Smart Classroom', 40, '["กระดานอัจฉริยะ 75\\"", "โปรเจกเตอร์", "ไมค์ไร้สาย"]', 'TEACHER,STUDENT,ADMIN', true, '', '#38BDF8', -6.5, -5.8],
    ['RM-102', 'อาคาร 1 — อาคารเรียนนวัตกรรม', 1, 'LEFT', '102', 'ห้องปฏิบัติการคอมพิวเตอร์ 102', 'Computer Lab', 32, '["คอมพิวเตอร์ 32 เครื่อง", "จอกลาง 85\\""]', 'TEACHER,ADMIN', true, '', '#818CF8', -6.5, 0],
    ['RM-103', 'อาคาร 1 — อาคารเรียนนวัตกรรม', 1, 'LEFT', '103', 'ห้องบรรยายรวม 103', 'Lecture Room', 50, '["โปรเจกเตอร์คู่", "ระบบเสียงสเตอริโอ"]', 'TEACHER,STUDENT,ADMIN', true, '', '#FB923C', -6.5, 5.8],
    ['RM-104', 'อาคาร 1 — อาคารเรียนนวัตกรรม', 1, 'RIGHT', '104', 'ห้องสตูดิโอสื่อสร้างสรรค์ 104', 'Creative Studio', 24, '["ชุดไฟสตูดิโอ", "ฉากเขียว", "แท็บเล็ตวาดภาพ"]', 'TEACHER,STUDENT,ADMIN', true, '', '#F472B6', 6.5, -5.8],
    ['RM-105', 'อาคาร 1 — อาคารเรียนนวัตกรรม', 1, 'RIGHT', '105', 'ห้องประชุมกลุ่มย่อย 105', 'Seminar Pod', 16, '["ทีวี 65\\"", "ไวท์บอร์ดกระจก"]', 'TEACHER,STUDENT,ADMIN', true, '', '#34D399', 6.5, 0],
    ['RM-106', 'อาคาร 1 — อาคารเรียนนวัตกรรม', 1, 'RIGHT', '106', 'ห้องทดลองหุ่นยนต์และ IoT 106', 'Robotics Lab', 28, '["ชุดคิทหุ่นยนต์", "เครื่องพิมพ์ 3 มิติ"]', 'TEACHER,ADMIN', true, '', '#FBBF24', 6.5, 5.8]
  ];
  seedRooms.forEach(function (row) { getSheet_(SHEET_NAMES.ROOMS).appendRow(row); });

  var seedBookings = [
    ['BK-' + today.replace(/-/g, '') + '-001', 'RM-101', 'USR-T01', 'อ.ณิชา พัฒนากูล', 'TEACHER', today, '09:00', '10:30', 'วิชาวิทยาการคำนวณ ม.5', 34, 'IN_USE', today + 'T08:15:00Z', today + 'T08:55:00Z', 'อ.ณิชา พัฒนากูล', ''],
    ['BK-' + today.replace(/-/g, '') + '-006', 'RM-101', 'USR-T02', 'อ.กิตติ วิทยาการ', 'TEACHER', today, '10:30', '12:00', 'สอนต่อรายวิชาโครงงาน AI ม.6 (คิวครูถัดไป)', 30, 'BOOKED', today + 'T08:18:00Z', '', '', ''],
    ['BK-' + today.replace(/-/g, '') + '-002', 'RM-102', 'USR-T01', 'อ.ณิชา พัฒนากูล', 'TEACHER', today, '09:00', '10:30', 'เตรียมสอบปฏิบัติเขียนโปรแกรม Python', 28, 'BOOKED', today + 'T08:20:00Z', '', '', ''],
    ['BK-' + today.replace(/-/g, '') + '-003', 'RM-104', 'USR-S01', 'นายต้นกล้า วงศ์สวัสดิ์', 'STUDENT', today, '09:00', '10:30', 'ชมรมสื่อสร้างสรรค์', 14, 'IN_USE', today + 'T08:25:00Z', today + 'T08:58:00Z', 'คุณสมชาย ดูแลอาคาร', '']
  ];
  seedBookings.forEach(function (row) { getSheet_(SHEET_NAMES.BOOKINGS).appendRow(row); });

  var seedSettings = [
    ['building_name', 'อาคาร 1 — อาคารเรียนนวัตกรรม', 'ชื่ออาคารหลัก'],
    ['open_time', '07:30', 'เวลาเปิดให้บริการ'],
    ['close_time', '22:00', 'เวลาปิดให้บริการ'],
    ['max_booking_hours', '4', 'จำนวนชั่วโมงสูงสุดต่อการจอง 1 ครั้ง'],
    ['advance_booking_days', '14', 'จำนวนวันจองล่วงหน้าสูงสุด'],
    ['checkin_window_before_min', '15', 'เช็กอินล่วงหน้าได้ (นาที)'],
    ['checkin_window_after_min', '20', 'เช็กอินช้าสุดหลังเริ่มคาบ (นาที)'],
    ['allow_student_booking', 'true', 'อนุญาตให้นักศึกษาจองห้อง'],
    ['require_admin_for_lab', 'false', 'ต้องให้ผู้ดูแลอนุมัติห้องแล็บ'],
    ['auto_checkout_enabled', 'true', 'สิ้นสุดการใช้งานห้องอัตโนมัติตามเวลาปัจจุบัน'],
    ['auto_teacher_checkin_enabled', 'true', 'เช็กอินเข้าใช้งานอัตโนมัติเมื่อมีครูจองคิวใช้งานต่อ']
  ];
  seedSettings.forEach(function (row) { getSheet_(SHEET_NAMES.SETTINGS).appendRow(row); });

  SpreadsheetApp.flush();
}
