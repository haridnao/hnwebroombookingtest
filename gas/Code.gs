/**
 * Code.gs
 * จุดรับคำขอ HTTP API (doGet / doPost) สำหรับเชื่อมกับหน้าเว็บ Three.js
 */

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = params.action || 'getState';

    if (action === 'getState') {
      var state = getSystemState_(params.date, params.start_time, params.end_time);
      return jsonResponse_({ ok: true, data: state });
    }

    return jsonResponse_({ ok: false, code: 'ERR_UNKNOWN_ACTION', error: 'ไม่พบ action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, code: 'ERR_SERVER', error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    var action = body.action;

    if (action === 'createBooking') {
      return jsonResponse_(createBooking_(body.payload || {}, body.now_iso));
    }
    if (action === 'checkIn') {
      return jsonResponse_(checkInBooking_(body.booking_id, body.actor_user_id, false));
    }
    if (action === 'adminConfirmInUse') {
      return jsonResponse_(checkInBooking_(body.booking_id, body.actor_user_id, true));
    }
    if (action === 'checkOut') {
      return jsonResponse_(updateBookingTerminalState_(body.booking_id, body.actor_user_id, 'CHECK_OUT'));
    }
    if (action === 'cancelBooking') {
      return jsonResponse_(updateBookingTerminalState_(body.booking_id, body.actor_user_id, 'CANCEL'));
    }
    if (action === 'toggleRoomActive') {
      return jsonResponse_(adminToggleRoomActive_(body.actor_user_id, body.room_id, body.is_active, body.maintenance_note));
    }
    if (action === 'updateSettings') {
      return jsonResponse_(adminUpdateSettings_(body.actor_user_id, body.updates || {}));
    }
    if (action === 'reconcileQueue') {
      return jsonResponse_(reconcileBookingQueue_(body.now_iso));
    }

    return jsonResponse_({ ok: false, code: 'ERR_UNKNOWN_ACTION', error: 'ไม่พบ action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, code: 'ERR_SERVER', error: String(err.message || err) });
  }
}
