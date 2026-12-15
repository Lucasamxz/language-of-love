/* wordShaders.js
   GLSL for the word quads. The vertex shader computes the petal / stem / leaf surface
   (petalPos, stemPos, leafPos), the bloom (uOpen), the fly-in (uQ) and the glitch (uGlitch). */
export const VERT = `
attribute vec4 aInfo; attribute vec4 aSurf; attribute vec4 aRect; attribute vec3 aColor; attribute float aAspect;
uniform float uOpen, uQ, uGlitch, uTime;
varying vec2 vL; varying vec4 vRect; varying vec3 vColor; varying vec3 vN; varying vec3 vP;
const float PI = 3.14159265;
float hash(float n){ return fract(sin(n * 127.1) * 43758.5453); }
vec3 stemC(float sd){ return vec3(0.12 * sin(0.9 * sd), -sd, 0.08 * sin(0.7 * sd)); }
vec3 petalPos(float ang, float t, float u, float v){
  float L = mix(0.5, 1.3, pow(t, 0.85)); float W = L * 0.66;
  float oe = clamp(uOpen * (0.32 + 0.68 * t) + 0.12 * uOpen, 0.0, 1.0);
  float phi0 = mix(mix(0.05, 0.42, t), mix(0.12, 1.00, t), oe);
  float c = mix(mix(-0.25, -1.25, t), mix(0.15, 0.60, t), oe);
  if (abs(c) < 0.05) c = 0.05;
  float phi = phi0 + c * u;
  float r0 = mix(0.07 + 0.20 * t, 0.05 + 0.10 * t, oe);
  float r = r0 + L / c * (cos(phi0) - cos(phi));
  float y = L / c * (sin(phi) - sin(phi0));
  float hw = W * sqrt(max(sin(PI * pow(u, 1.5)), 0.0));
  float x = v * hw;
  y += 0.22 * hw * v * v * (0.2 + u);
  r += 0.05 * t - 0.05 * hw * v * v;
  float rr = max(r, 0.02);
  float a = ang + x / (0.35 + rr * 1.2);
  return vec3(cos(a) * rr, y, sin(a) * rr);
}
vec3 stemPos(float s, float th){
  float sd = s * 3.4;
  float rad = 0.06 + 0.075 * exp(-sd * 9.0) + 0.012 * s;
  return stemC(sd) + vec3(cos(th), 0.0, sin(th)) * rad;
}
vec3 leafPos(float a, float t, float u, float v){
  float Ll = mix(0.95, 0.65, t); float Wl = 0.28 * Ll;
  float sd = 0.9 + t * 1.5; vec3 c = stemC(sd);
  vec3 dir = vec3(cos(a), 0.0, sin(a)); vec3 side = vec3(-sin(a), 0.0, cos(a));
  float hw = Wl * pow(max(sin(PI * pow(u, 0.8)), 0.0), 0.9);
  float o = u * Ll;
  vec3 p = c + dir * (o + 0.05) + vec3(0.0, Ll * (0.45 * u - 0.5 * u * u), 0.0) + side * v * hw;
  p.y += 0.25 * hw * v * v; p += dir * (-0.2 * hw * v * v);
  return p;
}
vec3 surf(float kind, float a, float t, float u, float v){
  if (kind < 0.5) return petalPos(a, t, u, v);
  if (kind < 1.5) return stemPos(u, v);
  return leafPos(a, t, u, v);
}
void main(){
  float kind = aInfo.x, ang = aInfo.y, t = aInfo.z, rank = aInfo.w;
  float u = aSurf.x, v = aSurf.y, h = aSurf.z, seed = aSurf.w;
  float du = 0.01, dv = 0.02;
  if (kind > 0.5 && kind < 1.5) { du = 0.003; dv = 0.12; }
  vec3 p = surf(kind, ang, t, u, v);
  vec3 pu = surf(kind, ang, t, u + du, v) - p;
  vec3 pv = surf(kind, ang, t, u, v + dv) - p;
  vec3 tdir, bdir;
  if (kind > 0.5 && kind < 1.5) { tdir = pu / max(length(pu), 1e-6); bdir = pv - tdir * dot(pv, tdir); bdir /= max(length(bdir), 1e-6); }
  else { tdir = pv / max(length(pv), 1e-6); bdir = pu - tdir * dot(pu, tdir); bdir /= max(length(bdir), 1e-6); }
  vec3 n = cross(tdir, bdir);
  float pr = clamp((uQ - rank) / 0.05, 0.0, 1.0);
  float e = 1.0 - pow(1.0 - pr, 3.0);
  vec3 sc = p + (vec3(hash(seed * 13.0), hash(seed * 7.0), hash(seed * 5.0)) - 0.5) * vec3(6.0, 2.2, 6.0);
  vec3 pos = mix(sc, p, e);
  float s = h * smoothstep(0.0, 0.25, pr);
  float g = uGlitch;
  float row = floor(pos.y * 55.0 + floor(uTime * 9.0) * 3.0);
  pos.x += (hash(row) - 0.5) * 0.55 * g;
  float stretch = 1.0 + g * hash(row + 3.0) * 9.0;
  vec2 l = position.xy;
  vec3 world = pos + n * (hash(seed) - 0.5) * 0.004 + tdir * l.x * aAspect * s * stretch + bdir * l.y * s;
  vL = l + 0.5; vRect = aRect; vColor = aColor; vN = n; vP = world;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

export const FRAG = `
precision highp float;
uniform sampler2D uAtlas;
varying vec2 vL; varying vec4 vRect; varying vec3 vColor; varying vec3 vN; varying vec3 vP;
void main(){
  vec2 l = vL; if (!gl_FrontFacing) l.x = 1.0 - l.x;
  float a = texture2D(uAtlas, vRect.xy + l * vRect.zw).a;
  a = clamp(a * 1.9, 0.0, 1.0);
  if (a < 0.22) discard;
  vec3 V = normalize(cameraPosition - vP);
  float f = abs(dot(normalize(vN), V));
  vec3 col = vColor * (0.46 + 0.74 * f) + vColor * pow(1.0 - f, 3.0) * 0.45;
  gl_FragColor = vec4(col, a);
}
`;
