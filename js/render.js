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
#ifdef FX
uniform float uExposure;
vec3 acesS(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
vec3 invAcesS(vec3 y){ y = clamp(y, 0.0, 0.985); vec3 A = y * 2.43 - 2.51, B = y * 0.59 - 0.03, C = y * 0.14; return (-B - sqrt(max(B * B - 4.0 * A * C, 0.0))) / (2.0 * A); }
#endif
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
#ifdef FX
  vec3 lin = invAcesS(pow(clamp(col, 0.0, 1.0), vec3(2.2)));
  lin += vec3(1.0, 0.9, 0.75) * sun * 9.0;
  col = pow(acesS(lin * uExposure), vec3(0.4545));
#endif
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
precision highp float; uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uThr; in vec2 vNDC; layout(location=0) out vec4 o;
void main(){ vec2 uv = vNDC * 0.5 + 0.5; vec4 s = vec4(0.0);
  for (int y = -1; y <= 1; y += 2) for (int x = -1; x <= 1; x += 2) { vec4 c = texture(uSrc, uv + vec2(x, y) * uTexel); float m = max(c.a, smoothstep(uThr, uThr + 0.08, min(c.r, max(c.g, c.b))) * 0.45); s += vec4(c.rgb * m, 1.0); }
  o = vec4(s.rgb / 4.0, 1.0); }`;
const FS_BLUR = `#version 300 es
precision highp float; uniform sampler2D uSrc; uniform vec2 uDir; in vec2 vNDC; layout(location=0) out vec4 o;
void main(){ vec2 uv = vNDC * 0.5 + 0.5; vec3 s = texture(uSrc, uv).rgb * 0.227;
  s += texture(uSrc, uv + uDir * 1.385).rgb * 0.316; s += texture(uSrc, uv - uDir * 1.385).rgb * 0.316;
  s += texture(uSrc, uv + uDir * 3.231).rgb * 0.07; s += texture(uSrc, uv - uDir * 3.231).rgb * 0.07;
  o = vec4(s, 1.0); }`;
const FS_COMP = `#version 300 es
precision highp float; uniform sampler2D uScene, uBloom, uGod; uniform float uBloomK, uUnder, uHurt, uVig, uTime, uSat, uPortal, uGodK, uNight, uFX; uniform vec3 uGodCol; in vec2 vNDC; layout(location=0) out vec4 o;
void main(){ vec2 uv = vNDC * 0.5 + 0.5;
  if (uUnder > 0.5) uv += vec2(sin(uv.y * 30.0 + uTime * 2.0), cos(uv.x * 25.0 + uTime * 1.7)) * 0.0025;
  vec3 c = texture(uScene, uv).rgb + texture(uBloom, uv).rgb * uBloomK;
  if (uGodK > 0.0) c += uGodCol * texture(uGod, uv).r * uGodK;
  if (uFX > 0.5) {
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float k = uNight * (1.0 - smoothstep(0.03, 0.4, lum)) * 0.6;
    c = mix(c, vec3(lum) * vec3(0.76, 0.92, 1.3), k);
  }
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  float v = length(vNDC * vec2(0.9, 1.0));
  c *= 1.0 - smoothstep(0.75, 1.5, v) * uVig;
  if (uUnder > 0.5) c = mix(c, c * vec3(0.4, 0.75, 1.1), 0.6);
  c = mix(c, vec3(0.9, 0.05, 0.05), uHurt * smoothstep(0.35, 1.3, v));
  c = mix(c, vec3(0.7, 0.4, 1.0), uPortal * (0.3 + 0.7 * smoothstep(0.0, 1.2, v)));
  o = vec4(c, 1.0); }`;

// =====================================================================
// Shader-Paket („Shader an“): Sonnenschatten, lineares Licht + ACES,
// Relief, Nässe, Kaustik, Wasser mit Brechung/Spiegelung, Lichtstrahlen
// =====================================================================
const FX_V = `
const vec3 FNRM[7] = vec3[7](vec3(1.0,0.0,0.0), vec3(-1.0,0.0,0.0), vec3(0.0,1.0,0.0), vec3(0.0,-1.0,0.0), vec3(0.0,0.0,1.0), vec3(0.0,0.0,-1.0), vec3(0.0,1.0,0.0));
float cloudShadow(vec3 wp){
  if (uClouds < 0.5 || uLightDir.y < 0.03) return 1.0;
  float t = (230.0 - wp.y) / uLightDir.y;
  if (t < 0.0) return 1.0;
  vec2 q = (wp.xz + uLightDir.xz * t) * 0.0032 + vec2(uTime * 0.004, uTime * 0.002);
  float cov = smoothstep(0.52 - uRain * 0.3, 0.78 - uRain * 0.2, fbm(q));
  return 1.0 - cov * 0.72;
}`;
const FX_F = `
uniform float uExposure, uFogStart, uFogEnd, uUnder, uFogDen, uMist, uShOn, uShTexel, uSkyK, uSkyExp;
uniform vec3 uZenL, uHorL, uSunDir, uGlowL, uWaterFog, uLightDir, uLightCol, uAmbCol, uBlockCol, uZenD, uHorD, uGlowD;
uniform highp sampler2DShadow uShadow;
const vec3 FNRM[7] = vec3[7](vec3(1.0,0.0,0.0), vec3(-1.0,0.0,0.0), vec3(0.0,1.0,0.0), vec3(0.0,-1.0,0.0), vec3(0.0,0.0,1.0), vec3(0.0,0.0,-1.0), vec3(0.0,1.0,0.0));
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
vec3 tonemap(vec3 c){ return pow(aces(max(c, 0.0) * uExposure), vec3(0.4545)); }
vec3 invAces(vec3 y){ y = clamp(y, 0.0, 0.985); vec3 A = y * 2.43 - 2.51, B = y * 0.59 - 0.03, C = y * 0.14; return (-B - sqrt(max(B * B - 4.0 * A * C, 0.0))) / (2.0 * A); }
vec3 toLin(vec3 disp){ return invAces(pow(clamp(disp, 0.0, 1.0), vec3(2.2))) / uExposure; }
float bright(float l){ return l / (3.0 - 2.0 * l); }
// Dunst wird im Anzeigeraum gemischt – genau wie der Himmel dahinter
vec3 hazeDisp(vec3 d){
  float h = d.y;
  vec3 c = mix(uHorD, uZenD, pow(clamp(h, 0.0, 1.0), 0.5));
  if (h < 0.0) c = mix(uHorD, uHorD * 0.6, clamp(-h * 3.0, 0.0, 1.0));
  float sd = max(dot(d, uSunDir), 0.0);
  c += uGlowD * pow(sd, 5.0) * clamp(1.0 - h * 1.5, 0.0, 1.0);
  if (abs(uSkyExp - 1.0) < 0.01) return c;
  return pow(aces(invAces(pow(clamp(c, 0.0, 1.0), vec3(2.2))) * uSkyExp), vec3(0.4545));
}
vec3 skyCol(vec3 d){
  float h = d.y;
  vec3 c = mix(uHorL, uZenL, pow(clamp(h, 0.0, 1.0), 0.5));
  if (h < 0.0) c = mix(uHorL, uHorL * 0.6, clamp(-h * 3.0, 0.0, 1.0));
  float sd = max(dot(d, uSunDir), 0.0);
  return (c + uGlowL * pow(sd, 5.0) * clamp(1.0 - h * 1.5, 0.0, 1.0)) * uSkyK;
}
float fogAmt(float d, float y){
  if (uUnder > 0.5) return 1.0 - exp(-d * 0.06);
  float den = uFogDen * (1.0 + uMist * 7.0 * exp(-max(y - 60.0, 0.0) * 0.09));
  return max(1.0 - exp(-d * den), smoothstep(uFogStart, uFogEnd, d));
}
// lineare Farbe → Anzeige, inkl. Dunst/Unterwasser-Nebel
vec3 finish(vec3 col, vec3 rel, float d, float fa){
  if (uUnder > 0.5) { col *= exp(-d * vec3(0.16, 0.05, 0.035)); return tonemap(mix(col, uWaterFog, fa)); }
  return mix(tonemap(col), hazeDisp(rel / max(d, 1e-4)), fa);
}
const vec2 PD[8] = vec2[8](vec2(-0.613, 0.617), vec2(0.170, -0.040), vec2(-0.299, -0.792), vec2(0.645, 0.493), vec2(-0.651, -0.072), vec2(0.421, -0.746), vec2(-0.075, 0.982), vec2(0.950, -0.159));
// < 0: ausserhalb der Schattenkarte
float shadowAt(vec4 sp){
  vec3 p = sp.xyz * 0.5 + 0.5;
  float e = max(abs(p.x - 0.5), abs(p.y - 0.5)) * 2.0;
  if (e > 1.0 || p.z > 1.0 || p.z < 0.0) return -1.0;
  float z = p.z - 0.00025;
  float s = 0.0;
#if QUAL >= 2
  for (int i = 0; i < 8; i++) s += texture(uShadow, vec3(p.xy + PD[i] * uShTexel * 1.5, z));
  s *= 0.125;
#elif QUAL == 1
  for (int i = 0; i < 4; i++) s += texture(uShadow, vec3(p.xy + PD[i] * uShTexel * 1.2, z));
  s *= 0.25;
#else
  s = texture(uShadow, vec3(p.xy, z));
#endif
  return s;
}
float sunVis(vec4 sp, float skyL){
  float fb = smoothstep(0.86, 1.0, skyL);
  if (uShOn < 0.5) return fb;
  float s = shadowAt(sp);
  if (s < 0.0) return fb;
  vec3 p = sp.xyz * 0.5 + 0.5;
  float e = max(abs(p.x - 0.5), abs(p.y - 0.5)) * 2.0;
  return mix(s, fb, smoothstep(0.82, 1.0, e));
}`;

const VS_CHUNK_FX = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in uvec3 aD;
uniform mat4 uVP, uLightVP; uniform vec3 uOff, uCam, uLightDir; uniform float uTime, uRain, uClouds;
out vec3 vUV; out vec4 vL; out float vAO; out vec3 vRel; out vec3 vWorld; out float vDepth; flat out uint vFlags; flat out uint vN; flat out uint vExtra; out vec4 vSh; out float vCloud;
${GLSL_NOISE}
${FX_V}
void main(){
  uint w0 = aD.x, w1 = aD.y, w2 = aD.z;
  vec3 p = vec3(float(w0 & 511u), float((w0 >> 9) & 511u), float((w0 >> 18) & 511u)) * 0.0625;
  uint n = (w0 >> 27) & 7u;
  vExtra = w0 >> 30;
  vDepth = float(vExtra) / 3.0;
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
  vFlags = fl; vN = n;
  vec3 N = FNRM[n];
  vec3 o = n == 6u ? uLightDir * 0.35 : N * 0.06 + uLightDir * 0.02;
  vSh = uLightVP * vec4(rel + o, 1.0);
  vCloud = cloudShadow(wp);
}`;

const FS_CHUNK_FX = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2D;
uniform sampler2DArray uTex; uniform sampler2D uMat;
uniform float uTime, uAlphaTest, uMinLight, uFlash, uWet, uRain, uNight;
#ifdef TRANS
uniform sampler2D uSceneCol, uSceneDep; uniform vec2 uScreen, uNF; uniform mat4 uVP;
#endif
in vec3 vUV; in vec4 vL; in float vAO; in vec3 vRel; in vec3 vWorld; in float vDepth; flat in uint vFlags; flat in uint vN; flat in uint vExtra; in vec4 vSh; in float vCloud;
layout(location=0) out vec4 oCol;
${GLSL_NOISE}
${FX_F}
#if QUAL >= 1
const vec3 FRT[6] = vec3[6](vec3(0.0,0.0,-1.0), vec3(0.0,0.0,1.0), vec3(1.0,0.0,0.0), vec3(1.0,0.0,0.0), vec3(1.0,0.0,0.0), vec3(-1.0,0.0,0.0));
const vec3 FUP[6] = vec3[6](vec3(0.0,1.0,0.0), vec3(0.0,1.0,0.0), vec3(0.0,0.0,-1.0), vec3(0.0,0.0,1.0), vec3(0.0,1.0,0.0), vec3(0.0,1.0,0.0));
float lumT(ivec3 c){ return dot(texelFetch(uTex, c, 0).rgb, vec3(0.3, 0.55, 0.15)); }
vec3 bumpN(vec3 N, uint n, vec2 uv, int l, float k){
  ivec2 tc = ivec2(floor(fract(uv) * 16.0)) & 15;
  float h0 = lumT(ivec3(tc, l));
  float hx = lumT(ivec3((tc + ivec2(1, 0)) & 15, l));
  float hy = lumT(ivec3((tc + ivec2(0, 1)) & 15, l));
  vec2 g = clamp(vec2(h0 - hx, h0 - hy) * k * 2.6, -0.75, 0.75);
  return normalize(N + FRT[n] * g.x - FUP[n] * g.y);
}
#endif
float caustic(vec2 w, float t){
  vec2 p = mod(w * 0.16, 1.0) * 6.2832 - 250.0;
  vec2 i = p; float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}
vec3 waveN(vec2 q, float tt, float k){
  float rx = (vnoise(q * 4.3 + tt * 2.1) - 0.5) * 0.3 * uRain, rz = (vnoise(q * 4.3 - tt * 1.9 + 3.1) - 0.5) * 0.3 * uRain;
  return normalize(vec3(
    (sin(q.x*1.3 + tt*1.2)*0.045 + sin(q.x*0.53 - q.y*0.71 + tt*0.8)*0.06 + (vnoise(q*1.7 + tt*0.35) - 0.5)*0.16 + (vnoise(q*5.1 + tt*0.9) - 0.5)*0.07) * k + rx,
    1.0,
    (cos(q.y*1.21 + tt*1.05)*0.045 + sin(q.y*0.61 + q.x*0.67 - tt*0.9)*0.06 + (vnoise(q*1.7 - tt*0.3 + 7.3) - 0.5)*0.16 + (vnoise(q*5.3 - tt*0.8 + 1.7) - 0.5)*0.07) * k + rz));
}
#ifdef TRANS
#if QUAL >= 1
float linD(float z){ float n = uNF.x, f = uNF.y; return 2.0 * n * f / (f + n - (z * 2.0 - 1.0) * (f - n)); }
#endif
#if QUAL >= 2
vec4 ssr(vec3 P0, vec3 R){
  float t = 0.35, prev = 0.0, hit = -1.0; vec2 uv = vec2(0.0);
  for (int i = 0; i < 30; i++) {
    vec4 c = uVP * vec4(P0 + R * t, 1.0);
    if (c.w <= 0.05) break;
    uv = c.xy / c.w * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
    float zs = linD(texture(uSceneDep, uv).r);
    if (c.w > zs + 0.03 && c.w - zs < max(1.2, t * 0.3)) { hit = t; break; }
    prev = t; t = t * 1.16 + 0.2;
  }
  if (hit < 0.0) return vec4(0.0);
  float a = prev, b = hit;
  for (int i = 0; i < 5; i++) {
    float m = (a + b) * 0.5; vec4 c = uVP * vec4(P0 + R * m, 1.0);
    uv = c.xy / c.w * 0.5 + 0.5;
    if (c.w > linD(texture(uSceneDep, uv).r)) b = m; else a = m;
  }
  vec2 e = smoothstep(0.0, 0.1, uv) * smoothstep(0.0, 0.1, 1.0 - uv);
  return vec4(texture(uSceneCol, uv).rgb, e.x * e.y * (1.0 - smoothstep(35.0, 70.0, b)));
}
#endif
#endif
void main(){
  vec2 uv = vUV.xy; uint fl = vFlags;
  bool water = (fl & 4u) != 0u, lava = (fl & 8u) != 0u;
  if (water) {
    if ((fl & 64u) != 0u) uv.y -= uTime * 1.8;
    else uv += vec2(sin(uTime*0.6 + vWorld.z*0.35), cos(uTime*0.5 + vWorld.x*0.35)) * 0.07 + vec2(uTime*0.03, uTime*0.017);
  }
  if (lava) uv += vec2(uTime*0.015, uTime*0.03) + 0.06*vec2(sin(uTime*0.45 + vWorld.z*0.3), cos(uTime*0.4 + vWorld.x*0.3));
  vec4 t = texture(uTex, vec3(uv, vUV.z));
  if (t.a < uAlphaTest) discard;
  int layer = int(vUV.z + 0.5);
  vec4 mat = texelFetch(uMat, ivec2(layer, 0), 0);
  float d = length(vRel);
  vec3 V = -vRel / max(d, 1e-4);
  vec3 N = FNRM[vN];
  bool plant = vN == 6u;
  vec3 Nb = N;
#if QUAL >= 1
  if (!plant && mat.r > 0.0 && d < 40.0 && !water && !lava) Nb = bumpN(N, vN, uv, layer, mat.r * (1.0 - smoothstep(16.0, 40.0, d)));
#endif
  vec3 alb = pow(t.rgb, vec3(2.2));
  float skyL = vL.x, skyA = skyL * skyL * (3.0 - 2.0 * skyL);
  // Nässe bei Regen
  float wet = uWet * smoothstep(0.8, 0.95, skyL) * mat.a;
  float puddle = 0.0;
  if (wet > 0.0 && N.y > 0.5) puddle = smoothstep(0.5, 0.68, vnoise(vWorld.xz * 0.27) * 0.7 + vnoise(vWorld.xz * 1.3) * 0.3) * wet;
  alb *= 1.0 - wet * 0.42;
  vec3 L = uLightDir;
  float ndl = plant ? 0.55 + 0.45 * max(L.y, 0.0) : dot(Nb, L);
  if ((fl & 1u) != 0u) ndl = ndl * 0.6 + 0.4;
  float sh = 0.0;
  if (ndl > 0.0 && dot(uLightCol, vec3(1.0)) > 0.001) sh = sunVis(vSh, skyL);
  vec3 direct = uLightCol * max(ndl, 0.0) * sh * vCloud;
  float hemi = plant ? 0.85 : (N.y < -0.5 ? 0.35 : 0.62 + 0.38 * N.y);
  float ao = mix(0.3, 1.0, vAO);
  vec3 amb = uAmbCol * skyA * hemi;
  vec3 blk = vec3(bright(vL.y), bright(vL.z), bright(vL.w)) * uBlockCol;
  vec3 col = alb * ((amb + blk + uMinLight) * ao + direct * mix(0.55, 1.0, vAO) + uFlash * skyL);
  if ((fl & 3u) != 0u) col += alb * uLightCol * pow(max(dot(-V, L), 0.0), 4.0) * sh * vCloud * 0.7;
  float specK = mat.g + puddle * 0.9 + wet * 0.15;
  if (specK > 0.0 && ndl > 0.0) {
    vec3 Ns = normalize(mix(Nb, N, puddle));
    vec3 H = normalize(L + V);
    float gloss = mix(20.0, 320.0, max(mat.g * 0.6, puddle));
    float fr = 0.04 + 0.96 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
    col += uLightCol * pow(max(dot(Ns, H), 0.0), gloss) * specK * fr * sh * vCloud * (gloss + 8.0) * 0.04;
  }
  if (puddle > 0.0) { vec3 R = reflect(-V, N); float fr = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0); col = mix(col, skyCol(R) * (0.2 + 0.8 * skyA), fr * puddle * 0.9); }
  if (vExtra == 1u && !water && N.y > -0.5) col += alb * uLightCol * caustic(vWorld.xz + vWorld.y * 0.4, uTime * 0.55 + 23.0) * 0.55 * max(sh, 0.25) * vCloud;
  float emis = 0.0;
  if ((fl & 16u) != 0u) {
    vec3 ec = t.rgb;
    if (lava) ec *= 0.88 + 0.2 * sin(uTime*1.7 + vWorld.x*0.7 + vWorld.z*0.5);
    if ((fl & 128u) != 0u) ec *= 0.92 + 0.1 * sin(uTime*14.0 + vWorld.x*5.0 + vWorld.z*3.0);
    float mx = max(ec.r, max(ec.g, ec.b));
    float g = smoothstep(0.6, 0.88, mx);
    col = mix(col, pow(ec, vec3(2.2)) * 3.2, g);
    emis = g * (0.55 + 0.45 * smoothstep(0.75, 0.98, mx));
  }
  if ((fl & 32u) != 0u) {
    vec3 dd = -V;
    float a = uTime * 0.02; mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a)); dd.xz = r * dd.xz;
    vec3 neb = mix(vec3(0.05,0.02,0.15), vec3(0.35,0.1,0.5), fbm(dd.xy*3.0 + dd.z*2.0 + uTime*0.01));
    neb += vec3(0.0,0.25,0.4) * pow(fbm(dd.zy*4.0 - uTime*0.012), 3.0) * 2.0;
    col = pow(clamp(neb + stars(dd, 60.0, 0.93) + stars(dd, 140.0, 0.96) * 0.7, 0.0, 1.0), vec3(2.2)) * 1.6;
    emis = 0.6;
  }
  float alpha = uAlphaTest < 0.01 ? t.a : 1.0;
