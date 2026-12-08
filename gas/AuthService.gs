/**
 * AuthService.gs
 * โมดูลตรวจสอบสิทธิ์ผู้ใช้งาน (Users & Roles) จาก Google Sheets
 */

function findUserByIdOrEmail_(userId, email) {
  var users = readTable_(SHEET_NAMES.USERS);
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (userId && String(u.user_id) === String(userId)) return u;
    if (email && String(u.email).toLowerCase() === String(email).toLowerCase()) return u;
  }
  return null;
}

function assertAuthorizedUser_(userId) {
  var user = findUserByIdOrEmail_(userId, null);
  if (!user) {
    throw new Error('ERR_UNAUTHORIZED_USER: ไม่พบข้อมูลผู้ใช้งานในระบบ');
  }
  if (String(user.is_active).toLowerCase() === 'false' || user.is_active === false) {
    throw new Error('ERR_USER_SUSPENDED: บัญชีผู้ใช้งานถูกระงับสิทธิ์ชั่วคราว');
  }
  return user;
}

function assertAdmin_(userId) {
  var user = assertAuthorizedUser_(userId);
  if (String(user.role).toUpperCase() !== 'ADMIN') {
    throw new Error('ERR_ADMIN_ONLY: ฟังก์ชันนี้สงวนสิทธิ์เฉพาะผู้ดูแลระบบ (ADMIN)');
  }
  return user;
}

function canUserBookRoom_(user, room, settings) {
  var role = String(user.role).toUpperCase();
  if (role === 'STUDENT' && !settings.allow_student_booking) {
    return { allowed: false, reason: 'ระบบปิดสิทธิ์การจองสำหรับนักศึกษาชั่วคราว' };
  }
  var allowedRoles = String(room.allowed_roles_csv || '')
    .split(',')
    .map(function (r) { return r.trim().toUpperCase(); });
  if (allowedRoles.indexOf(role) === -1) {
    return { allowed: false, reason: 'สิทธิ์ ' + role + ' ไม่สามารถจองห้อง ' + room.room_code + ' ได้' };
  }
  return { allowed: true };
}
