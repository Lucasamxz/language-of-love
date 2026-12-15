/* petalCoordinates.js
   1) Draws every phrase into one texture atlas.
   2) Decides where each of the 22,186 words sits on a petal, the stem or a leaf
      (surface coordinates u, v; the shader turns those into 3D positions). */
import { LANGS } from "./languageData.js";
import { NS, clamp, mulberry } from "./utils.js";

const NL = LANGS.length;
var CW = 256, CH = 52, COLS = 8, AW = 2048, AH = 1024;
var atlas = document.createElement("canvas"); atlas.width = AW; atlas.height = AH;
var actx = atlas.getContext("2d");
var FONT = '"Noto Sans","Noto Sans CJK SC","Segoe UI","Helvetica Neue",system-ui,"Arial Unicode MS",sans-serif';
var rects = [], aspects = [];
(function buildAtlas() {
  actx.clearRect(0, 0, AW, AH);
  actx.fillStyle = "#fff"; actx.textBaseline = "middle"; actx.textAlign = "left";
  for (var i = 0; i < NL; i++) {
    var cx = (i % COLS) * CW, cy = Math.floor(i / COLS) * CH;
    var size = 28; actx.font = "600 " + size + "px " + FONT;
    var w = actx.measureText(LANGS[i][1]).width, maxW = CW - 14;
    if (w > maxW) { size = Math.floor(size * maxW / w); actx.font = "600 " + size + "px " + FONT; w = actx.measureText(LANGS[i][1]).width; }
    var used = Math.ceil(w) + 8;
    actx.fillText(LANGS[i][1], cx + 4, cy + CH / 2 + 1);
    rects.push([(cx + 2) / AW, 1 - (cy + CH - 1) / AH, (used) / AW, (CH - 2) / AH]);
    aspects.push(used / (CH - 2));
  }
})();

/* ------------------------------------------------------ geometry layout */
function hwPetal(u, W) { return W * Math.sqrt(Math.max(Math.sin(Math.PI * Math.pow(u, 1.5)), 0)); }
function hwLeaf(u, W) { return W * Math.pow(Math.max(Math.sin(Math.PI * Math.pow(u, 0.8)), 0), 0.9); }

function packRows(L, hw, h, rng) {
  var out = [], R = Math.max(1, Math.floor(L / h));
  for (var r = 0; r < R; r++) {
    var u = (r + 0.5) / R, half = hw(u);
    if (half < h * 0.45) continue;
    var x = -half + rng() * h * 0.4;
    for (;;) {
      var li = (rng() * NL) | 0, w = aspects[li] * h * 0.9;
      if (x + w > half) break;
      out.push([u, (x + w / 2) / half, li]); x += w * 1.03;
    }
  }
  return out;
}
function fitRows(L, hw, n, seed) {
  var lo = 0.002, hi = 0.4, best = null;
  for (var it = 0; it < 26; it++) {
    var mid = Math.sqrt(lo * hi), res = packRows(L, hw, mid, mulberry(seed));
    if (res.length >= n) { lo = mid; best = { h: mid, w: res }; } else hi = mid;
  }
  if (!best) best = { h: lo, w: packRows(L, hw, lo, mulberry(seed)) };
  return best;
}
function packStem(h, rng) {
  var out = [], R = Math.max(8, Math.floor(2 * Math.PI * 0.075 / h)), LEN = 3.4;
  for (var r = 0; r < R; r++) {
    var th = (r + 0.5) / R * Math.PI * 2, s = rng() * 0.01;
    for (;;) {
      var li = (rng() * NL) | 0, w = aspects[li] * h * 0.9 / LEN;
      if (s + w > 1) break;
      out.push([s + w / 2, th, li]); s += w * 1.03;
    }
  }
  return out;
}
function fitStem(n, seed) {
  var lo = 0.002, hi = 0.2, best = null;
  for (var it = 0; it < 26; it++) {
    var mid = Math.sqrt(lo * hi), res = packStem(mid, mulberry(seed));
    if (res.length >= n) { lo = mid; best = { h: mid, w: res }; } else hi = mid;
  }
  return best || { h: lo, w: packStem(lo, mulberry(seed)) };
}

var rng = mulberry(20241214);
var inst = [];   // {kind, ang, t, u, v, h, li}
var LAYERS = [3, 5, 5, 6, 7, 8, 9, 10], K = LAYERS.length;
var N_STEM = 3300, N_LEAF = 990, N_PET = NS - N_STEM - N_LEAF;
(function layout() {
  var petals = [], area = 0, k, j;
  for (k = 0; k < K; k++) {
    var t = k / (K - 1), L = 0.5 + (1.3 - 0.5) * Math.pow(t, 0.85), W = L * 0.66;
    for (j = 0; j < LAYERS[k]; j++) {
      petals.push({ t: t, L: L, W: W, ang: j / LAYERS[k] * Math.PI * 2 + k * 0.82 + (rng() - 0.5) * 0.15 });
      area += L * W;
    }
  }
  petals.forEach(function (p, idx) {
    var n = Math.round(N_PET * (p.L * p.W) / area);
    var fit = fitRows(p.L, function (u) { return hwPetal(u, p.W); }, n, 100 + idx);
    fit.w.forEach(function (w) { inst.push({ kind: 0, ang: p.ang, t: p.t, u: w[0], v: w[1], h: fit.h * (0.92 + rng() * 0.16), li: w[2] }); });
  });
  var st = fitStem(N_STEM, 777);
  st.w.forEach(function (w) { inst.push({ kind: 1, ang: 0, t: 0, u: w[0], v: w[1], h: st.h * (0.92 + rng() * 0.16), li: w[2] }); });
  var leaves = [[0.0, 0.5], [0.5, 3.7], [1.0, 2.0]];
  leaves.forEach(function (lf, idx) {
    var Ll = 0.95 + (0.65 - 0.95) * lf[0], Wl = 0.28 * Ll;
    var fit = fitRows(Ll * 1.1, function (u) { return hwLeaf(u, Wl); }, N_LEAF / 3, 900 + idx);
    fit.w.forEach(function (w) { inst.push({ kind: 2, ang: lf[1], t: lf[0], u: w[0], v: w[1], h: fit.h * (0.92 + rng() * 0.16), li: w[2] }); });
  });
  // land on exactly 22,186 sentences
  while (inst.length > NS) inst.splice((rng() * inst.length) | 0, 1);
  while (inst.length < NS) { var c = inst[(rng() * inst.length) | 0]; inst.push({ kind: c.kind, ang: c.ang, t: c.t, u: clamp(c.u + (rng() - 0.5) * 0.02, 0.02, 0.98), v: c.v, h: c.h, li: (rng() * NL) | 0 }); }
})();

export { NL, atlas, rects, aspects, inst, rng };