#ifdef TRANS
  if (water && (fl & 64u) == 0u && (vN == 2u || vN == 3u)) {
    float k = 1.0 - smoothstep(20.0, 90.0, d) * 0.75;
    vec3 n = waveN(vWorld.xz, uTime, k);
    if (vN == 3u) n = -n;
    vec3 R = reflect(-V, n);
    float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 5.0);
    float shW = sunVis(vSh, skyL) * vCloud;
#if QUAL >= 1
    vec2 suv = gl_FragCoord.xy / uScreen;
    float zw = linD(gl_FragCoord.z);
    vec2 ruv = suv + n.xz * 0.045 / (1.0 + d * 0.04);
    float zs = linD(texture(uSceneDep, ruv).r);
    if (zs < zw) { ruv = suv; zs = linD(texture(uSceneDep, suv).r); }
    vec3 behind = toLin(texture(uSceneCol, ruv).rgb);
    if (vN == 2u) {
      float thick = max(zs - zw, 0.0) * d / max(zw, 0.05);
      vec3 Tr = exp(-thick * vec3(0.55, 0.19, 0.13));
      vec3 scat = uWaterFog * (0.35 + 0.65 * skyA) * 1.3 + uLightCol * vec3(0.004, 0.012, 0.016) * shW;
      vec3 wc = behind * Tr + scat * (1.0 - exp(-thick * 0.22));
      vec3 refl = skyCol(vec3(R.x, abs(R.y), R.z)) * (0.25 + 0.75 * skyA);
#if QUAL >= 2
      vec4 ss = ssr(vRel, R);
      if (ss.a > 0.0) refl = mix(refl, toLin(ss.rgb), ss.a);
#endif
      col = mix(wc, refl, fres);
      float foam = (1.0 - smoothstep(0.0, 0.3, thick)) * smoothstep(0.35, 0.75, vnoise(vWorld.xz * 2.7 + uTime * 0.4));
      col = mix(col, (amb + uLightCol * 0.5 * shW + blk) * 0.75, foam * 0.6);
    } else {
      float win = smoothstep(0.55, 0.75, dot(V, n));
      col = mix(uWaterFog * 1.2, behind, win);
    }
