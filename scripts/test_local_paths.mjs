import { spawn } from 'child_process';
import fs from 'fs';

// Prepare a local PDF by downloading one
const pdfRes = await fetch('https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf');
fs.writeFileSync('scripts/local_test.pdf', Buffer.from(await pdfRes.arrayBuffer()));

const server = spawn('node', ['build/index.js'], { cwd: process.cwd(), stdio: ['pipe', 'pipe', 'pipe'] });

let stdout = '';
server.stdout.on('data', (d) => { stdout += d.toString(); });
server.stderr.on('data', () => {});

const send = (obj) => server.stdin.write(JSON.stringify(obj) + '\n');

send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } } });
send({ jsonrpc: '2.0', method: 'notifications/initialized' });
// Local image (absolute Windows path)
send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'view_image', arguments: { url: 'C:\\Users\\rayss\\AppData\\Local\\Temp\\terax-image\\image-20261220-001014-480.png' } } });
// Local PDF (absolute path)
send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'view_pdf', arguments: { url: 'D:\\All_project\\own\\AI_Coder\\Native Tools\\curl\\scripts\\local_test.pdf' } } });
// Missing file -> clean error
send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'view_image', arguments: { url: 'D:\\does\\not\\exist.png' } } });

setTimeout(() => {
  server.stdin.end();
  const lines = stdout.trim().split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  for (const id of [2, 3, 4]) {
    const call = lines.find(m => m.id === id);
    console.log(`--- call ${id} ---`);
    if (call && call.result && call.result.content) {
      let images = 0;
      for (const c of call.result.content) {
        if (c.type === 'image') { images++; console.log(`IMAGE BLOCK: mimeType=${c.mimeType}, base64 length=${c.data.length}`); }
        else if (c.type === 'text') console.log(`TEXT BLOCK: ${c.text}`);
      }
      console.log(`total image blocks: ${images}, isError: ${call.result.isError === true}`);
    } else {
      console.log('NO/UNEXPECTED RESPONSE:', call ? JSON.stringify(call).slice(0, 300) : stdout.slice(-300));
    }
  }
  process.exit(0);
}, 40000);
