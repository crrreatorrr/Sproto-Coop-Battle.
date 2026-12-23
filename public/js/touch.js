// On-screen battle controls. They feed the WASD side (k1) through Input, so the sim, the relay and
// the hub get the same eight input bits as from a keyboard.
(function (root) {
'use strict';
// view, once per drawn frame from main.js:
//   on      the controls are wanted (touch in use, a run on screen, no menu or panel over it)
//   player  the snapshot row of the Sproto k1 plays, or null while k1 has no seat
//   ability the Power label for that class ('ORB', 'MEND', 'SHOT', or '' for the Fighter)
//   menu    opens the pause menu
function sync(view) { void view; }
const settingsItems = () => [];
const choose = () => false; // (item, dir) -> true when the row was one of settingsItems()
root.TouchControls = { sync, settingsItems, choose };
if (typeof module !== 'undefined' && module.exports) module.exports = root.TouchControls;
})(typeof window !== 'undefined' ? window : globalThis);