#else
    vec3 base = alb * (amb + blk + uMinLight + uLightCol * 0.25 * shW) * mix(vec3(0.9, 1.25, 1.15), vec3(0.42, 0.55, 0.8), vDepth);
    vec3 refl = skyCol(vec3(R.x, abs(R.y), R.z)) * (0.25 + 0.75 * skyA);
    col = vN == 2u ? mix(base, refl, fres) : base;
    alpha = vN == 2u ? mix(mix(0.5, 0.92, vDepth), 1.0, fres) : 0.75;
#endif
    vec3 H = normalize(L + V);
    if (vN == 2u) col += uLightCol * pow(max(dot(n, H), 0.0), 700.0) * 40.0 * shW;
#if QUAL >= 1
    alpha = 1.0;
#endif
    emis = 0.0;
  }
#endif
  float fa = fogAmt(d, vWorld.y);
  vec3 outc = finish(col, vRel, d, fa);
  if (uAlphaTest < 0.01) alpha = mix(alpha, 1.0, fa * fa);
  oCol = vec4(outc, uAlphaTest < 0.01 ? clamp(alpha, 0.0, 1.0) : emis * (1.0 - fa));
}`;

// Schattenkarte: Chunks + Modelle (nur Tiefe)
const VS_SH_CHUNK = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in uvec3 aD;
uniform mat4 uLightVP; uniform vec3 uOff, uCam; uniform float uTime;
out vec3 vUV; flat out uint vCut;
void main(){
  uint w0 = aD.x, w1 = aD.y;
  vec3 p = vec3(float(w0 & 511u), float((w0 >> 9) & 511u), float((w0 >> 18) & 511u)) * 0.0625;
  vec2 uv = vec2(float((w1 >> 8) & 31u), float((w1 >> 13) & 31u)) * 0.0625;
  uint fl = (w1 >> 20) & 255u;
  vec3 rel = uOff + p, wp = rel + uCam;
  if ((fl & 1u) != 0u) { rel.x += sin(uTime*1.6 + wp.x*0.7 + wp.y*0.5) * 0.035; rel.z += cos(uTime*1.3 + wp.z*0.7 + wp.y*0.4) * 0.035; }
  if ((fl & 2u) != 0u && uv.y < 0.5) { float s = sin(uTime*1.9 + wp.x*0.9 + wp.z*0.4); rel.x += s * 0.08; rel.z += cos(uTime*1.6 + wp.z*0.9 + wp.x*0.3) * 0.08; }
  gl_Position = uLightVP * vec4(rel, 1.0);
  vUV = vec3(uv, float(w1 & 255u));
  vCut = fl & 3u;
}`;
const FS_SH_CHUNK = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
uniform sampler2DArray uTex;
in vec3 vUV; flat in uint vCut;
void main(){ if (vCut != 0u && texture(uTex, vUV).a < 0.5) discard; }`;
const VS_SH_MODEL = `#version 300 es
layout(location=0) in vec3 aP; layout(location=2) in vec2 aUV; layout(location=3) in float aLayer;
uniform mat4 uLightVP; uniform mat4 uM;
out vec2 vUV; out float vLayer;
void main(){ vUV = aUV; vLayer = aLayer; gl_Position = uLightVP * (uM * vec4(aP, 1.0)); }`;
const FS_SH_MODEL = `#version 300 es
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uTex; in vec2 vUV; in float vLayer;
void main(){ if (vLayer >= 0.0 && texture(uTex, vec3(vUV, vLayer)).a < 0.4) discard; }`;

// Modelle (Kreaturen, Gegenstände, Hand) mit Sonnenlicht und Schatten
const VS_MODEL_FX = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUV; layout(location=3) in float aLayer; layout(location=4) in vec3 aC;
uniform mat4 uVP, uM, uLightVP; uniform vec3 uCam, uLightDir; uniform float uTime, uRain, uClouds, uIsHand;
out vec3 vN; out vec2 vUV; out float vLayer; out vec3 vC; out vec3 vRel; out vec4 vSh; out float vCloud;
${GLSL_NOISE}
${FX_V}
void main(){
  vec4 w = uM * vec4(aP, 1.0); vRel = w.xyz; vN = mat3(uM) * aN; vUV = aUV; vLayer = aLayer; vC = aC;
  gl_Position = uVP * w;
  vec3 nn = normalize(vN);
  vSh = uLightVP * vec4(w.xyz + nn * 0.05 + uLightDir * 0.05, 1.0);
  vCloud = cloudShadow(uIsHand > 0.5 ? uCam : w.xyz + uCam);
}`;
const FS_MODEL_FX = `#version 300 es
precision highp float; precision highp sampler2DArray; precision highp sampler2D;
uniform sampler2DArray uTex; uniform vec4 uLight4; uniform vec3 uLightDirM, uUpM, uCam; uniform float uHurt, uEmis, uAlpha, uMinLight, uIsHand, uHandVis;
in vec3 vN; in vec2 vUV; in float vLayer; in vec3 vC; in vec3 vRel; in vec4 vSh; in float vCloud;
layout(location=0) out vec4 o;
${FX_F}
void main(){
  vec4 t = vLayer >= 0.0 ? texture(uTex, vec3(vUV, vLayer)) : vec4(1.0);
  if (t.a < 0.4) discard;
  vec3 alb = pow(t.rgb * vC, vec3(2.2));
  vec3 n = normalize(vN);
  float ndl = dot(n, uLightDirM);
  float sh = 0.0;
  if (ndl > 0.0) sh = uIsHand > 0.5 ? uHandVis : sunVis(vSh, uLight4.x);
  float sa = uLight4.x * uLight4.x * (3.0 - 2.0 * uLight4.x);
  vec3 col = alb * (uLightCol * max(ndl, 0.0) * sh * vCloud + uAmbCol * sa * (0.7 + 0.3 * dot(n, uUpM))
    + uBlockCol * vec3(bright(uLight4.y), bright(uLight4.z), bright(uLight4.w)) + uMinLight + 0.015);
  col = mix(col, alb * 2.6, uEmis);
  col = mix(col, vec3(0.9, 0.08, 0.05), uHurt * 0.5);
  float d = length(vRel);
  vec3 oc = uIsHand > 0.5 ? tonemap(col) : finish(col, vRel, d, fogAmt(d, vRel.y + uCam.y));
  o = vec4(oc, uEmis * uAlpha);
}`;

