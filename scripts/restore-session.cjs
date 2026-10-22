/**
 * Phục hồi 100% phiên làm việc và lịch sử trò chuyện Antigravity (Gemini)
 * Giúp người dùng khi pull code về máy mới có thể tiếp tục y nguyên.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

const CONVERSATION_ID = 'e5556120-2b16-4088-aa5c-18aeaedd1fc4';
const projectRoot = path.resolve(__dirname, '..');
const sessionZip = path.join(projectRoot, '.agents', 'sessions', `${CONVERSATION_ID}.zip`);
const targetDir = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'brain', CONVERSATION_ID);

function restoreSession() {
  console.log('======================================================');
  console.log('🤖 KHÔI PHỤC PHIÊN TRÒ CHUYỆN ANTIGRAVITY (GEMINI)');
  console.log('======================================================');
  console.log(`📌 Conversation ID: ${CONVERSATION_ID}`);
  console.log(`📦 File sao lưu:    ${sessionZip}`);
  console.log(`🎯 Thư mục đích:   ${targetDir}`);

  if (!fs.existsSync(sessionZip)) {
    console.error(`❌ Không tìm thấy file sao lưu tại: ${sessionZip}`);
    process.exit(1);
  }

  try {
    fs.mkdirSync(targetDir, { recursive: true });

    console.log('\n⏳ Đang giải nén toàn bộ dữ liệu transcript và brain...');
    let extracted = false;

    // Ưu tiên dùng tar (cực nhanh, có sẵn trên Windows 10/11, Linux, macOS)
    try {
      execSync(`tar -xf "${sessionZip}" -C "${targetDir}"`, { stdio: 'ignore' });
      extracted = true;
    } catch (e) {}

    if (!extracted) {
      if (process.platform === 'win32') {
        execSync(`powershell -NoProfile -Command "Expand-Archive -LiteralPath '${sessionZip}' -DestinationPath '${targetDir}' -Force"`, {
          stdio: 'inherit'
        });
      } else {
        execSync(`unzip -o "${sessionZip}" -d "${targetDir}"`, {
          stdio: 'inherit'
        });
      }
    }

    console.log('\n✅ KHÔI PHỤC THÀNH CÔNG 100% PHIÊN LÀM VIỆC Y NGUYÊN!');
    console.log('👉 Bây giờ bạn có thể mở Antigravity hoặc chạy lệnh:');
    console.log(`   agy resume ${CONVERSATION_ID}`);
    console.log('   (Toàn bộ tin nhắn, câu hỏi, code và bối cảnh sẽ hiện lại đầy đủ)');
    console.log('======================================================\n');
  } catch (err) {
    console.error('❌ Lỗi khi giải nén phiên làm việc:', err.message);
    process.exit(1);
  }
}

restoreSession();
