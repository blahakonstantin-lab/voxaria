/* VOXARIA – WebGL2-Renderer */
'use strict';
const M4 = {
  persp(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2), m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; },
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  rotY(a) { const c = Math.cos(a), s = Math.sin(a), m = M4.ident(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
  rotX(a) { const c = Math.cos(a), s = Math.sin(a), m = M4.ident(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
  rotZ(a) { const c = Math.cos(a), s = Math.sin(a), m = M4.ident(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
  ident() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  trans(x, y, z) { const m = M4.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
  scale(x, y, z) { const m = M4.ident(); m[0] = x; m[5] = y; m[10] = z; return m; },
  inv(m) {
    const o = new Float32Array(16);
    const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7], a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return o; det = 1 / det;
    o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det; o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det; o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det; o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det; o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return o;
  }
};

const GLSL_NOISE = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
vec3 stars(vec3 d, float scale, float thr){
  vec3 q = d * scale; vec3 c = floor(q); float r = hash13(c);
  if (r < thr) return vec3(0.0);
  vec3 f = fract(q) - 0.5 - (vec3(hash13(c+1.3), hash13(c+2.7), hash13(c+4.1)) - 0.5) * 0.6;
  float s = max(0.0, 1.0 - length(f) * 3.2);
  vec3 tint = mix(vec3(0.7,0.8,1.0), vec3(1.0,0.85,0.7), hash13(c+7.7));
  return tint * s * s * (1.5 + 2.0*(r-thr)/(1.0-thr));
}`;

const VS_CHUNK = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in uvec3 aD;
uniform mat4 uVP; uniform vec3 uOff; uniform vec3 uCam; uniform float uTime;
out vec3 vUV; out vec4 vL; out float vAO; out float vShade; out vec3 vRel; out vec3 vWorld; out float vDepth; flat out uint vFlags; flat out uint vN;
void main(){
  uint w0 = aD.x, w1 = aD.y, w2 = aD.z;
  vec3 p = vec3(float(w0 & 511u), float((w0 >> 9) & 511u), float((w0 >> 18) & 511u)) * 0.0625;
  uint n = (w0 >> 27) & 7u;
  vDepth = float(w0 >> 30) / 3.0;
  vec2 uv = vec2(float((w1 >> 8) & 31u), float((w1 >> 13) & 31u)) * 0.0625;
  uint fl = (w1 >> 20) & 255u;
  vec3 rel = uOff + p;
  vec3 wp = rel + uCam;
  if ((fl & 1u) != 0u) { rel.x += sin(uTime*1.6 + wp.x*0.7 + wp.y*0.5) * 0.035; rel.z += cos(uTime*1.3 + wp.z*0.7 + wp.y*0.4) * 0.035; }
  if ((fl & 2u) != 0u && uv.y < 0.5) { float s = sin(uTime*1.9 + wp.x*0.9 + wp.z*0.4); rel.x += s * 0.08; rel.z += cos(uTime*1.6 + wp.z*0.9 + wp.x*0.3) * 0.08; }
  if ((fl & 4u) != 0u && (fl & 64u) == 0u && fract(p.y) > 0.001) { rel.y += (sin(uTime*1.4 + wp.x*0.8 + wp.z*0.3) + cos(uTime*1.1 + wp.z*0.9)) * 0.03 - 0.04; }
  vRel = rel; vWorld = wp;
  gl_Position = uVP * vec4(rel, 1.0);
  vUV = vec3(uv, float(w1 & 255u));
  vL = vec4(float(w2 & 63u), float((w2 >> 6) & 63u), float((w2 >> 12) & 63u), float((w2 >> 18) & 63u)) * (1.0/60.0);
  vAO = float((w1 >> 18) & 3u) / 3.0;
  vShade = n == 2u ? 1.0 : n == 3u ? 0.55 : n < 2u ? 0.76 : n < 6u ? 0.88 : 0.9;
  vFlags = fl; vN = n;
}`;

const FS_CHUNK = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
uniform sampler2DArray uTex;
uniform float uTime, uDay, uAlphaTest, uMinLight, uFlash, uFogStart, uFogEnd, uUnder, uGamma;
uniform vec3 uSkyCol, uFogCol, uSunDir, uZenith;
in vec3 vUV; in vec4 vL; in float vAO; in float vShade; in vec3 vRel; in vec3 vWorld; in float vDepth; flat in uint vFlags; flat in uint vN;
layout(location=0) out vec4 oCol;
${GLSL_NOISE}
float bright(float l){ return l / (3.0 - 2.0 * l); }
void main(){
  vec2 uv = vUV.xy; uint fl = vFlags;
  if ((fl & 4u) != 0u) {
    if ((fl & 64u) != 0u) uv.y -= uTime * 1.8;
    else uv += vec2(sin(uTime*0.6 + vWorld.z*0.35), cos(uTime*0.5 + vWorld.x*0.35)) * 0.07 + vec2(uTime*0.03, uTime*0.017);
  }
  if ((fl & 8u) != 0u) uv += vec2(uTime*0.015, uTime*0.03) + 0.06*vec2(sin(uTime*0.45 + vWorld.z*0.3), cos(uTime*0.4 + vWorld.x*0.3));
  vec4 t = texture(uTex, vec3(uv, vUV.z));
  if (t.a < uAlphaTest) discard;
  vec3 col; float emis = 0.0;
  float sky = bright(vL.x) * uDay;
  vec3 blk = vec3(bright(vL.y), bright(vL.z), bright(vL.w)) * 1.15;
  vec3 light = max(vec3(sky) * uSkyCol, blk) + uMinLight + uFlash * vL.x;
  light = pow(light, vec3(uGamma));
  float ao = mix(0.38, 1.0, vAO);
  col = t.rgb * light * ao * vShade;
  if ((fl & 16u) != 0u) {
    // leuchtende Pixel (hell) leuchten selbst, dunkle werden normal beleuchtet
    vec3 ec = t.rgb;
    if ((fl & 8u) != 0u) ec *= 0.88 + 0.2 * sin(uTime*1.7 + vWorld.x*0.7 + vWorld.z*0.5);
    if ((fl & 128u) != 0u) ec *= 0.92 + 0.1 * sin(uTime*14.0 + vWorld.x*5.0 + vWorld.z*3.0);
    float g = smoothstep(0.6, 0.88, max(ec.r, max(ec.g, ec.b)));
    col = mix(col, ec * (0.8 + 0.2 * vShade), g);
    emis = g * (0.55 + 0.45 * smoothstep(0.75, 0.98, max(ec.r, max(ec.g, ec.b))));
  }
  float alpha = uAlphaTest < 0.01 ? t.a : 1.0;
  if ((fl & 4u) != 0u && (fl & 64u) == 0u && (vN == 2u || vN == 3u)) {
    // Wasseroberfläche: Wellen-Normale, Himmelsspiegelung, Sonnenglitzern
    vec2 q = vWorld.xz; float tt = uTime;
    vec3 n = normalize(vec3(
      sin(q.x*1.3 + tt*1.2)*0.045 + sin(q.x*0.53 - q.y*0.71 + tt*0.8)*0.06 + (vnoise(q*1.7 + tt*0.35) - 0.5)*0.16,
      1.0,
      cos(q.y*1.21 + tt*1.05)*0.045 + sin(q.y*0.61 + q.x*0.67 - tt*0.9)*0.06 + (vnoise(q*1.7 - tt*0.3 + 7.3) - 0.5)*0.16));
    vec3 V = normalize(-vRel);
    if (vN == 3u) n = -n;
    float skyVis = bright(vL.x);
    float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 4.0);
    vec3 R = reflect(-V, n);
    vec3 skyR = mix(uFogCol, uZenith, pow(clamp(R.y, 0.0, 1.0), 0.5)) * (0.35 + 0.65 * uDay);
    if (vN == 2u) {
      col *= mix(vec3(0.9, 1.25, 1.15), vec3(0.42, 0.55, 0.8), vDepth);
      col = mix(col, skyR, fres * (0.25 + 0.75 * skyVis) * 0.9);
      float spec = pow(max(dot(R, uSunDir), 0.0), 220.0) * smoothstep(-0.05, 0.12, uSunDir.y) * skyVis;
      col += vec3(1.0, 0.9, 0.72) * spec * 2.4;
      alpha = mix(mix(0.42, 0.9, vDepth), 1.0, fres) + spec;
    } else alpha = 0.7;
  }
  if ((fl & 32u) != 0u) {
    vec3 d = normalize(vRel);
    float a = uTime * 0.02; mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a)); d.xz = r * d.xz;
    vec3 neb = mix(vec3(0.05,0.02,0.15), vec3(0.35,0.1,0.5), fbm(d.xy*3.0 + d.z*2.0 + uTime*0.01));
    neb += vec3(0.0,0.25,0.4) * pow(fbm(d.zy*4.0 - uTime*0.012), 3.0) * 2.0;
    col = neb + stars(d, 60.0, 0.93) + stars(d, 140.0, 0.96) * 0.7;
    emis = 0.6;
  }
  float d = length(vRel);
  float f = smoothstep(uFogStart, uFogEnd, d);
  if (uUnder > 0.5) f = 1.0 - exp(-d * 0.09);
  col = mix(col, uFogCol, f);
  if (uAlphaTest < 0.01) alpha = mix(alpha, 1.0, f * f);
  oCol = vec4(col, uAlphaTest < 0.01 ? clamp(alpha, 0.0, 1.0) : emis * (1.0 - f));
}`;

const VS_FULL = `#version 300 es
out vec2 vNDC;
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vNDC = p * 2.0 - 1.0; gl_Position = vec4(vNDC, 0.0, 1.0); }`;

const FS_SKY = `#version 300 es
precision highp float;
uniform mat4 uInvVP; uniform vec3 uSunDir, uZenith, uHorizon, uCam; uniform float uTime, uDay, uRain, uNight, uAurora, uUnder, uClouds, uFlash;
in vec2 vNDC; layout(location=0) out vec4 o;
${GLSL_NOISE}
void main(){
  vec4 w = uInvVP * vec4(vNDC, 1.0, 1.0);
  vec3 d = normalize(w.xyz / w.w);
  float h = d.y;
  if (uUnder > 0.5) { o = vec4(mix(vec3(0.02,0.08,0.2), vec3(0.06,0.25,0.45), clamp(h*0.5+0.5,0.0,1.0)) * (0.3 + 0.7*uDay), 0.0); return; }
  vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.5));
  if (h < 0.0) col = mix(uHorizon, uHorizon * 0.6, clamp(-h * 3.0, 0.0, 1.0));
  float sd = dot(d, uSunDir);
  float sunset = clamp(1.0 - abs(uSunDir.y) * 3.2, 0.0, 1.0) * (1.0 - uRain);
  col += vec3(1.0, 0.42, 0.18) * pow(max(sd, 0.0), 5.0) * sunset * 0.7 * clamp(1.0 - h*1.5, 0.0, 1.0);
  col += vec3(1.0, 0.8, 0.55) * pow(max(sd, 0.0), 120.0) * 0.5 * (1.0 - uRain);
  float bloomA = 0.0;
  float sun = smoothstep(0.99935, 0.9997, sd) * (1.0 - uRain * 0.95);
  col = mix(col, vec3(1.6, 1.45, 1.2), sun); bloomA = max(bloomA, sun);
  // Mond
  vec3 md = -uSunDir;
  float mdot = dot(d, md);
  if (mdot > 0.9990) {
    vec3 tang = normalize(cross(md, vec3(0.0, 0.0, 1.0)));
    vec3 bit = cross(md, tang);
    vec2 mp = vec2(dot(d - md, tang), dot(d - md, bit)) * 260.0;
    float m = smoothstep(0.9990, 0.99925, mdot);
    float crat = vnoise(mp * 6.0) * 0.35 + vnoise(mp * 13.0) * 0.15;
    vec3 mc = vec3(0.92, 0.93, 1.0) * (0.85 - crat);
    col = mix(col, mc * 1.2, m * (1.0 - uRain * 0.9)); bloomA = max(bloomA, m * 0.6);
  }
  col += vec3(0.5, 0.6, 0.9) * pow(max(mdot, 0.0), 300.0) * 0.25 * uNight;
  // Sterne
  if (uNight > 0.01 && h > -0.05) {
    float a = uTime * 0.004;
    vec3 sdv = vec3(d.x, d.y * cos(a) - d.z * sin(a), d.y * sin(a) + d.z * cos(a));
    vec3 st = stars(sdv, 160.0, 0.996) + stars(sdv, 320.0, 0.9975) * 0.6;
    float tw = 0.75 + 0.25 * sin(uTime * 3.0 + hash13(floor(sdv * 160.0)) * 40.0);
    col += st * tw * uNight * clamp(h * 6.0 + 0.3, 0.0, 1.0) * (1.0 - uRain);
    // Milchstraße
    float band = exp(-pow(dot(sdv, normalize(vec3(0.3, 0.2, 1.0))) * 3.0, 2.0));
    col += vec3(0.25, 0.22, 0.4) * band * fbm(sdv.xy * 6.0 + sdv.z) * 0.6 * uNight * clamp(h * 4.0, 0.0, 1.0) * (1.0 - uRain);
    // Sternschnuppe
    float slot = floor(uTime / 7.0);
    float sr = hash12(vec2(slot, 3.1));
    if (sr > 0.55) {
      float tt = fract(uTime / 7.0) * 7.0;
      if (tt < 0.9) {
        vec3 s0 = normalize(vec3(hash12(vec2(slot,1.0))*2.0-1.0, 0.35 + hash12(vec2(slot,2.0))*0.5, hash12(vec2(slot,5.0))*2.0-1.0));
        vec3 dir = normalize(cross(s0, vec3(0.2, 1.0, 0.1)));
        vec3 head = normalize(s0 + dir * tt * 0.35);
        vec3 tail = normalize(s0 + dir * max(0.0, tt - 0.25) * 0.35);
        vec3 ab = head - tail; vec3 ad = d - tail;
        float k = clamp(dot(ad, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
        float dist = length(ad - ab * k);
        col += vec3(1.0, 0.95, 0.8) * smoothstep(0.0025, 0.0, dist) * k * uNight * (1.0 - tt / 0.9);
      }
    }
  }
  // Polarlicht
  if (uAurora > 0.01 && h > 0.02) {
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      float fi = float(i);
      float ht = 1.0 + fi * 0.045;
      vec2 p = d.xz / h * ht * 0.6 + vec2(0.0, 0.0);
      float n = vnoise(p * 0.9 + vec2(uTime * 0.025, -uTime*0.01));
      float curtain = sin(p.x * 1.1 + n * 5.0 + uTime * 0.12) * 0.5 + 0.5;
      float band = exp(-pow((curtain - 0.5) * 9.0, 2.0)) * smoothstep(0.15, 0.6, vnoise(p * 0.35 + 7.0));
      vec3 c = mix(vec3(0.1, 1.0, 0.55), vec3(0.65, 0.25, 1.0), fi / 11.0);
      acc += c * band * (1.0 - fi / 13.0) * 0.16;
    }
    col += acc * uAurora * smoothstep(0.02, 0.25, h) * (1.0 - uRain);
  }
  // Wolken
  if (h > 0.0 && uClouds > 0.0) {
    float t = (230.0 - uCam.y) / h;
    if (t > 0.0) {
      vec2 p = (uCam.xz + d.xz * t) * 0.0032 + vec2(uTime * 0.004, uTime * 0.002);
      float c = fbm(p);
      float cov = smoothstep(0.52 - uRain * 0.3, 0.78 - uRain * 0.2, c);
      float shade = fbm(p * 1.7 + 3.0);
      vec3 lit = mix(vec3(1.0), vec3(1.0, 0.7, 0.55), sunset * 0.8);
      vec3 cc = mix(lit * 0.65, lit, shade) * (0.15 + 0.85 * uDay);
      cc = mix(cc, vec3(0.45, 0.47, 0.52) * (0.2 + 0.8 * uDay), uRain * 0.8);
      float fade = smoothstep(0.0, 0.12, h) * exp(-t * 0.00025);
      col = mix(col, cc, cov * fade * uClouds);
    }
  }
  col += uFlash * vec3(0.6, 0.65, 0.8);
  o = vec4(col, bloomA);
}`;

const VS_LINE = `#version 300 es
layout(location=0) in vec3 aP;
uniform mat4 uVP; uniform vec3 uOff;
void main(){ gl_Position = uVP * vec4(aP + uOff, 1.0); }`;
const FS_LINE = `#version 300 es
precision highp float; uniform vec4 uCol; layout(location=0) out vec4 o; void main(){ o = uCol; }`;

const VS_MODEL = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUV; layout(location=3) in float aLayer; layout(location=4) in vec3 aC;
uniform mat4 uVP; uniform mat4 uM;
out vec3 vN; out vec2 vUV; out float vLayer; out vec3 vC; out vec3 vRel;
void main(){ vec4 w = uM * vec4(aP, 1.0); vRel = w.xyz; vN = mat3(uM) * aN; vUV = aUV; vLayer = aLayer; vC = aC; gl_Position = uVP * w; }`;
const FS_MODEL = `#version 300 es
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uTex; uniform vec3 uLight; uniform vec3 uFogCol; uniform float uFogStart, uFogEnd, uHurt, uEmis, uAlpha, uUnder;
in vec3 vN; in vec2 vUV; in float vLayer; in vec3 vC; in vec3 vRel;
layout(location=0) out vec4 o;
void main(){
  vec4 t = vLayer >= 0.0 ? texture(uTex, vec3(vUV, vLayer)) : vec4(1.0);
  if (t.a < 0.4) discard;
  vec3 n = normalize(vN);
  float dirl = 0.72 + 0.28 * max(dot(n, normalize(vec3(0.4, 1.0, 0.25))), 0.0) - 0.12 * max(-n.y, 0.0);
  vec3 col = t.rgb * vC;
  col = mix(col * uLight * dirl, col, uEmis);
  col = mix(col, vec3(1.0, 0.15, 0.1), uHurt * 0.55);
  float d = length(vRel);
  float f = uUnder > 0.5 ? 1.0 - exp(-d * 0.09) : smoothstep(uFogStart, uFogEnd, d);
  o = vec4(mix(col, uFogCol, f), uEmis * uAlpha);
}`;

