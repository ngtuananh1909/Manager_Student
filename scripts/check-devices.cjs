#!/usr/bin/env node
'use strict';

/**
 * ChauCaoJudge LAN — Script kiểm tra và liệt kê các máy đã đăng ký
 * Liệt kê các cặp mã (HW Hash, MachineGuid Hash) và phát hiện các máy có mã phần cứng trùng nhau.
 * 
 * Cách dùng:
 *   node scripts/check-devices.cjs
 */

const db = require('../server/database/index.cjs');

async function main() {
  console.log('\n================================================================================');
  console.log('             DANH SÁCH MÁY ĐÃ ĐĂNG KÝ — PHÁT HIỆN TRÙNG LẶP THIẾT BỊ             ');
  console.log('================================================================================\n');

  const allUsers = typeof db.getUsers === 'function' ? (await db.getUsers()) : [];
  const registered = allUsers.filter(u => u.deviceHardwareHash || u.device_hardware_hash);

  if (registered.length === 0) {
    console.log('ℹ️  Chưa có tài khoản nào được ghi nhận thông tin máy (Chế độ "Đăng ký máy" có thể chưa được bật hoặc chưa có học sinh đăng nhập).');
    console.log('');
    process.exit(0);
  }

  // Gom nhóm theo mã phần cứng
  const hwMap = new Map();
  for (const u of registered) {
    const hw = u.deviceHardwareHash || u.device_hardware_hash;
    if (!hwMap.has(hw)) hwMap.set(hw, []);
    hwMap.get(hw).push(u);
  }

  const duplicates = [];
  const unreliables = [];

  const tableData = registered.map((u, idx) => {
    const hw = u.deviceHardwareHash || u.device_hardware_hash;
    const os = u.deviceOsHash || u.device_os_hash;
    const sameHw = hwMap.get(hw) || [];
    const isDup = sameHw.length > 1;
    const otherDups = sameHw.filter(o => o.id !== u.id).map(o => o.username);
    const unreliable = u.deviceUnreliable || u.device_unreliable;

    if (isDup && !duplicates.includes(hw)) duplicates.push(hw);
    if (unreliable && !unreliables.includes(u.username)) unreliables.push({ username: u.username, detail: unreliable });

    let status = '✓ Hợp lệ';
    if (isDup) status = `⚠️ TRÙNG VỚI: ${otherDups.join(', ')}`;
    else if (unreliable) status = `⚠️ KHÔNG TIN CẬY`;

    return {
      'STT': idx + 1,
      'Tài khoản': `@${u.username}`,
      'Họ và tên': u.fullName || u.username,
      'Lớp': u.classId || (Array.isArray(u.classes) ? u.classes[0] : '') || '-',
      'HW Hash (Rút gọn)': hw ? `${hw.slice(0, 10)}...` : '-',
      'OS Hash (Rút gọn)': os ? `${os.slice(0, 10)}...` : '-',
      'Ngày đăng ký': u.deviceRegisteredAt ? new Date(u.deviceRegisteredAt).toLocaleString('vi-VN') : '-',
      'Trạng thái': status
    };
  });

  console.table(tableData);

  console.log('--------------------------------------------------------------------------------');
  console.log(`📊 THỐNG KÊ TỔNG QUAN:`);
  console.log(`   - Tổng số tài khoản đã đăng ký máy: ${registered.length}`);
  console.log(`   - Số mã phần cứng bị trùng lặp:     ${duplicates.length} mã (ảnh hưởng đến ${registered.filter(u => hwMap.get(u.deviceHardwareHash || u.device_hardware_hash).length > 1).length} tài khoản)`);
  console.log(`   - Số máy có phần cứng không tin cậy: ${unreliables.length} tài khoản`);
  console.log('--------------------------------------------------------------------------------\n');

  if (duplicates.length > 0) {
    console.log('⚠️  CẢNH BÁO MÃ PHẦN CỨNG TRÙNG NHAU:');
    for (const hw of duplicates) {
      const users = hwMap.get(hw);
      console.log(`   [!] Mã phần cứng "${hw.slice(0, 16)}..." xuất hiện trên ${users.length} tài khoản:`);
      users.forEach(u => console.log(`       - @${u.username} (${u.fullName})`));
      console.log('       => Nguyên nhân có thể do: 2 học sinh ngồi cùng 1 máy tính; phòng máy ảo VDI dùng chung image; hoặc mainboard generic clone.');
    }
    console.log('');
  }

  if (unreliables.length > 0) {
    console.log('⚠️  DANH SÁCH MÁY CÓ PHẦN CỨNG KHÔNG TIN CẬY (Mainboard / Ổ đĩa / UUID rỗng hoặc mặc định):');
    for (const item of unreliables) {
      console.log(`   [!] @${item.username}: ${item.detail}`);
    }
    console.log('');
  }

  process.exit(0);
}

main().catch(err => {
  console.error('Lỗi kiểm tra thiết bị:', err.message);
  process.exit(1);
});
