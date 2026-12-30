import { spawn } from 'child_process';

const server = spawn('node', ['build/index.js'], { cwd: process.cwd(), stdio: ['pipe', 'pipe', 'pipe'] });

let stdout = '';
server.stdout.on('data', (d) => { stdout += d.toString(); });
server.stderr.on('data', (d) => process.stderr.write('[srv] ' + d.toString()));

const send = (obj) => server.stdin.write(JSON.stringify(obj) + '\n');

send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } } });
send({ jsonrpc: '2.0', method: 'notifications/initialized' });
send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'view_pdf', arguments: { url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' } } });
send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'view_pdf', arguments: { url: 'https://www.orimi.com/pdf-test.pdf', pages: [1, 2] } } });

setTimeout(() => {
  server.stdin.end();
  const lines = stdout.trim().split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  for (const id of [2, 3]) {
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
}, 60000);