const VS_PART = `#version 300 es
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 aP; layout(location=2) in vec4 aC; layout(location=3) in vec4 aT;
uniform mat4 uVP; uniform vec3 uRight, uUp;
out vec4 vC; out vec2 vUV; out float vLayer; out vec2 vQ; out vec3 vRel;
void main(){
  float size = aP.w;
  vec3 right = uRight, up = uUp;
  if (aT.w < -1.5) { up = vec3(0.0, 1.0, 0.0); right = normalize(vec3(uRight.x, 0.0, uRight.z)); }
  float stretch = aT.w < -1.5 ? aT.z : 1.0;
  vec3 p = aP.xyz + right * aQ.x * size + up * aQ.y * size * stretch;
  vRel = p;
  gl_Position = uVP * vec4(p, 1.0);
  vC = aC; vQ = aQ;
  vUV = aT.xy + (aQ * vec2(1.0, -1.0) + 0.5) * aT.z;
  vLayer = aT.w;
}`;
const FS_PART = `#version 300 es
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uTex; uniform vec3 uFogCol; uniform float uFogStart, uFogEnd;
in vec4 vC; in vec2 vUV; in float vLayer; in vec2 vQ; in vec3 vRel;
layout(location=0) out vec4 o;
void main(){
  vec4 c;
  if (vLayer >= 0.0) { c = texture(uTex, vec3(vUV, vLayer)); if (c.a < 0.5) discard; c.rgb *= vC.rgb; c.a = vC.a; }
  else if (vLayer > -1.5) { float r = length(vQ) * 2.0; c = vec4(vC.rgb, vC.a * smoothstep(1.0, 0.2, r)); if (c.a < 0.01) discard; }
  else { c = vC; float e = 1.0 - abs(vQ.x) * 2.0; c.a *= e; }
  float f = smoothstep(uFogStart, uFogEnd, length(vRel));
  o = vec4(mix(c.rgb, uFogCol, f), c.a);
}`;

