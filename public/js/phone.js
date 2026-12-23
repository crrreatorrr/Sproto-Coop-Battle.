// Phones and tablets: how much room the canvas has, the graphics setting, and keeping the screen on.
// main.js calls sync() and frame() once per drawn frame; render.js and asset-loader.js read quality().
(function (root) {
'use strict';
// Touch is the input in use: a finger was the last thing the player used, or nothing was used yet
// on a device whose main pointer is a finger.
const touch = () => !!root.Input && root.Input.lastKind() === 'touch';
// CSS pixels the 640x360 canvas may fill.
function room() { return { w: root.innerWidth, h: root.innerHeight }; }
// Canvas pixels per game pixel at a CSS scale of k.
function density(k) { return k * (root.devicePixelRatio || 1) > 1 ? 2 : 1; }
// A phone-size picture: menus use their large-text, large-target layouts.
let scale = 1;
const compact = () => touch() && scale < 1.5;
const quality = () => 'high'; // 'high' | 'medium' | 'low', after AUTO is resolved
// Rows for the settings screen, and what a row does (dir -1 or 1). choose: false when not its row.
const settingsItems = () => [];
const choose = () => false;
// view: { screen, playing, live } from main.js. live: a run is on screen and not paused.
function sync(view) { void view; }
function frame(now, dt) { void now; void dt; }
root.Phone = { touch, compact, room, density, setScale: k => { scale = k; }, quality, settingsItems, choose, sync, frame };
if (typeof module !== 'undefined' && module.exports) module.exports = root.Phone;
})(typeof window !== 'undefined' ? window : globalThis);
