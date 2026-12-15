/* utils.js
   Small helpers shared by the other files. */
function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
function smooth(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
var $ = function (id) { return document.getElementById(id); };
export const NS = 22186;     // sentences, exactly as in the original video
export const T_END = 29;     // seconds
export { clamp, smooth, mulberry, $ };