const FS_BRIGHT = `#version 300 es
precision highp float; uniform sampler2D uSrc; uniform vec2 uTexel; in vec2 vNDC; layout(location=0) out vec4 o;
void main(){ vec2 uv = vNDC * 0.5 + 0.5; vec4 s = vec4(0.0);
  for (int y = -1; y <= 1; y += 2) for (int x = -1; x <= 1; x += 2) { vec4 c = texture(uSrc, uv + vec2(x, y) * uTexel); s += vec4(c.rgb * c.a, 1.0); }
  o = vec4(s.rgb / 4.0, 1.0); }`;
const FS_BLUR = `#version 300 es
precision highp float; uniform sampler2D uSrc; uniform vec2 uDir; in vec2 vNDC; layout(location=0) out vec4 o;
void main(){ vec2 uv = vNDC * 0.5 + 0.5; vec3 s = texture(uSrc, uv).rgb * 0.227;
  s += texture(uSrc, uv + uDir * 1.385).rgb * 0.316; s += texture(uSrc, uv - uDir * 1.385).rgb * 0.316;
  s += texture(uSrc, uv + uDir * 3.231).rgb * 0.07; s += texture(uSrc, uv - uDir * 3.231).rgb * 0.07;
  o = vec4(s, 1.0); }`;
