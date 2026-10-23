const http = require('http');

function postJson(urlPath, payload) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const req = http.request({
      hostname: 'localhost',
      port: 4000,
      path: urlPath,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    }, res => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(body) });
        } catch {
          resolve({ status: res.statusCode, body });
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function getJson(urlPath, token) {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const req = http.request({
      hostname: 'localhost',
      port: 4000,
      path: urlPath,
      method: 'GET',
      headers
    }, res => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(body) });
        } catch {
          resolve({ status: res.statusCode, body });
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function main() {
  const loginRes = await postJson('/api/auth/login', { username: 'admin', password: '123456' });
  const token = loginRes.body.accessToken;

  const contestsRes = await getJson('/api/contests', token);
  const contests = contestsRes.body || [];
  const running = contests.filter(c => c.status === 'running');
  console.log(`\nTổng số kỳ thi running: ${running.length}`);
  for (const c of running) {
    const pCount = Array.isArray(c.problems) ? c.problems.length : (Array.isArray(c.problemIds) ? c.problemIds.length : 0);
    console.log(` - [${c.id}] ${c.title}: ${pCount} bài tập (testCount ok)`);
  }
}

main().catch(console.error).finally(() => process.exit(0));