// Lichtstrahlen (Bildschirmraum, 1/4 Auflösung)
const FS_GOD = `#version 300 es
precision highp float; precision highp sampler2D; uniform sampler2D uCol, uDep; uniform vec2 uSun; in vec2 vNDC; layout(location=0) out vec4 o;
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  vec2 uv = vNDC * 0.5 + 0.5;
  vec2 dl = (uSun - uv) / 40.0;
  vec2 p = uv + dl * h12(gl_FragCoord.xy);
  float acc = 0.0, w = 1.0, ws = 0.0;
  for (int i = 0; i < 40; i++) {
    vec2 q = clamp(p, 0.0, 1.0);
    float m = step(0.99999, texture(uDep, q).r);
    vec3 c = texture(uCol, q).rgb;
    acc += m * smoothstep(0.45, 1.0, max(c.r, max(c.g, c.b))) * w; ws += w; w *= 0.965;
    p += dl;
  }
  float g = acc / ws * exp(-length((uSun - uv) * vec2(1.6, 1.0)) * 1.7);
  o = vec4(g, g, g, 1.0);
}`;

// Materialtabelle je Texturschicht: R = Relief, G = Glanz, A = Nässe-Aufnahme
function buildMaterialTable(names) {
  const t = new Uint8Array(256 * 4);
  names.forEach((nm, i) => {
    let bump = 0, spec = 0.04, por = 0.75;
    const has = re => re.test(nm);
    if (has(/stone|cobble|brick|bedrock|basalt|sandstone|obsidian|chiseled|portal|skystone|_ore|gravel|clay|magma|furnace/)) { bump = 0.95; spec = 0.08; por = 0.6; }
    if (has(/dirt|grass_side|^sand$|snow_side|moss|hay|wool|ash|pumpkin|cactus|mushroom_stem|bomb|trampoline|boost/)) { bump = 0.6; spec = 0.03; por = 0.9; }
    if (has(/grass_top|petal_grass_top|^snow$/)) { bump = 0.45; spec = 0.03; por = 0.85; }
    if (has(/planks|_log|bookshelf|workbench|chest/)) { bump = 0.7; spec = 0.06; por = 0.7; }
    if (has(/_ore/)) spec = 0.3;
    if (has(/ice/)) { bump = 0.25; spec = 0.75; por = 0; }
    if (has(/iron_block|gold_block|azure_block/)) { bump = 0.4; spec = 0.9; por = 0; }
    if (has(/crystal|cluster/)) { bump = 0.3; spec = 0.7; por = 0; }
    if (has(/obsidian/)) spec = 0.55;
    if (has(/color_/)) { bump = 0.2; spec = 0.12; por = 0.5; }
    if (has(/leaves|glass|water|lava|torch|flower|tall_grass|fern|dead_bush|glowcap|glow_shroom|crack|rope|neon|lamp|galaxy|cloud/)) { bump = 0; }
    if (has(/leaves|flower|tall_grass|fern|dead_bush/)) { spec = 0.05; por = 0.3; }
    if (has(/glass/)) { spec = 0.9; por = 0; }
    if (has(/neon|lamp|cloud|galaxy/)) { spec = 0.1; por = 0; }
    t[i * 4] = Math.round(bump * 255); t[i * 4 + 1] = Math.round(spec * 255); t[i * 4 + 2] = 0; t[i * 4 + 3] = Math.round(por * 255);
  });
  return t;
}
// Anzeige-Farbe → lineares Licht (Umkehr von ACES + Gamma)
function invTone(c) {
  return c.map(v => {
    const y = Math.min(0.985, Math.max(0, Math.pow(Math.max(0, Math.min(1, v)), 2.2)));
    const A = y * 2.43 - 2.51, B = y * 0.59 - 0.03, C = y * 0.14;
    return (-B - Math.sqrt(Math.max(B * B - 4 * A * C, 0))) / (2 * A);
  });
}
const FX_QUALITY = [
  { name: 'Niedrig', size: 1024, R: 48 },
  { name: 'Mittel', size: 2048, R: 72 },
  { name: 'Hoch', size: 2048, R: 96 },
];

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 wird nicht unterstützt');
    this.gl = gl;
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
    // schwarze 1×1-Textur für leere Eingänge
    this.black = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.black);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    this.fbo = null;
    this.scale = 1;
    this.bloom = true;
    this.fx = null; this.fxCache = {};
    this.modelPass = 'main';
    this.stats = { sections: 0, tris: 0, drawn: 0, shadow: 0 };
  }

  prog(vs, fs, defs) {
    const gl = this.gl;
    if (defs && defs.length) {
      const hdr = '#version 300 es\n' + defs.map(d => '#define ' + d).join('\n') + '\n';
      vs = vs.replace('#version 300 es\n', hdr); fs = fs.replace('#version 300 es\n', hdr);
    }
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
    const u = {}, samp = new Set();
    const SAMPLERS = [gl.SAMPLER_2D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_3D, gl.SAMPLER_CUBE];
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i), k = info.name.replace(/\[0\]$/, ''); u[k] = gl.getUniformLocation(p, info.name); if (SAMPLERS.includes(info.type)) samp.add(k); }
    // feste Textureinheiten (verschiedene Sampler-Typen nie auf derselben Einheit)
    gl.useProgram(p);
    const units = { uTex: 0, uSrc: 0, uScene: 0, uMat: 1, uBloom: 1, uShadow: 2, uGod: 2, uSceneCol: 3, uCol: 3, uSceneDep: 4, uDep: 4 };
    for (const k in units) if (u[k] && samp.has(k)) gl.uniform1i(u[k], units[k]);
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
    // Materialtabelle für das Shader-Paket
    this.matTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.matTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildMaterialTable(S.TEXNAMES));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  // ---------- Shader-Paket an/aus ----------
  setFX(on, q) {
    q = Math.max(0, Math.min(2, q | 0));
    if (!on) { this.fx = null; return true; }
    if (this.fx && this.fx.q === q) return true;
    try {
      let P = this.fxCache[q];
      if (!P) {
        const D = ['FX 1', 'QUAL ' + q];
        P = {
          chunk: this.prog(VS_CHUNK_FX, FS_CHUNK_FX, D),
          trans: this.prog(VS_CHUNK_FX, FS_CHUNK_FX, D.concat(['TRANS 1'])),
          model: this.prog(VS_MODEL_FX, FS_MODEL_FX, D),
          sky: this.prog(VS_FULL, FS_SKY, D),
          shChunk: this.prog(VS_SH_CHUNK, FS_SH_CHUNK),
          shModel: this.prog(VS_SH_MODEL, FS_SH_MODEL),
          god: q >= 1 ? this.prog(VS_FULL, FS_GOD) : null,
        };
        this.fxCache[q] = P;
      }
      const Q = FX_QUALITY[q];
      const gl = this.gl;
      if (!this.shadowMap || this.shadowMap.size !== Q.size) {
        if (this.shadowMap) { gl.deleteTexture(this.shadowMap.tex); gl.deleteFramebuffer(this.shadowMap.f); }
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, Q.size, Q.size);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
        const f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
        gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
        const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (!ok) throw new Error('Schattenkarte nicht möglich');
        this.shadowMap = { size: Q.size, tex: t, f };
      }
      this.fx = { q, P, Q, lastL: null };
      if (this.fbo) this.fbo.w = -1; // Puffer neu anlegen (Kopien für Wasser/Lichtstrahlen)
      return true;
    } catch (e) {
      console.error(e);
      this.fx = null;
      return false;
    }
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
    const wantCopy = !!(this.fx && this.fx.q >= 1);
    if (this.fbo && this.fbo.w === sw && this.fbo.h === sh && !!this.fbo.copy === wantCopy) return;
    const mkTex = (tw, th, filter) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, tw, th); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const mkFB = (t, depth) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (depth) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); return f; };
    if (this.fbo) {
      const o = this.fbo;
      [o.ct, o.b1, o.b2, o.g1].forEach(t => t && gl.deleteTexture(t)); [o.f, o.fb1, o.fb2, o.fg1].forEach(f => f && gl.deleteFramebuffer(f)); gl.deleteRenderbuffer(o.depth);
      if (o.copy) { gl.deleteTexture(o.copy.ct); gl.deleteTexture(o.copy.dt); gl.deleteFramebuffer(o.copy.f); }
    }
    const ct = mkTex(sw, sh, gl.LINEAR);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, sw, sh);
    const f = mkFB(ct, depth);
    const bw = Math.max(1, sw >> 2), bh = Math.max(1, sh >> 2);
    const b1 = mkTex(bw, bh, gl.LINEAR), b2 = mkTex(bw, bh, gl.LINEAR);
    const fb1 = mkFB(b1), fb2 = mkFB(b2);
    let copy = null, g1 = null, fg1 = null;
    if (wantCopy) {
      // Kopie von Farbe + Tiefe vor dem Wasser (Brechung, Spiegelung, Lichtstrahlen)
      const cct = mkTex(sw, sh, gl.LINEAR);
      const dt = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, dt);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, sw, sh);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const cf = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, cf);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cct, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dt, 0);
      copy = { ct: cct, dt, f: cf };
      g1 = mkTex(bw, bh, gl.LINEAR); fg1 = mkFB(g1);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fbo = { w: sw, h: sh, ct, depth, f, b1, b2, fb1, fb2, bw, bh, copy, g1, fg1 };
  }

  // Licht-Umgebung für das Shader-Paket (aus den Himmelswerten abgeleitet)
  fxEnv(st) {
    const sd = st.sunDir, rain = st.rain || 0;
    const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    const mix = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k);
    let L, col;
    if (sd[1] >= -0.02) {
      L = sd;
      const k = sm(-0.02, 0.1, sd[1]), warm = 1 - sm(0.03, 0.42, sd[1]);
      col = [1.0, 0.96 - 0.42 * warm, 0.9 - 0.66 * warm].map(v => v * 1.75 * k);
    } else {
      L = [-sd[0], -sd[1], -sd[2]];
      const k = sm(-0.02, 0.1, -sd[1]);
      col = [0.55, 0.66, 1.0].map(v => v * 0.3 * k);
    }
    col = col.map(v => v * (1 - rain * 0.82));
    // Lichtrichtung nur in kleinen Schritten nachführen (kein Flimmern)
    const fx = this.fx;
    if (!fx.lastL || fx.lastL[0] * L[0] + fx.lastL[1] * L[1] + fx.lastL[2] * L[2] < 0.999996 || Math.sign(fx.lastL[1]) !== Math.sign(L[1])) fx.lastL = L.slice();
    L = fx.lastL;
    const day = st.day, night = st.night, sunset = Math.max(0, 1 - Math.abs(sd[1]) * 3.2) * (1 - rain);
    let amb = mix([0.018, 0.026, 0.06], [0.36, 0.39, 0.45], day);
    amb = mix(amb, [0.34, 0.25, 0.3], sunset * 0.55);
    amb = mix(amb, [0.24, 0.255, 0.28].map(v => v * (0.25 + 0.75 * day)), rain * 0.85);
    const zen = invTone(st.zenith), hor = invTone(st.fogCol);
    const glow = [0.75, 0.24, 0.07].map(v => v * sunset * 0.6);
    const glowD = [1.0, 0.42, 0.18].map(v => v * sunset * 0.7);
    const under = st.under;
    const waterFog = invTone((under ? st.fogCol : [0.05 * (0.3 + day), 0.2 * (0.3 + day), 0.35 * (0.3 + day)]).map(v => v * 1.25));
    const exposure = st.exposure || 1;
    const skyExp = 1 + Math.max(0, exposure - 0.62) * 0.35;
    return {
      L, col, amb, zen, hor, glow, glowD, waterFog,
      blk: [1.3, 1.22, 1.08],
      exposure, skyExp, skyK: skyExp / exposure,
      fogDen: 0.0016 + rain * 0.006 + (st.mist || 0) * 0.004,
      mist: st.mist || 0,
      wet: st.wet || 0,
      night,
    };
  }
  // orthografische Lichtmatrix um die Kamera, an Texel gerastert
  lightMatrix(E, cam) {
    const Q = this.fx.Q, R = Q.R, D = 200;
    const f = [-E.L[0], -E.L[1], -E.L[2]];
    const up0 = Math.abs(f[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0];
    let r = [f[1] * up0[2] - f[2] * up0[1], f[2] * up0[0] - f[0] * up0[2], f[0] * up0[1] - f[1] * up0[0]];
    const rl = Math.hypot(r[0], r[1], r[2]); r = r.map(v => v / rl);
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const texel = 2 * R / Q.size;
    const cr = cam.x * r[0] + cam.y * r[1] + cam.z * r[2], cu = cam.x * u[0] + cam.y * u[1] + cam.z * u[2];
    const ex = cr - Math.round(cr / texel) * texel, ey = cu - Math.round(cu / texel) * texel;
    const m = new Float32Array([r[0] / R, u[0] / R, f[0] / D, 0, r[1] / R, u[1] / R, f[1] / D, 0, r[2] / R, u[2] / R, f[2] / D, 0, ex / R, ey / R, 0, 1]);
    return { m, r, u, f, R, D, ex, ey, texel };
  }
  fxUniforms(P, E, st) {
    const gl = this.gl, u = P.u;
    gl.uniform3fv(u.uLightDir, E.L); gl.uniform3fv(u.uLightCol, E.col); gl.uniform3fv(u.uAmbCol, E.amb); gl.uniform3fv(u.uBlockCol, E.blk);
    gl.uniform3fv(u.uZenL, E.zen); gl.uniform3fv(u.uHorL, E.hor); gl.uniform3fv(u.uGlowL, E.glow); gl.uniform3fv(u.uWaterFog, E.waterFog);
    gl.uniform3fv(u.uSunDir, st.sunDir);
    gl.uniform3fv(u.uZenD, st.zenith); gl.uniform3fv(u.uHorD, st.fogCol); gl.uniform3fv(u.uGlowD, E.glowD);
    gl.uniform1f(u.uExposure, E.exposure); gl.uniform1f(u.uSkyK, E.skyK); gl.uniform1f(u.uSkyExp, E.skyExp); gl.uniform1f(u.uFogDen, E.fogDen); gl.uniform1f(u.uMist, E.mist);
    gl.uniform1f(u.uFogStart, st.fogStart); gl.uniform1f(u.uFogEnd, st.fogEnd); gl.uniform1f(u.uUnder, st.under ? 1 : 0);
    gl.uniform1f(u.uShOn, this.lvp ? 1 : 0); gl.uniform1f(u.uShTexel, 1 / this.fx.Q.size);
    gl.uniformMatrix4fv(u.uLightVP, false, this.lvp ? this.lvp.m : M4.ident());
    gl.uniform1f(u.uTime, st.time); gl.uniform1f(u.uRain, st.rain || 0); gl.uniform1f(u.uClouds, st.clouds ? 1 : 0);
    gl.uniform3f(u.uCam, st.cam.x, st.cam.y, st.cam.z);
    gl.uniform1f(u.uMinLight, st.minLight * 0.5);
    gl.uniform1f(u.uWet, E.wet); gl.uniform1f(u.uNight, E.night);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.shadowMap.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.matTex);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texArr);
  }

  // ---------- Schattenkarte ----------
  shadowPass(st, E) {
    const gl = this.gl, fx = this.fx, SM = this.shadowMap, lv = this.lvp;
    gl.bindFramebuffer(gl.FRAMEBUFFER, SM.f);
    gl.viewport(0, 0, SM.size, SM.size);
    gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3.0);
    const P = fx.P.shChunk; gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uLightVP, false, lv.m);
    gl.uniform3f(P.u.uCam, st.cam.x, st.cam.y, st.cam.z); gl.uniform1f(P.u.uTime, st.time);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texArr);
    const { r, u, f, R, D, ex, ey } = lv;
    const cam = st.cam, mr = 1 + 14 / R, md = 1 + 14 / D;
    let n = 0;
    for (const ch of st.world.chunks.values()) {
      if (ch.state < 3) continue;
      const ox = ch.cx * 16 - cam.x, oz = ch.cz * 16 - cam.z;
      const cxr = (ox + 8) * r[0] + (oz + 8) * r[2], cxu = (ox + 8) * u[0] + (oz + 8) * u[2], cxf = (ox + 8) * f[0] + (oz + 8) * f[2];
      for (let s = 0; s < ch.mesh.length; s++) {
        const m = ch.mesh[s];
        if (!m || !m.solid) continue;
        const cy = s * 16 + 8 - cam.y;
        const lx = (cxr + cy * r[1] + ex) / R, ly = (cxu + cy * u[1] + ey) / R, lz = (cxf + cy * f[1]) / D;
        if (lx < -mr || lx > mr || ly < -mr || ly > mr || lz < -md || lz > md) continue;
        gl.uniform3f(P.u.uOff, ox, s * 16 - cam.y, oz);
        gl.bindVertexArray(m.solid.vao);
        gl.drawElements(gl.TRIANGLES, m.solid.n, gl.UNSIGNED_INT, 0);
        n++;
      }
    }
    this.stats.shadow = n;
    if (st.drawModels) { this.modelPass = 'shadow'; st.drawModels(this, lv.m); this.modelPass = 'main'; }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.cullFace(gl.BACK);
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
    const near = 0.05, farP = far + 64;
    const proj = M4.persp(cam.fov * Math.PI / 180, asp, near, farP);
    const view = M4.mul(M4.rotX(-cam.pitch), M4.rotY(-cam.yaw));
    const shake = st.shake || 0;
    const vp = M4.mul(proj, shake ? M4.mul(M4.rotZ(shake * (Math.random() - 0.5) * 0.05), view) : view);
    this.vp = vp; this.proj = proj; this.view = view; this.cur = st;
    const fx = this.fx;
    let E = null;
    this.lvp = null;
    if (fx) {
      E = this.fxEnv(st);
      this.E = E;
      if (E.col[0] + E.col[1] + E.col[2] > 0.003) { this.lvp = this.lightMatrix(E, cam); this.shadowPass(st, E); }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.f);
    gl.viewport(0, 0, F.w, F.h);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Himmel
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    const P = fx ? fx.P.sky : this.progSky; gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uInvVP, false, M4.inv(vp));
    gl.uniform3fv(P.u.uSunDir, st.sunDir); gl.uniform3fv(P.u.uZenith, st.zenith); gl.uniform3fv(P.u.uHorizon, st.horizon);
    gl.uniform3f(P.u.uCam, cam.x, cam.y, cam.z);
    gl.uniform1f(P.u.uTime, st.time); gl.uniform1f(P.u.uDay, st.day); gl.uniform1f(P.u.uRain, st.rain); gl.uniform1f(P.u.uNight, st.night);
    gl.uniform1f(P.u.uAurora, st.aurora); gl.uniform1f(P.u.uUnder, st.under ? 1 : 0); gl.uniform1f(P.u.uClouds, st.clouds ? 1 : 0); gl.uniform1f(P.u.uFlash, st.flash);
    if (fx) gl.uniform1f(P.u.uExposure, E.skyExp);
    gl.bindVertexArray(this.emptyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Chunks
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    const C = fx ? fx.P.chunk : this.progChunk;
    const setChunkUniforms = C => {
      gl.useProgram(C.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texArr);
      gl.uniformMatrix4fv(C.u.uVP, false, vp);
      gl.uniform3f(C.u.uCam, cam.x, cam.y, cam.z);
      gl.uniform1f(C.u.uTime, st.time); gl.uniform1f(C.u.uDay, st.dayLight); gl.uniform1f(C.u.uMinLight, st.minLight); gl.uniform1f(C.u.uFlash, st.flash * 0.6);
      gl.uniform1f(C.u.uGamma, st.gamma || 1);
      gl.uniform3fv(C.u.uSkyCol, st.skyLightCol); gl.uniform3fv(C.u.uFogCol, st.fogCol); gl.uniform3fv(C.u.uSunDir, st.sunDir);
      gl.uniform3fv(C.u.uZenith, st.zenith);
      gl.uniform1f(C.u.uFogStart, st.fogStart); gl.uniform1f(C.u.uFogEnd, st.fogEnd); gl.uniform1f(C.u.uUnder, st.under ? 1 : 0);
      if (fx) this.fxUniforms(C, E, st);
    };
    setChunkUniforms(C);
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

    // Kopie für Brechung/Spiegelung/Lichtstrahlen
    const copy = fx && F.copy ? F.copy : null;
    if (copy) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.f);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copy.f);
      gl.blitFramebuffer(0, 0, F.w, F.h, 0, 0, F.w, F.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, F.f);
    }

    // durchscheinend (hinten nach vorne)
    const T = fx ? fx.P.trans : C;
    if (fx) {
      setChunkUniforms(T);
      if (copy) {
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, copy.ct);
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, copy.dt);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform2f(T.u.uScreen, F.w, F.h); gl.uniform2f(T.u.uNF, near, farP);
      }
    } else gl.useProgram(C.p);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.uniform1f(T.u.uAlphaTest, 0.0);
    for (let i = vis.length - 1; i >= 0; i--) {
      const m = vis[i];
      if (!m.trans) continue;
      gl.uniform3f(T.u.uOff, m.ox, m.oy, m.oz);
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
      gl.uniform2f(this.progBright.u.uTexel, 1 / F.w, 1 / F.h);
      gl.uniform1f(this.progBright.u.uThr, fx ? 0.9 : 5);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const B = this.progBlur; gl.useProgram(B.p);
      for (let k = 0; k < 2; k++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, F.fb2); gl.bindTexture(gl.TEXTURE_2D, F.b1); gl.uniform2f(B.u.uDir, (1 + k) / F.bw, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, F.fb1); gl.bindTexture(gl.TEXTURE_2D, F.b2); gl.uniform2f(B.u.uDir, 0, (1 + k) / F.bh); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    // Lichtstrahlen
    let godK = 0, godCol = [1, 0.9, 0.7];
    if (copy && fx.P.god && !st.under) {
      const sd = st.sunDir, isSun = sd[1] > -0.02;
      const ld = isSun ? sd : [-sd[0], -sd[1], -sd[2]];
      const c = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) c[i] = vp[i] * ld[0] + vp[4 + i] * ld[1] + vp[8 + i] * ld[2];
      if (c[3] > 0.01 && ld[1] > -0.05) {
        const sx = c[0] / c[3] * 0.5 + 0.5, sy = c[1] / c[3] * 0.5 + 0.5;
        const edge = Math.max(Math.abs(sx - 0.5), Math.abs(sy - 0.5));
        const fade = Math.max(0, Math.min(1, (1.3 - edge) / 0.5));
        const low = 1 - Math.min(1, Math.max(0, ld[1] / 0.7));
        godK = fade * (isSun ? 0.55 + 0.45 * low : 0.18) * (1 - (st.rain || 0)) * Math.min(1, (E.col[0] + E.col[1]) * 2);
        if (!isSun) godCol = [0.6, 0.7, 1.0];
        else godCol = [1.0, 0.86 - 0.2 * low, 0.66 - 0.3 * low];
        if (godK > 0.01) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, F.fg1); gl.viewport(0, 0, F.bw, F.bh);
          const G = fx.P.god; gl.useProgram(G.p);
          gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, copy.ct);
          gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, copy.dt);
          gl.uniform2f(G.u.uSun, sx, sy);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        } else godK = 0;
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    const Q = this.progComp; gl.useProgram(Q.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, F.ct);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, F.b1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, godK > 0 ? F.g1 : this.black);
    gl.uniform1f(Q.u.uBloomK, this.bloom ? (fx ? 0.9 : 1.15) : 0); gl.uniform1f(Q.u.uUnder, st.under ? 1 : 0); gl.uniform1f(Q.u.uHurt, st.hurt || 0);
    gl.uniform1f(Q.u.uVig, fx ? 0.45 : 0.55); gl.uniform1f(Q.u.uTime, st.time); gl.uniform1f(Q.u.uSat, (st.sat || 1.08) * (fx ? 1.04 : 1)); gl.uniform1f(Q.u.uPortal, st.portal || 0);
    gl.uniform1f(Q.u.uGodK, godK * 0.55); gl.uniform3fv(Q.u.uGodCol, godCol); gl.uniform1f(Q.u.uNight, st.night || 0); gl.uniform1f(Q.u.uFX, fx ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    this.cur = null;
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
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texArr);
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
  // hand = true: Modelle in Kamerakoordinaten (Hand / gehaltener Gegenstand)
  beginModels(vp, st, hand) {
    const gl = this.gl;
    if (hand === undefined) hand = vp === this.proj;
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    if (this.modelPass === 'shadow') {
      const P = this.fx.P.shModel;
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u.uLightVP, false, vp);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texArr);
      this.curModel = P; this.curShadow = true;
      return P;
    }
    this.curShadow = false;
    const fx = this.fx, cur = this.cur;
    if (fx && cur && this.E) {
      const P = fx.P.model;
      gl.useProgram(P.p);
      this.fxUniforms(P, this.E, cur);
      gl.uniformMatrix4fv(P.u.uVP, false, vp);
      gl.uniform1f(P.u.uIsHand, hand ? 1 : 0);
      gl.uniform1f(P.u.uHandVis, cur.handVis === undefined ? 1 : cur.handVis);
      gl.uniform1f(P.u.uAlpha, 1);
      const L = this.E.L, v = this.view;
      if (hand) {
        // Licht- und Oben-Richtung in Kamerakoordinaten
        gl.uniform3f(P.u.uLightDirM, v[0] * L[0] + v[4] * L[1] + v[8] * L[2], v[1] * L[0] + v[5] * L[1] + v[9] * L[2], v[2] * L[0] + v[6] * L[1] + v[10] * L[2]);
        gl.uniform3f(P.u.uUpM, v[4], v[5], v[6]);
      } else { gl.uniform3fv(P.u.uLightDirM, L); gl.uniform3f(P.u.uUpM, 0, 1, 0); }
      this.curModel = P;
      return P;
    }
    const P = this.progModel;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP, false, vp);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.texArr);
    gl.uniform3fv(P.u.uFogCol, st.fogCol); gl.uniform1f(P.u.uFogStart, st.fogStart); gl.uniform1f(P.u.uFogEnd, st.fogEnd);
    gl.uniform1f(P.u.uUnder, st.under ? 1 : 0); gl.uniform1f(P.u.uAlpha, 1);
    this.curModel = P;
    return P;
  }
  // light: [r, g, b] (klassisch) oder [r, g, b, Himmel, R, G, B] (Rohwerte 0..1 fürs Shader-Paket)
  drawModel(model, mat, light, hurt, emis) {
    const gl = this.gl, P = this.curModel || this.progModel;
    gl.uniformMatrix4fv(P.u.uM, false, mat);
    if (!this.curShadow) {
      if (P.u.uLight4) {
        if (light.length >= 7) gl.uniform4f(P.u.uLight4, light[3], light[4], light[5], light[6]);
        else gl.uniform4f(P.u.uLight4, Math.min(1, light[0]), 0, 0, 0);
      } else gl.uniform3f(P.u.uLight, light[0], light[1], light[2]);
      gl.uniform1f(P.u.uHurt, hurt || 0);
      gl.uniform1f(P.u.uEmis, emis || 0);
    }
    gl.bindVertexArray(model.vao);
    gl.drawArrays(gl.TRIANGLES, 0, model.n);
  }
}
