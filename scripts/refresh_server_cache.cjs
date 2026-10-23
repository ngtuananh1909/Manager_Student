const http = require('http');
const db = require('../server/database/index.cjs');
const auth = require('../server/auth.cjs');

async function main() {
  if (db._syncPromise) await db._syncPromise;
  const admin = db.getUser('admin');
  if (!admin) {
    console.error('Không tìm thấy tài khoản admin');
    return;
  }
  const token = auth.generateToken(admin);
  console.log('Generated admin token successfully.');

  const options = {
    hostname: 'localhost',
    port: 4000,
    path: '/api/problems?refresh=true',
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${token}`
    }
  };

  const req = http.request(options, (res) => {
    let data = '';
    res.on('data', chunk => { data += chunk; });
    res.on('end', () => {
      console.log(`Server response status: ${res.statusCode}`);
      try {
        const parsed = JSON.parse(data);
        console.log(`Successfully reloaded server cache! Total problems in running server: ${parsed.length}`);
      } catch (e) {
        console.log(`Response length: ${data.length}`);
      }
    });
  });

  req.on('error', (e) => {
    console.error(`Request error: ${e.message}`);
  });

  req.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
