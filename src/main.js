/* main.js
   Renderer, camera path, timeline (counters, phases) and the play loop. */
import * as THREE from "three";
import "./style.css";
import { LANGS } from "./languageData.js";
import { NS, T_END, clamp, smooth, mulberry, $ } from "./utils.js";
import { NL, atlas, rects, aspects, inst, rng } from "./petalCoordinates.js";
import { VERT, FRAG } from "./wordShaders.js";

/* ------------------------------------------------------------ renderer */
var vp = $("vp"), canvas = $("gl");
var renderer, scene, camera, mat, dust;
try {
  renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
} catch (e) { renderer = null; }
if (!renderer) { vp.insertAdjacentHTML("beforeend", '<p style="position:absolute;inset:auto 16px 40px;text-align:center;color:#8e8aa6;font:14px sans-serif">WebGL is not available in this browser.</p>'); }

var TOTAL = inst.length;
function lerp(a, b, x) { return a + (b - a) * x; }

if (renderer) {
  renderer.setClearColor(0x04040a, 1);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 1, 0.03, 60);

  var geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  var aInfo = new Float32Array(TOTAL * 4), aSurf = new Float32Array(TOTAL * 4), aRect = new Float32Array(TOTAL * 4), aCol = new Float32Array(TOTAL * 3), aAsp = new Float32Array(TOTAL);
  var deep = [0.78, 0.14, 0.34], pale = [1.0, 0.60, 0.72], white = [1.0, 0.88, 0.92];
  inst.forEach(function (d, i) {
    var r = rng(), rr = rects[d.li];
    aInfo[i * 4] = d.kind; aInfo[i * 4 + 1] = d.ang; aInfo[i * 4 + 2] = d.t; aInfo[i * 4 + 3] = r;
    aSurf[i * 4] = d.u; aSurf[i * 4 + 1] = d.v; aSurf[i * 4 + 2] = d.h; aSurf[i * 4 + 3] = rng() * 100;
    aRect.set(rr, i * 4); aAsp[i] = aspects[d.li];
    var c, jit = 0.9 + rng() * 0.2;
    if (d.kind === 0) {
      var m = 0.15 + 0.7 * Math.pow(d.t, 0.8), e = 0.3 * Math.pow(Math.abs(d.v), 3) + 0.28 * Math.pow(d.u, 3);
      c = [0, 1, 2].map(function (q) { var base = lerp(deep[q], pale[q], m); return lerp(base, white[q], e) * jit; });
    } else if (d.kind === 1) {
      c = [0.28 * jit, 0.80 * jit, 0.62 * jit];
    } else {
      var lm = 0.6 + 0.4 * Math.abs(d.v);
      c = [0.20 * jit * lm, 0.66 * jit * lm, 0.48 * jit * lm];
    }
    aCol.set(c, i * 3);
  });
  geo.setAttribute("aInfo", new THREE.InstancedBufferAttribute(aInfo, 4));
  geo.setAttribute("aSurf", new THREE.InstancedBufferAttribute(aSurf, 4));
  geo.setAttribute("aRect", new THREE.InstancedBufferAttribute(aRect, 4));
  geo.setAttribute("aColor", new THREE.InstancedBufferAttribute(aCol, 3));
  geo.setAttribute("aAspect", new THREE.InstancedBufferAttribute(aAsp, 1));
  geo.instanceCount = TOTAL;

  var tex = new THREE.CanvasTexture(atlas);
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  mat = new THREE.ShaderMaterial({
    uniforms: { uAtlas: { value: tex }, uOpen: { value: 0 }, uQ: { value: 0 }, uGlitch: { value: 1 }, uTime: { value: 0 } },
    side: THREE.DoubleSide, transparent: false, depthWrite: true, alphaToCoverage: true,
    vertexShader: VERT,
    fragmentShader: FRAG
  });
  var mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  var dg = new THREE.BufferGeometry(), dn = 220, dp = new Float32Array(dn * 3), dr = mulberry(5);
  for (var i = 0; i < dn; i++) { dp[i * 3] = (dr() - 0.5) * 12; dp[i * 3 + 1] = -1.6 + (dr() - 0.5) * 8; dp[i * 3 + 2] = (dr() - 0.5) * 12; }
  dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
  dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x9a96b8, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.55 }));
  scene.add(dust);

  var ro = new ResizeObserver(fit); ro.observe(vp);
}
function fit() {
  if (!renderer) return;
  var w = Math.max(2, vp.clientWidth), h = Math.max(2, vp.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  draw(T);
}

/* -------------------------------------------------------- camera path */
// time, position xyz, look-at xyz, fov
var KEYS = [
  [0.0,   0.0, -0.45, 4.3,   0.0, -0.35, 0.0, 40],
  [3.5,   0.4, -0.15, 3.7,   0.0, -0.20, 0.0, 40],
  [6.0,   0.9,  1.90, 2.7,   0.0,  0.00, 0.0, 46],
  [8.2,   0.3,  1.30, 1.4,   0.0,  0.05, 0.0, 50],
  [10.4, -0.4,  0.45, 1.0,   0.1,  0.05, 0.2, 58],
  [12.4,  0.3, -0.95, 1.2,   0.0, -1.30, 0.0, 52],
  [15.0,  0.35, -1.90, 0.95, 0.0, -2.10, 0.0, 50],
  [17.0,  1.30,  0.25, 2.7,  0.0,  0.00, 0.0, 44],
  [19.0,  2.50,  1.40, 1.9,  0.0,  0.10, 0.0, 44],
  [21.0, -1.00,  1.70, 2.9,  0.0,  0.00, 0.0, 44],
  [22.6,  0.0, -0.10, 3.6,   0.0, -0.05, 0.0, 42],
  [24.5,  0.0, -1.30, 6.4,   0.0, -1.30, 0.0, 40],
  [29.0,  0.0, -1.30, 6.9,   0.0, -1.30, 0.0, 40]
];
function cr(p0, p1, p2, p3, s) {
  return 0.5 * ((2 * p1) + (-p0 + p2) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s * s + (-p0 + 3 * p1 - 3 * p2 + p3) * s * s * s);
}
var cam = new Array(7);
function camAt(t) {
  var i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  var k0 = KEYS[Math.max(i - 1, 0)], k1 = KEYS[i], k2 = KEYS[i + 1], k3 = KEYS[Math.min(i + 2, KEYS.length - 1)];
  var s = clamp((t - k1[0]) / (k2[0] - k1[0]), 0, 1);
  for (var c = 1; c <= 7; c++) cam[c - 1] = cr(k0[c], k1[c], k2[c], k3[c], s);
  return cam;
}

/* ------------------------------------------------------------ timeline */
function qOf(t) { var x = clamp(t / 10.5, 0, 1); return 0.25 + 0.75 * (1 - Math.pow(1 - x, 1.7)); }
function openOf(t) { return smooth(3.4, 10.0, t); }
function glitchOf(t) { var g = 1 - smooth(0.0, 4.2, t); return g * g; }

var elSent = $("sent"), elLang = $("langs"), elClock = $("clock"), elBar = $("bar"), elVeil = $("veil"), elQuote = $("quote"), elReplay = $("replay"), elPaused = $("paused");
var legend = Array.prototype.slice.call(document.querySelectorAll(".legend span"));
var lastS = -1, lastL = -1, lastC = "";

var T = 0, playing = true, ended = false;
var yaw = 0, pitch = 0, zoom = 1, yawV = 0, pitchV = 0, dirty = false;   // mouse / touch view offsets
function draw(t) {
  var q = qOf(t);
  var s = Math.round(q * TOTAL), l = Math.ceil(q * NL - 1e-6);
  if (s !== lastS) { elSent.textContent = s.toLocaleString("en-US"); lastS = s; }
  if (l !== lastL) { elLang.textContent = l; lastL = l; }
  var ts = Math.floor(t), cs = "00:" + (ts < 10 ? "0" : "") + ts;
  if (cs !== lastC) { elClock.textContent = cs; lastC = cs; }
  elBar.style.width = (t / T_END * 100) + "%";
  var on = [true, t > 1.2, t > 4.0, t > 23.4];
  legend.forEach(function (el, i) { el.classList.toggle("on", on[i]); });
  var veil = smooth(23.2, 26.0, t) * 0.88;
  elVeil.style.opacity = veil;
  elQuote.style.opacity = smooth(24.2, 26.6, t);
  elReplay.classList.toggle("on", t >= 27.2);
  if (!renderer) return;
  mat.uniforms.uQ.value = q; mat.uniforms.uOpen.value = openOf(t);
  mat.uniforms.uGlitch.value = glitchOf(t); mat.uniforms.uTime.value = t;
  var c = camAt(t), bob = Math.sin(t * 0.9) * 0.03;
  // the scripted camera path stays in charge; the mouse adds yaw / pitch / zoom on top of it
  var lx = c[3], ly = c[4], lz = c[5];
  var dx = (c[0] + bob - lx) * zoom, dy = (c[1] - ly) * zoom, dz = (c[2] - lz) * zoom;
  var cy = Math.cos(yaw), sy = Math.sin(yaw), rx = dx * cy + dz * sy, rz = -dx * sy + dz * cy;
  dx = rx; dz = rz;
  var hl = Math.hypot(dx, dz), len = Math.hypot(hl, dy);
  var el = clamp(Math.atan2(dy, hl) + pitch, -1.45, 1.45), nh = Math.cos(el) * len;
  if (hl > 1e-6) { dx *= nh / hl; dz *= nh / hl; }
  dy = Math.sin(el) * len;
  camera.position.set(lx + dx, ly + dy, lz + dz);
  camera.lookAt(lx, ly, lz);
  if (Math.abs(camera.fov - c[6]) > 0.01) { camera.fov = c[6]; camera.updateProjectionMatrix(); }
  renderer.render(scene, camera);
}

var last = performance.now();
function frame(now) {
  var dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!dragging && (Math.abs(yawV) > 1e-4 || Math.abs(pitchV) > 1e-4)) {      // inertia after letting go
    yaw += yawV * dt; pitch = clamp(pitch + pitchV * dt, -1.2, 1.2);
    var damp = Math.pow(0.04, dt); yawV *= damp; pitchV *= damp; dirty = true;
  }
  if (playing) {
    T += dt;
    if (T >= T_END) { T = T_END; playing = false; ended = true; }
    draw(T);
  } else if (dirty) draw(T);
  dirty = false;
  requestAnimationFrame(frame);
}
function togglePause() {
  if (ended) return;
  playing = !playing; elPaused.classList.toggle("on", !playing);
}
function restart() { T = 0; ended = false; playing = true; resetView(); elPaused.classList.remove("on"); draw(0); }
var hint = $("hint"), dragging = false, dragMoved = false, ptrs = {}, lastPinch = 0;
function hideHint() { hint.classList.remove("on"); }
function resetView() { yaw = 0; pitch = 0; zoom = 1; yawV = 0; pitchV = 0; dirty = true; }
vp.addEventListener("pointerdown", function (e) {
  if (e.target.closest(".replay")) return;
  ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
  try { vp.setPointerCapture(e.pointerId); } catch (err) {}
  var n = Object.keys(ptrs).length;
  dragging = true; if (n === 1) dragMoved = false; yawV = pitchV = 0;
  if (n === 2) { var p = Object.keys(ptrs).map(function (k) { return ptrs[k]; }); lastPinch = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }
  vp.classList.add("grab");
});
vp.addEventListener("pointermove", function (e) {
  var p = ptrs[e.pointerId]; if (!p) return;
  var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  var keys = Object.keys(ptrs);
  if (keys.length >= 2) {                                   // two fingers: pinch to zoom
    var a = ptrs[keys[0]], b = ptrs[keys[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (lastPinch > 0) zoom = clamp(zoom * lastPinch / d, 0.3, 2.4);
    lastPinch = d; dragMoved = true; dirty = true; hideHint(); return;
  }
  dragMoved = dragMoved || Math.abs(dx) + Math.abs(dy) > 2;
  var k = 0.006, dt = 1 / 60;
  yaw -= dx * k; pitch = clamp(pitch + dy * k, -1.2, 1.2);
  yawV = -dx * k / dt * 0.5; pitchV = dy * k / dt * 0.5;
  dirty = true; if (dragMoved) hideHint();
});
function endPtr(e) {
  delete ptrs[e.pointerId];
  if (!Object.keys(ptrs).length) { dragging = false; vp.classList.remove("grab"); }
  lastPinch = 0;
}
vp.addEventListener("pointerup", endPtr);
vp.addEventListener("pointercancel", endPtr);
vp.addEventListener("wheel", function (e) {
  e.preventDefault();
  zoom = clamp(zoom * Math.exp(e.deltaY * 0.0012), 0.3, 2.4); dirty = true; hideHint();
}, { passive: false });
vp.addEventListener("dblclick", function () { resetView(); });
vp.addEventListener("click", function (e) {
  if (e.target.closest(".replay")) return;
  if (dragMoved) { dragMoved = false; return; }          // it was a drag, not a click
  togglePause();
});
setTimeout(hideHint, 7000);
elReplay.addEventListener("click", restart);
document.addEventListener("keydown", function (e) { if (e.code === "Space") { e.preventDefault(); ended ? restart() : togglePause(); } });

window.__love = { seek: function (t) { playing = false; T = t; draw(t); }, count: TOTAL, langs: NL };

var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (reduce) { playing = false; T = 21.5; elPaused.classList.add("on"); }
fit();
draw(T);
requestAnimationFrame(function (n) { last = n; requestAnimationFrame(frame); });