const FS_COMP = `#version 300 es
precision highp float; uniform sampler2D uScene, uBloom; uniform float uBloomK, uUnder, uHurt, uVig, uTime, uSat, uPortal; in vec2 vNDC; layout(location=0) out vec4 o;
void main(){ vec2 uv = vNDC * 0.5 + 0.5;
  if (uUnder > 0.5) uv += vec2(sin(uv.y * 30.0 + uTime * 2.0), cos(uv.x * 25.0 + uTime * 1.7)) * 0.0025;
  vec3 c = texture(uScene, uv).rgb + texture(uBloom, uv).rgb * uBloomK;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  float v = length(vNDC * vec2(0.9, 1.0));
  c *= 1.0 - smoothstep(0.75, 1.5, v) * uVig;
  if (uUnder > 0.5) c = mix(c, c * vec3(0.4, 0.75, 1.1), 0.6);
  c = mix(c, vec3(0.9, 0.05, 0.05), uHurt * smoothstep(0.35, 1.3, v));
  c = mix(c, vec3(0.7, 0.4, 1.0), uPortal * (0.3 + 0.7 * smoothstep(0.0, 1.2, v)));
  o = vec4(c, 1.0); }`;

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 wird nicht unterstützt');
    this.gl = gl;
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.progChunk = this.prog(VS_CHUNK, FS_CHUNK);
    this.progSky = this.prog(VS_FULL, FS_SKY);
    this.progLine = this.prog(VS_LINE, FS_LINE);
    this.progModel = this.prog(VS_MODEL, FS_MODEL);
    this.progPart = this.prog(VS_PART, FS_PART);
    this.progBright = this.prog(VS_FULL, FS_BRIGHT);
    this.progBlur = this.prog(VS_FULL, FS_BLUR);
    this.progComp = this.prog(VS_FULL, FS_COMP);
    this.emptyVAO = gl.createVertexArray();
    // gemeinsamer Indexpuffer für Quads
    const MAXQ = 65536;
    const idx = new Uint32Array(MAXQ * 6);
    for (let q = 0; q < MAXQ; q++) { const v = q * 4, i = q * 6; idx[i] = v; idx[i + 1] = v + 1; idx[i + 2] = v + 2; idx[i + 3] = v; idx[i + 4] = v + 2; idx[i + 5] = v + 3; }
    this.ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    this.maxQuads = MAXQ;
    // Linien (Blockrahmen)
    this.lineVAO = gl.createVertexArray();
    gl.bindVertexArray(this.lineVAO);
    this.lineVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineVBO);
    gl.bufferData(gl.ARRAY_BUFFER, 4096 * 12, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    // Partikel
    this.partVAO = gl.createVertexArray();
    gl.bindVertexArray(this.partVAO);
    const qb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    this.partVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partVBO);
    this.partCap = 8192;
    gl.bufferData(gl.ARRAY_BUFFER, this.partCap * 48, gl.DYNAMIC_DRAW);
    for (let a = 1; a <= 3; a++) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 48, (a - 1) * 16); gl.vertexAttribDivisor(a, 1); }
    gl.bindVertexArray(null);
    this.sections = new Set();
    this.fbo = null;
    this.scale = 1;
    this.bloom = true;
    this.stats = { sections: 0, tris: 0, drawn: 0 };
  }

  prog(vs, fs) {
    const gl = this.gl;
    const mk = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s); console.error(log, src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n')); throw new Error('Shader-Fehler: ' + log); }
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link-Fehler: ' + gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }

  // Texturarray mit eigenen Mipmaps (Ausschnitt-Texturen behalten ihre Deckkraft)
  setTextures(tex) {
    const gl = this.gl;
    const N = 16, L = tex.count;
    this.texArr = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texArr);
    const levels = 5;
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, N, N, L);
    let cur = tex.layers, size = N;
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, N, N, L, gl.RGBA, gl.UNSIGNED_BYTE, cur);
    for (let lv = 1; lv < levels; lv++) {
      const ns = size >> 1;
      const next = new Uint8Array(ns * ns * 4 * L);
      for (let l = 0; l < L; l++) {
        const so = l * size * size * 4, no = l * ns * ns * 4;
        const md = tex.mode[l];
        for (let y = 0; y < ns; y++) for (let x = 0; x < ns; x++) {
          let r = 0, g = 0, b = 0, a = 0, w = 0;
          for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
            const i = so + ((y * 2 + dy) * size + x * 2 + dx) * 4;
            const aa = cur[i + 3] / 255;
            const ww = md === 0 ? 1 : aa + 0.001;
            r += cur[i] * ww; g += cur[i + 1] * ww; b += cur[i + 2] * ww; a += cur[i + 3]; w += ww;
          }
          const o = no + (y * ns + x) * 4;
          next[o] = r / w; next[o + 1] = g / w; next[o + 2] = b / w;
          a /= 4;
          next[o + 3] = md === 1 ? (a > 90 ? 255 : 0) : a;
        }
      }
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, lv, 0, 0, 0, ns, ns, L, gl.RGBA, gl.UNSIGNED_BYTE, next);
      cur = next; size = ns;
    }
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
    // keine anisotrope Filterung: sie macht Pixeltexturen auf vielen Systemen unscharf
  }

  // ---------- Chunk-Meshes ----------
  uploadSection(ch, s, solid, trans) {
    let m = ch.mesh[s];
    if (!m) m = ch.mesh[s] = { solid: null, trans: null, ch, s };
    m.solid = this._up(m.solid, solid);
    m.trans = this._up(m.trans, trans);
    if (!m.solid && !m.trans) ch.mesh[s] = null;
  }
  _up(rec, data) {
    const gl = this.gl;
    if (!data || data.length === 0) { if (rec) { gl.deleteBuffer(rec.vbo); gl.deleteVertexArray(rec.vao); } return null; }
    if (!rec) {
      rec = { vao: gl.createVertexArray(), vbo: gl.createBuffer(), n: 0 };
      gl.bindVertexArray(rec.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, rec.vbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribIPointer(0, 3, gl.UNSIGNED_INT, 12, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
      gl.bindVertexArray(null);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, rec.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const quads = Math.min(this.maxQuads, data.length / 12);
    rec.n = quads * 6;
    return rec;
  }
  freeChunk(ch) {
    for (let s = 0; s < ch.mesh.length; s++) {
      const m = ch.mesh[s];
      if (!m) continue;
      this._up(m.solid, null); this._up(m.trans, null);
      ch.mesh[s] = null;
    }
  }

  resize(w, h) {
    const gl = this.gl;
    const sw = Math.max(1, Math.round(w * this.scale)), sh = Math.max(1, Math.round(h * this.scale));
    if (this.fbo && this.fbo.w === sw && this.fbo.h === sh) return;
    const mkTex = (tw, th, filter) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, tw, th); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const mkFB = (t, depth) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); return f; };
    if (this.fbo) { const o = this.fbo; [o.ct, o.b1, o.b2].forEach(t => gl.deleteTexture(t)); [o.f, o.fb1, o.fb2].forEach(f => gl.deleteFramebuffer(f)); gl.deleteRenderbuffer(o.depth); }
    const ct = mkTex(sw, sh, gl.LINEAR);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, sw, sh);
    const f = mkFB(ct, depth);
    const bw = Math.max(1, sw >> 2), bh = Math.max(1, sh >> 2);
    const b1 = mkTex(bw, bh, gl.LINEAR), b2 = mkTex(bw, bh, gl.LINEAR);
    const fb1 = mkFB(b1), fb2 = mkFB(b2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fbo = { w: sw, h: sh, ct, depth, f, b1, b2, fb1, fb2, bw, bh };
  }

  // ---------- Szene zeichnen ----------
  render(st) {
    const gl = this.gl;
    const W = this.canvas.width, H = this.canvas.height;
    this.resize(W, H);
    const F = this.fbo;
    const cam = st.cam;
    const asp = W / H;
    const far = st.far;
    const proj = M4.persp(cam.fov * Math.PI / 180, asp, 0.05, far + 64);
    const view = M4.mul(M4.rotX(-cam.pitch), M4.rotY(-cam.yaw));
    const shake = st.shake || 0;
    const vp0 = M4.mul(proj, shake ? M4.mul(M4.rotZ(shake * (Math.random() - 0.5) * 0.05), view) : view);
    const vp = vp0;
    this.vp = vp; this.proj = proj; this.view = view;
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.f);
    gl.viewport(0, 0, F.w, F.h);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Himmel
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    const P = this.progSky; gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uInvVP, false, M4.inv(vp));
    gl.uniform3fv(P.u.uSunDir, st.sunDir); gl.uniform3fv(P.u.uZenith, st.zenith); gl.uniform3fv(P.u.uHorizon, st.horizon);
    gl.uniform3f(P.u.uCam, cam.x, cam.y, cam.z);
    gl.uniform1f(P.u.uTime, st.time); gl.uniform1f(P.u.uDay, st.day); gl.uniform1f(P.u.uRain, st.rain); gl.uniform1f(P.u.uNight, st.night);
    gl.uniform1f(P.u.uAurora, st.aurora); gl.uniform1f(P.u.uUnder, st.under ? 1 : 0); gl.uniform1f(P.u.uClouds, st.clouds ? 1 : 0); gl.uniform1f(P.u.uFlash, st.flash);
    gl.bindVertexArray(this.emptyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Chunks
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    const C = this.progChunk; gl.useProgram(C.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texArr);
    gl.uniform1i(C.u.uTex, 0);
    gl.uniformMatrix4fv(C.u.uVP, false, vp);
    gl.uniform3f(C.u.uCam, cam.x, cam.y, cam.z);
    gl.uniform1f(C.u.uTime, st.time); gl.uniform1f(C.u.uDay, st.dayLight); gl.uniform1f(C.u.uMinLight, st.minLight); gl.uniform1f(C.u.uFlash, st.flash * 0.6);
    gl.uniform1f(C.u.uGamma, st.gamma || 1);
    gl.uniform3fv(C.u.uSkyCol, st.skyLightCol); gl.uniform3fv(C.u.uFogCol, st.fogCol); gl.uniform3fv(C.u.uSunDir, st.sunDir);
    gl.uniform3fv(C.u.uZenith, st.zenith);
    gl.uniform1f(C.u.uFogStart, st.fogStart); gl.uniform1f(C.u.uFogEnd, st.fogEnd); gl.uniform1f(C.u.uUnder, st.under ? 1 : 0);
    const planes = this.frustum(vp);
    const vis = [];
    const ccx = cam.x, ccy = cam.y, ccz = cam.z;
    const maxD2 = (far + 24) * (far + 24);
    let tris = 0;
    for (const ch of st.world.chunks.values()) {
      if (ch.state < 3) continue;
      const ox = ch.cx * 16 - ccx, oz = ch.cz * 16 - ccz;
      const dx = ox + 8, dz = oz + 8;
      if (dx * dx + dz * dz > maxD2) continue;
      for (let s = 0; s < ch.mesh.length; s++) {
        const m = ch.mesh[s];
        if (!m) continue;
        const oy = s * 16 - ccy;
        if (!this.boxVisible(planes, ox, oy, oz)) continue;
        const dy = oy + 8;
        m.d = dx * dx + dy * dy + dz * dz; m.ox = ox; m.oy = oy; m.oz = oz;
        vis.push(m);
      }
    }
    vis.sort((a, b) => a.d - b.d);
    gl.uniform1f(C.u.uAlphaTest, 0.5);
    for (const m of vis) {
      if (!m.solid) continue;
      gl.uniform3f(C.u.uOff, m.ox, m.oy, m.oz);
      gl.bindVertexArray(m.solid.vao);
      gl.drawElements(gl.TRIANGLES, m.solid.n, gl.UNSIGNED_INT, 0);
      tris += m.solid.n / 3;
    }
    this.stats.drawn = vis.length;

    // Modelle (Kreaturen, Items, Hand ...)
    if (st.drawModels) st.drawModels(this, vp);

    // durchscheinend (hinten nach vorne)
    gl.useProgram(C.p);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.uniform1f(C.u.uAlphaTest, 0.0);
    for (let i = vis.length - 1; i >= 0; i--) {
      const m = vis[i];
      if (!m.trans) continue;
      gl.uniform3f(C.u.uOff, m.ox, m.oy, m.oz);
      gl.bindVertexArray(m.trans.vao);
      gl.drawElements(gl.TRIANGLES, m.trans.n, gl.UNSIGNED_INT, 0);
      tris += m.trans.n / 3;
    }
    gl.enable(gl.CULL_FACE);
    this.stats.tris = tris;

    // Partikel
    if (st.particles && st.particles.count) this.drawParticles(st, vp);
    // Linien (Blockrahmen, Seil)
    if (st.lines && st.lines.length) this.drawLines(st.lines, vp, cam);
    // Hand / gehaltenes Item (eigene Tiefe)
    if (st.drawHand) { gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); st.drawHand(this); }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);

    // Nachbearbeitung
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.emptyVAO);
    if (this.bloom) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, F.fb1); gl.viewport(0, 0, F.bw, F.bh);
      gl.useProgram(this.progBright.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, F.ct);
      gl.uniform1i(this.progBright.u.uSrc, 0); gl.uniform2f(this.progBright.u.uTexel, 1 / F.w, 1 / F.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const B = this.progBlur; gl.useProgram(B.p); gl.uniform1i(B.u.uSrc, 0);
      for (let k = 0; k < 2; k++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, F.fb2); gl.bindTexture(gl.TEXTURE_2D, F.b1); gl.uniform2f(B.u.uDir, (1 + k) / F.bw, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, F.fb1); gl.bindTexture(gl.TEXTURE_2D, F.b2); gl.uniform2f(B.u.uDir, 0, (1 + k) / F.bh); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    const Q = this.progComp; gl.useProgram(Q.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, F.ct); gl.uniform1i(Q.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, F.b1); gl.uniform1i(Q.u.uBloom, 1);
    gl.uniform1f(Q.u.uBloomK, this.bloom ? 1.15 : 0); gl.uniform1f(Q.u.uUnder, st.under ? 1 : 0); gl.uniform1f(Q.u.uHurt, st.hurt || 0);
    gl.uniform1f(Q.u.uVig, 0.55); gl.uniform1f(Q.u.uTime, st.time); gl.uniform1f(Q.u.uSat, st.sat || 1.08); gl.uniform1f(Q.u.uPortal, st.portal || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }

  frustum(m) {
    const p = [];
    const row = i => [m[i], m[4 + i], m[8 + i], m[12 + i]];
    const r0 = row(0), r1 = row(1), r2 = row(2), r3 = row(3);
    const add = (a, b, s) => p.push([a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2], a[3] + s * b[3]]);
    add(r3, r0, 1); add(r3, r0, -1); add(r3, r1, 1); add(r3, r1, -1); add(r3, r2, 1); add(r3, r2, -1);
    return p;
  }
  boxVisible(planes, x, y, z) {
    for (let i = 0; i < 6; i++) {
      const p = planes[i];
      const px = p[0] > 0 ? x + 16 : x, py = p[1] > 0 ? y + 16 : y, pz = p[2] > 0 ? z + 16 : z;
      if (p[0] * px + p[1] * py + p[2] * pz + p[3] < 0) return false;
    }
    return true;
  }

  drawLines(lines, vp, cam) {
    const gl = this.gl;
    const L = this.progLine;
    gl.useProgram(L.p);
    gl.uniformMatrix4fv(L.u.uVP, false, vp);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.bindVertexArray(this.lineVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineVBO);
    for (const ln of lines) {
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, ln.data);
      gl.uniform3f(L.u.uOff, ln.x - cam.x, ln.y - cam.y, ln.z - cam.z);
      gl.uniform4fv(L.u.uCol, ln.col);
      gl.drawArrays(gl.LINES, 0, ln.data.length / 3);
    }
  }

  drawParticles(st, vp) {
    const gl = this.gl, P = this.progPart, ps = st.particles;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP, false, vp);
    const v = this.view;
    gl.uniform3f(P.u.uRight, v[0], v[4], v[8]);
    gl.uniform3f(P.u.uUp, v[1], v[5], v[9]);
    gl.uniform3fv(P.u.uFogCol, st.fogCol); gl.uniform1f(P.u.uFogStart, st.fogStart); gl.uniform1f(P.u.uFogEnd, st.fogEnd);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texArr); gl.uniform1i(P.u.uTex, 0);
    gl.bindVertexArray(this.partVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partVBO);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    // erst normale, dann additive
    for (const pass of [0, 1]) {
      const n = pass ? ps.countAdd : ps.countNorm;
      if (!n) continue;
      const data = pass ? ps.dataAdd : ps.dataNorm;
      const cnt = Math.min(n, this.partCap);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, cnt * 12);
      if (pass) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE);
      else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, cnt);
    }
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
  }

  // ---------- Modelle ----------
  makeModel(verts) { // verts: Float32Array mit je 12 Werten
    const gl = this.gl;
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const st = 48;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, st, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, st, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, st, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, st, 32);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 3, gl.FLOAT, false, st, 36);
    gl.bindVertexArray(null);
    return { vao, vbo, n: verts.length / 12 };
  }
  beginModels(vp, st) {
    const gl = this.gl, P = this.progModel;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP, false, vp);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texArr); gl.uniform1i(P.u.uTex, 0);
    gl.uniform3fv(P.u.uFogCol, st.fogCol); gl.uniform1f(P.u.uFogStart, st.fogStart); gl.uniform1f(P.u.uFogEnd, st.fogEnd);
    gl.uniform1f(P.u.uUnder, st.under ? 1 : 0); gl.uniform1f(P.u.uAlpha, 1);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    return P;
  }
  drawModel(model, mat, light, hurt, emis) {
    const gl = this.gl, P = this.progModel;
    gl.uniformMatrix4fv(P.u.uM, false, mat);
    gl.uniform3fv(P.u.uLight, light);
    gl.uniform1f(P.u.uHurt, hurt || 0);
    gl.uniform1f(P.u.uEmis, emis || 0);
    gl.bindVertexArray(model.vao);
    gl.drawArrays(gl.TRIANGLES, 0, model.n);
  }
}
