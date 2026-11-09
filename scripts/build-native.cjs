/**
 * Script biên dịch Rust Native Judge Addon (.node) qua NAPI-RS
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const nativeDir = path.join(rootDir, 'native-judge');
const serverDir = path.join(rootDir, 'server');

console.log('🔨 Đang bắt đầu biên dịch Rust Native Judge Sandbox (NAPI-RS)...');

// Đảm bảo node.exe được copy sang node_lib/libnode.dll cho Windows GNU linker
const nodeLibDir = path.join(nativeDir, 'node_lib');
fs.mkdirSync(nodeLibDir, { recursive: true });
const libnodeDll = path.join(nodeLibDir, 'libnode.dll');
if (!fs.existsSync(libnodeDll)) {
  const nodeExe = process.execPath;
  if (fs.existsSync(nodeExe)) {
    console.log(`📦 Đang chuẩn bị thư viện liên kết từ: ${nodeExe}`);
    fs.copyFileSync(nodeExe, libnodeDll);
  }
}

// Chạy cargo build --release
const cargoEnv = Object.assign({}, process.env, {
  LIBNODE_PATH: nodeLibDir,
  PATH: `${path.join(process.env.USERPROFILE || '', '.cargo', 'bin')};${process.env.PATH || ''}`
});

try {
  execSync('cargo build --release', {
    cwd: nativeDir,
    env: cargoEnv,
    stdio: 'inherit'
  });
} catch (err) {
  console.error('❌ Lỗi khi thực thi cargo build --release:', err.message);
  process.exit(1);
}

// Sao chép kết quả .dll -> .node
const releaseDll = path.join(nativeDir, 'target', 'release', 'native_judge.dll');
if (fs.existsSync(releaseDll)) {
  const targetNodeInNative = path.join(nativeDir, 'native_judge.node');
  const targetNodeInServer = path.join(serverDir, 'native_judge.node');

  fs.copyFileSync(releaseDll, targetNodeInNative);
  fs.copyFileSync(releaseDll, targetNodeInServer);

  console.log('✅ Đã biên dịch và phân phối thành công module:');
  console.log('   ->', targetNodeInNative);
  console.log('   ->', targetNodeInServer);
} else {
  console.error('❌ Không tìm thấy tệp nhị phân release: ' + releaseDll);
  process.exit(1);
}
