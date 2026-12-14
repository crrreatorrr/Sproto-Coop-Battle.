// Audio callers (static scan, AUDIO_SPEC §9): only public/js/audio*.js makes sound. No other page
// script or HTML creates an AudioContext, an Audio element or an <audio> tag, and main.js reaches
// Audio2 only through snd() (calls) and aud() (menu reads), both wrapped in try/catch, so a sound
// error never reaches a step or a frame and gameplay never branches on audio.
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['audio', 'assets', 'fonts'].includes(e.name)) walk(p); } else if (/\.(js|mjs|html)$/.test(e.name)) files.push(p);
  }
})(PUB);
const rel = p => path.relative(ROOT, p).split(path.sep).join('/');
const isAudio = p => /^public\/js\/audio[\w-]*\.js$/.test(rel(p));
assert.ok(files.some(p => rel(p) === 'public/js/main.js') && files.some(p => rel(p) === 'public/index.html'), 'the scan sees main.js and index.html');
assert.ok(files.filter(isAudio).length >= 3, 'audio.js, audio-engine.js and audio-events.js are in the tree');

// ---- 1. nothing outside the audio files creates audio ----
const MAKERS = [/new\s+Audio\s*\(/, /\bAudioContext\b/, /\bwebkitAudioContext\b/, /<audio\b/i, /\bOfflineAudioContext\b/];
const makers = [];
for (const p of files) {
  if (isAudio(p)) continue;
  const src = fs.readFileSync(p, 'utf8');
  for (const re of MAKERS) if (re.test(src)) makers.push(rel(p) + ' ' + re);
}
assert.deepStrictEqual(makers, [], 'audio created outside public/js/audio*.js');

// ---- 2. only main.js touches Audio2, and only through snd / aud ----
const users = files.filter(p => !isAudio(p) && /\bAudio2\b/.test(fs.readFileSync(p, 'utf8'))).map(rel);
assert.deepStrictEqual(users, ['public/js/main.js'], 'Audio2 users');
const main = fs.readFileSync(path.join(PUB, 'js', 'main.js'), 'utf8');
// Code only: whole-line and trailing `// ` comments dropped (comments may name Audio2).
const code = main.split('\n').map(l => (/^\s*\/\//.test(l) ? '' : l.replace(/\s\/\/ .*$/, ''))).join('\n');
assert.strictEqual((code.match(/\bAudio2\b/g) || []).length, 1, 'main.js names Audio2 once, as A');
assert.ok(/\bA = Audio2\b/.test(main));
// Direct member use of A (A.x, A.x(), A['x']) bypasses the try/catch. Allow-list: none.
const ALLOW = [];
const direct = (code.match(/\bA\s*(\.\s*[A-Za-z_$][\w$]*|\[\s*['"][^'"]+['"]\s*\])/g) || []).filter(m => !ALLOW.includes(m));
assert.deepStrictEqual(direct, [], 'Audio2 used directly in main.js, not through snd / aud');
const body = name => { const m = main.match(new RegExp('function ' + name + '\\(fn, \\.\\.\\.args\\) \\{([^\\n]*)\\}')); return m && m[1]; };
for (const name of ['snd', 'aud']) assert.ok(/try \{.*A\[fn\].*\} catch/.test(body(name) || ''), name + ' wraps the call in try/catch');
assert.ok(/const sfx = n => snd\('ui', n\);/.test(main), 'sfx is snd(\'ui\')');

// ---- 3. what may be read back ----
// aud() only for menu reads and the hub release fallback; snd()'s result only where documented.
const reads = [...main.matchAll(/\baud\('([a-zA-Z]+)'/g)].map(m => m[1]);
assert.ok(reads.length > 0);
assert.deepStrictEqual([...new Set(reads)].sort(), ['ensure', 'isMuted', 'padNeedsGesture', 'volume'], 'aud() reads');
const branches = [...code.matchAll(/[!(=?:|&]\s*snd\(([^)]*)\)|snd\(([^)]*)\)\s*(\|\||&&|\?)/g)].map(m => (m[1] || m[2]).trim());
assert.deepStrictEqual(branches, ["'release'"], 'snd() results used only for the hub release fallback');
const auds = [...main.matchAll(/\baud\(/g)].length - 1; // minus the definition
assert.ok(auds <= 8, 'aud() stays a handful of menu reads (' + auds + ')');

console.log('audio-callers: ' + files.length + ' files scanned, no audio outside public/js/audio*.js, main.js through snd / aud');
