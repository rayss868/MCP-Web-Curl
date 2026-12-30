import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

// Regression test for issue #2: download_file must not write outside
// destinationFolder via a traversal `filename`.
const dest = path.join(os.tmpdir(), `curl-dl-test-${process.pid}`);
const outside = path.join(os.tmpdir(), `curl-dl-escape-${process.pid}.txt`);
fs.rmSync(dest, { recursive: true, force: true });
fs.rmSync(outside, { recursive: true, force: true });

const url = 'https://example.com';
const server = spawn('node', ['build/index.js'], { cwd: process.cwd(), stdio: ['pipe', 'pipe', 'pipe'] });

let stdout = '';
server.stdout.on('data', (d) => { stdout += d.toString(); });
server.stderr.on('data', () => {});

const send = (obj) => server.stdin.write(JSON.stringify(obj) + '\n');

send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } } });
send({ jsonrpc: '2.0', method: 'notifications/initialized' });

// 1. traversal via relative `..` segments -> must be rejected
send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'download_file', arguments: {
  url, destinationFolder: dest, filename: `..\\..\\${path.basename(outside)}`,
} } });

// 2. absolute filename -> must be rejected
send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'download_file', arguments: {
  url, destinationFolder: dest, filename: outside,
} } });

// 3. benign filename -> must succeed and land inside dest
const goodName = `ok-${process.pid}.html`;
send({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'download_file', arguments: {
  url, destinationFolder: dest, filename: goodName,
} } });

setTimeout(() => {
  server.stdin.end();
  const lines = stdout.trim().split('\n').filter(Boolean)
    .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);

  const call = (id) => lines.find((m) => m.id === id);
  const text = (id) => call(id)?.result?.content?.[0]?.text ?? JSON.stringify(call(id) ?? 'no response').slice(0, 300);
  const isErr = (id) => call(id)?.result?.isError === true;

  let failures = 0;
  const check = (label, cond, detail) => {
    console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${detail ? ` -- ${detail}` : ''}`);
    if (!cond) failures++;
  };

  check('traversal rejected', isErr(2), text(2));
  check('no file written outside dest', !fs.existsSync(outside), outside);
  check('absolute filename rejected', isErr(3), text(3));
  check('benign download succeeded', !isErr(4), text(4));
  check('benign file inside dest', fs.existsSync(path.join(dest, goodName)), path.join(dest, goodName));

  fs.rmSync(dest, { recursive: true, force: true });
  fs.rmSync(outside, { recursive: true, force: true });
  console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURE(S)`);
  process.exit(failures === 0 ? 0 : 1);
}, 60000);
