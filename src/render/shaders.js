// Shared GLSL. Everything lit goes through lightSurf(): GGX sun, panorama reflections, a top-down lamp map, soft shadows,
// plus per-material behaviour (cloth sheen, hair bands, skin and leaf translucency).
export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow; precision highp sampler2DArray;
uniform vec3 uSunDir, uSunCol, uSkyAmb, uGndAmb, uFogCol, uFogSun, uInk;
uniform vec4 uFogP;      // density, height falloff, base height, max
uniform float uTime, uWater, uWet, uFlash, uNear, uEnvK, uEnvR; uniform int uTaps;
uniform vec4 uRect;      // map x0, z0, 1/w, 1/d
uniform highp sampler2DShadow uShadow; uniform mat4 uShadowM; uniform vec2 uShadowT; // texel, on
uniform sampler2D uLight, uEnv; uniform float uLightK;
uniform sampler2DArray uDet;
#define sat(x) clamp(x, 0., 1.)
float lum(vec3 c) { return dot(c, vec3(.3, .55, .15)); }
vec3 toLin(vec3 c) { return c * (c * (c * .305306 + .682171) + .012523); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.; a *= .5; } return s; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec2 eqr(vec3 d) { return vec2(atan(d.x, d.z) * .15915494 + .5, asin(clamp(d.y, -1., 1.)) * .31830989 + .5); }
`;
export const LIGHTING = /* glsl */`
float shadowAt(vec3 p, vec3 n) {
  if (uShadowT.y < .5) return 1.;
  float sl = 1. - sat(dot(n, uSunDir)); vec3 q = (uShadowM * vec4(p + n * (.035 + .11 * sl), 1.)).xyz * .5 + .5;
  if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1. || q.z > 1.) return 1.;
  q.z -= .00045 + .0007 * sl; float s = 0., a = ign(gl_FragCoord.xy) * 6.2831853, N = float(uTaps), R = uShadowT.x * 2.1;
  for (int i = 0; i < uTaps; i++) { float k = sqrt((float(i) + .5) / N) * R, t = float(i) * 2.3999632 + a; s += texture(uShadow, vec3(q.xy + vec2(cos(t), sin(t)) * k, q.z)); }
  return s / N;
}
// lamps: colour in rgb of the map; the gradient tells which way the light comes from
vec3 lampDir; vec3 lampRaw(vec3 p) {
  vec2 uv = (p.xz - uRect.xy) * uRect.zw; const float e = 1. / 230.; vec3 c = texture(uLight, uv).rgb;
  float gx = lum(texture(uLight, uv + vec2(e, 0.)).rgb) - lum(texture(uLight, uv - vec2(e, 0.)).rgb), gz = lum(texture(uLight, uv + vec2(0., e)).rgb) - lum(texture(uLight, uv - vec2(0., e)).rgb);
  lampDir = normalize(vec3(gx, .10 + .22 * lum(c), gz)); c *= uLightK; float l = max(c.r, max(c.g, c.b)); return c * (1.55 / (1.55 + l)) * 1.25; // pools of light meet without bleaching
}
vec3 lampLight(vec3 p, vec3 n) { vec3 c = lampRaw(p); return c * sat(dot(n, lampDir) * .65 + .4); }
vec3 envAt(vec3 d, float r) { return textureLod(uEnv, eqr(d) + vec2(uEnvR, 0.), r * 6.5).rgb * uEnvK; }
vec3 fogged(vec3 c, vec3 wp, vec3 cam) {
  vec3 d = wp - cam; float L = length(d); d /= L; float hf = exp(-max(0., wp.y - uFogP.z) * uFogP.y);
  float f = (1. - exp(-L * uFogP.x * (.30 + .70 * hf))) * uFogP.w;
  vec3 fc = mix(uFogCol, uFogSun, pow(sat(dot(d, uSunDir)), 8.) * .75); return mix(c, fc, sat(f));
}
struct Surf { vec3 alb, n, ng; float rough, metal, ao, wrap, thru, sheen, hair, rim; vec3 T; };
Surf surf(vec3 alb, vec3 n) { Surf s; s.alb = alb; s.n = s.ng = n; s.rough = .6; s.metal = 0.; s.ao = 1.; s.wrap = 0.; s.thru = 0.; s.sheen = 0.; s.hair = 0.; s.rim = 0.; s.T = vec3(0., 1., 0.); return s; }
vec3 lightSurf(Surf s, vec3 wp, vec3 cam) {
  vec3 v = normalize(cam - wp); float nv = s.thru > .3 ? .30 + .70 * abs(dot(s.n, v)) : clamp(dot(s.n, v), .03, 1.), ndl = dot(s.n, uSunDir), sh = shadowAt(wp, s.ng);
  float nl = sat((ndl + s.wrap) / (1. + s.wrap)); nl = mix(nl, nl * nl * (3. - 2. * nl), .35); // slightly crisper terminator
  vec3 f0 = mix(vec3(.04), s.alb, s.metal), dif = s.alb * (1. - s.metal);
  vec3 amb = mix(uGndAmb, uSkyAmb, s.n.y * .5 + .5), aoc = pow(vec3(s.ao), vec3(1.05, 1.12, 1.) + .3 * (1. - s.alb)); // tinted occlusion
  vec3 lamp = lampRaw(wp); float ll = sat(dot(s.n, lampDir) * .65 + .4);
  vec3 L = uSunCol * nl * sh; float tm = sat(1. - abs(nl * 2.6 - .55) * 1.5) * sh; L += uSunCol * vec3(.34, .05, .0) * tm * (.25 + s.wrap);
  vec3 c = dif * (amb * aoc + L * mix(s.ao, 1., .45) + lamp * ll * aoc + uFlash * vec3(.8, .95, 1.1) * (.3 + .7 * sat(s.n.y)));
  if (s.thru > 0.) c += dif * uSunCol * sh * s.thru * (sat(-ndl) * .8 + pow(sat(dot(-v, uSunDir)), 3.) * 1.4) * vec3(1.05, 1.1, .55);
  float a = max(.035, s.rough * s.rough), a2 = a * a, k = a * .5; vec3 h = normalize(v + uSunDir); float nh = sat(dot(s.n, h)), vh = sat(dot(v, h)), sn = sat(ndl);
  float dn = (nh * a2 - nh) * nh + 1., D = a2 / (dn * dn), V = .25 / ((nv * (1. - k) + k) * (sn * (1. - k) + k)); vec3 F = f0 + (1. - f0) * pow(1. - vh, 5.);
  if (s.hair > 0.) { vec3 t = normalize(s.T + s.n * .12); float th = dot(t, h), st = sqrt(max(0., 1. - th * th)); float th2 = dot(normalize(s.T - s.n * .10), h), st2 = sqrt(max(0., 1. - th2 * th2)); c += (s.alb * .9 + .12) * (pow(st, 70.) * .55 + pow(st2, 18.) * .22) * uSunCol * sh * sat(ndl + .35) * s.hair * s.ao; }
  else c += F * min(D * V, 28.) * sn * uSunCol * sh;
  { vec3 h2 = normalize(v + normalize(lampDir + vec3(0., .5, 0.))); float n2 = sat(dot(s.n, h2)), d2 = (n2 * a2 - n2) * n2 + 1.; c += f0 * min(a2 / (d2 * d2), 14.) * lamp * .30 * s.ao; }
  { vec4 q = s.rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a4 = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y; vec2 AB = vec2(-1.04, 1.04) * a4 + q.zw; float so = sat(pow(nv + s.ao, exp2(-16. * s.rough - 1.)) - 1. + s.ao); vec3 e = envAt(reflect(-v, s.n), s.rough); e = mix(e, e * (.45 + .55 * sh), .5) + lamp * .22 * (1. - s.rough); c += e * (f0 * AB.x + AB.y) * so * (1. - s.hair * .6); }
  float fr = pow(1. - nv, 4.); if (s.sheen > 0.) c += dif * pow(1. - nv, 2.5) * s.sheen * (amb * 1.5 + L * .8) * s.ao;
  c += (uSkyAmb * .75 + uSunCol * .5 * sat(dot(uSunDir, -v) * .6 + .4) * (.35 + .65 * sh)) * fr * s.rim * s.ao * (.3 + .7 * sat(s.n.y * .5 + .6));
  return c;
}
`;
export const PUPPET_VS = /* glsl */`
attribute vec4 aPos, aNor, aCol, aBone, aExt;
uniform vec3 uCenter; uniform float uScale, uOutline; uniform sampler2D uPose; uniform int uBones;
varying vec3 vW, vN, vO, vNO, vR0, vR1; varying vec4 vC; flat varying vec4 vFx, vTint, vE; varying vec2 vM;
#ifdef LEAF
varying vec2 vUL;
#endif
mat4 rows(int b) { int x = b * 3; return mat4(texelFetch(uPose, ivec2(x, gl_InstanceID), 0), texelFetch(uPose, ivec2(x + 1, gl_InstanceID), 0), texelFetch(uPose, ivec2(x + 2, gl_InstanceID), 0), vec4(0., 0., 0., 1.)); }
void main() {
  vec3 p = aPos.xyz * uScale + uCenter; vO = p; vNO = aNor.xyz; float w1 = aBone.z / 255.;
  mat4 M = rows(int(aBone.x)); if (w1 > .004) { mat4 M1 = rows(int(aBone.y)); M = M * (1. - w1) + M1 * w1; }
  vec4 P = vec4(p, 1.) * M; vec3 w = P.xyz; vec3 n = normalize((vec4(aNor.xyz, 0.) * M).xyz); vR0 = normalize(vec3(M[0].x, M[1].x, M[2].x)); vR1 = normalize(vec3(M[0].y, M[1].y, M[2].y));
  vTint = texelFetch(uPose, ivec2(uBones * 3, gl_InstanceID), 0); vFx = texelFetch(uPose, ivec2(uBones * 3 + 1, gl_InstanceID), 0);
  float misc = aBone.w, ol = floor(misc / 32.) / 7., ti = step(16., mod(misc, 32.));
  #ifdef SWAY
  { float s = aPos.w; vec2 q = w.xz * .16; float gst = .75 + .5 * vnoise(w.xz * .07 - uTime * .35); w.xz += s * gst * vec2(sin(uTime * 1.3 + q.x * 3. + q.y), cos(uTime * 1.05 + q.y * 3.)) * .32 + s * sin(uTime * 3.1 + w.x * 2. + w.z * 1.7) * .05; }
  #endif
  vC = vec4(toLin(aCol.rgb), aCol.a); vC.rgb = mix(vC.rgb, vC.rgb * vTint.rgb * 1.6, ti);
  vE = vec4(aExt.x, aExt.yzw / 255.);
  #ifdef LEAF
  vUL = aExt.zw / 255.; if (aExt.x > 63.5) vE.zw = vec2(0., .5);
  #endif
  vM = vec2(aNor.w, ol); vW = w; vN = n; vec4 vp = viewMatrix * vec4(w, 1.);
  #ifdef OUTLINE
  { float d = -vp.z; vec3 vn = mat3(viewMatrix) * n; vp.xyz += normalize(vec3(vn.xy, vn.z * .4)) * clamp(d * .0021, .009, .05) * uOutline * ol; if (ol < .01) vp.z -= .02; }
  #endif
  gl_Position = projectionMatrix * vp;
}`;
// per material: tiles per metre, normal strength, albedo strength
export const MATLIB = /* glsl */`
const float M_SC[16] = float[16](1., 3.4, 2.6, 2.0, 1.35, 3.2, 4.2, .95, 1.7, 2.3, .62, 4.6, 1.6, .8, 1.5, 1.2);
const float M_NS[16] = float[16](0., .55, .75, .34, .60, .22, .60, .95, .80, .50, .60, .85, .45, .35, 1., .40);
const float M_AS[16] = float[16](0., .85, 1.0, .75, 1.15, .50, 1.0, 1.05, .95, .75, .85, .9, .8, 1., 1.1, .7);
vec3 detN; vec2 detail(int m, int ax, vec3 p, vec3 n, float sc) { // object-space triplanar: normal offset in detN, returns albedo and roughness swing
  p *= M_SC[m] * sc; vec3 w = abs(n); if (ax == 1) { p = p.yxz; w = w.yxz; } else if (ax == 2) { p = p.xzy; w = w.xzy; } w = pow(w, vec3(5.)); w /= w.x + w.y + w.z; float k = float(m); vec3 d = vec3(0.); vec2 ar = vec2(0.);
  if (w.x > .05) { vec4 t = texture(uDet, vec3(p.zy, k)); t.xy = t.xy * 2. - 1.; d += w.x * vec3(0., t.y, t.x); ar += w.x * t.zw; } else ar += w.x * .5;
  if (w.y > .05) { vec4 t = texture(uDet, vec3(p.xz, k)); t.xy = t.xy * 2. - 1.; d += w.y * vec3(t.x, 0., t.y); ar += w.y * t.zw; } else ar += w.y * .5;
  if (w.z > .05) { vec4 t = texture(uDet, vec3(p.xy, k)); t.xy = t.xy * 2. - 1.; d += w.z * vec3(t.x, t.y, 0.); ar += w.z * t.zw; } else ar += w.z * .5;
  if (ax == 1) d = d.yxz; else if (ax == 2) d = d.xzy; detN = d * M_NS[m]; return ar; }
`;
export const PUPPET_FS = /* glsl */`
varying vec3 vW, vN, vO, vNO, vR0, vR1; varying vec4 vC; flat varying vec4 vFx, vTint, vE; varying vec2 vM; uniform float uRim, uDs;
#define uScale2 (1. / uDs)
${MATLIB}
#ifdef LEAF
varying vec2 vUL; uniform sampler2D uLeaf; uniform float uA2C, uLeafN;
#endif
const vec3 MUTC[6] = vec3[6](vec3(1.1, 1.15, .8), vec3(.25, 1.6, 2.4), vec3(2.5, 1.0, .25), vec3(1.15, .45, 2.5), vec3(2.5, 1.8, .3), vec3(.3, 2.2, 1.05)); // rims for changed Murk, in the order of MUTES
const vec3 ELC[8] = vec3[8](vec3(.5, .9, 2.4), vec3(2.6, .9, .15), vec3(.2, 2.2, 1.9), vec3(2.4, .7, 1.1), vec3(1.5, .65, 2.8), vec3(.3, 2.3, 1.), vec3(2.6, .75, .2), vec3(1.3, 2.1, .25)); // primed: in the order of ELEM
#ifdef MURK
uniform vec3 uVein;
#endif
#ifdef COAT
uniform vec3 uCoatB, uCoatG; uniform vec2 uCoatK; // the set's finish on contraptions: second colour, light, [brightness of the main colour, 1 = a wall]
#endif
const float BAY[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
void main() {
  { float nd = length(cameraPosition - vW); if (nd < 2.1 && uNear > .5) { ivec2 q = ivec2(gl_FragCoord.xy) & 3; if ((nd - .75) / 1.35 * 16. < BAY[q.x + q.y * 4] + .5) discard; } }
  float dn = 1.; if (vFx.z > .001) { dn = vnoise(vO.xy * 9. + vO.z * 7.) * .6 + vnoise(vO.zy * 23.) * .4; if (dn < vFx.z) discard; }
  #ifdef OUTLINE
  vec3 c = mix(uInk, vC.rgb * .22, .45); c = mix(c, vec3(2.4), vFx.x); if (vTint.a > 0.) c = mix(c, vec3(2.4, 1.6, .4), sat(vTint.a)); gl_FragColor = vec4(fogged(c, vW, cameraPosition), 1.);
  #else
  int code = int(vE.x + .5), m = code & 15, ax = (code >> 4) & 3; float cover = 1.;
  #ifdef LEAF
  vec2 lx = dFdx(vUL), ly = dFdy(vUL); vec4 lf = texture(uLeaf, vUL); float fw = fwidth(lf.r); // outlines stay full at a distance: the cut moves out as the picture shrinks
  if (code > 63) { float mip = .5 * log2(max(max(dot(lx, lx), dot(ly, ly)) * uLeafN * uLeafN, 1.)); cover = clamp((lf.r - .5 + min(mip, 5.) * .045) / max(fw, .02) + .5, 0., 1.); if (cover < (uA2C > .5 ? .12 : .5)) discard; }
  #endif
  // edge smoothing samples just outside a triangle, where interpolated values can dip below zero; raised to a power that would be a bright flare
  vec3 vc = sat(vC.rgb); float em = min(vM.x, 1.), cav = vE.w * 2. - 1.; vec3 no = normalize(vNO); Surf s = surf(vc, normalize(vN)); s.rough = vE.y; s.metal = vE.z; s.ao = sat(vC.a); s.rim = uRim;
  #ifndef COAT
  em = max(em, 0.);
  #endif
  #ifdef LEAF
  if (code > 63) { s.alb *= lf.g * 2.; s.ao *= mix(.72, 1., sat(lf.g * 1.7)); vec3 px = dFdx(vW), py = dFdy(vW); float sg = lx.x * ly.y - ly.x * lx.y < 0. ? -1. : 1.; vec3 T = normalize(px * ly.y - py * lx.y + 1e-7) * sg, B = normalize(py * lx.x - px * ly.x + 1e-7) * sg; s.n = normalize(s.ng + (T * (lf.b * 2. - 1.) + B * (lf.a * 2. - 1.)) * .75); }
  #endif
  if (m > 0 && code < 64) { vec2 t = detail(m, ax, vO, no, uDs); vec3 n2 = normalize(no + detN); vec3 r0 = normalize(vR0), r1 = normalize(vR1); s.n = normalize(r0 * n2.x + r1 * n2.y + cross(r0, r1) * n2.z); float av = (t.x - .5) * M_AS[m]; s.alb *= max(.12, 1. + av * 1.7); s.rough = clamp(s.rough + (t.y - .5) * .75, .05, 1.); }
  if (m == 3) { float wear = sat(cav * 1.6); if (s.metal > .5) { s.alb = mix(s.alb, s.alb * 1.5 + .06, wear * .7); s.rough = mix(s.rough, .24, wear * .6); } else { float ch = smoothstep(.62, .78, wear * .62 + vnoise(vO.xy * 31. + vO.z * 27.) * .34 + vnoise(vO.zy * 9.) * .14); s.alb = mix(s.alb, vec3(.42, .43, .47), ch); s.metal = ch; s.rough = mix(s.rough, .34, ch); } s.alb *= 1. - sat(-cav) * .5; }
  else if (m == 1 || m == 15) { s.sheen = .9; s.wrap = .18; s.alb *= 1. + cav * .22; } else if (m == 5) { s.wrap = .38; s.thru = .10; } else if (m == 6) { s.hair = 1.; s.wrap = .2; vec3 u = normalize(vR1); s.T = normalize(cross(s.ng, cross(u, s.ng)) + 1e-4); } else if (m == 12) { s.wrap = .3; s.thru = .60; s.rim *= .4; if (code < 64 && dot(s.ng, cameraPosition - vW) < 0.) { s.n = -s.n; s.ng = -s.ng; } } else if (m == 13) { s.wrap = .4; s.thru = .3; } else s.alb *= 1. + cav * .25;
  #ifdef COAT
  float slot = em < -.002 ? floor(-em * 127. + .5) : 0.; em = max(em, 0.); vec3 glo = vec3(0.); float cnv = sat(dot(s.ng, normalize(cameraPosition - vW)));
  #if COAT == 1
  if (slot > .5 && slot < 1.5) { // deckchair stripes on a pool toy, with a welded seam between them
    float rr = max(length(vO.xz), .05), u = uCoatK.y > .5 ? vO.x * 3.6 : atan(vO.x, vO.z) * 1.27324, w = uCoatK.y > .5 ? fwidth(vO.x) * 7. : length(fwidth(vO.xz)) / rr * 2.6, e = abs(fract(u) - .5) * 2.; w = clamp(w, .004, .5); float st = smoothstep(.5 - w, .5 + w, e);
    s.alb = mix(s.alb, uCoatB * clamp(lum(s.alb) / uCoatK.x, .5, 1.2), st); s.alb *= 1. - .30 * smoothstep(.05 + w, .0, abs(e - .5)); s.rough = .12; }
  if (slot > .5 && slot < 2.5) s.rim += .35;
  #elif COAT == 2
  { // old ice under new snow: snow lies on whatever faces up, and a few grains of it catch the light
    float up = s.ng.y + (vnoise(vW.xz * 5.) - .5) * .5 + (vnoise(vO.xy * 15. + vO.z * 11.) - .5) * .3, sn = smoothstep(.40, .60, up) * step(em, .3); if (slot > .5 && slot < 1.5) { float q = vnoise(vO.xy * 4.3 + vO.z * 3.1) * .7 + vnoise(vO.zy * 9.) * .3; s.alb = mix(s.alb, vec3(.62, .82, 1.), .30 * (1. - cnv)) + .30 * smoothstep(.028, .0, abs(q - .5)); glo += uCoatG * (.05 + .30 * pow(1. - cnv, 2.)); }
    s.alb = mix(s.alb, vec3(.80, .88, 1.), sn); s.rough = mix(s.rough, .85, sn); s.metal *= 1. - sn; s.n = normalize(mix(s.n, s.ng, sn * .8)); vec2 gc = floor(vW.xz * 70.) + floor(vW.y * 70.) * 7.; glo += vec3(1.6, 1.9, 2.3) * sn * step(.988, hash12(gc)) * sat(sin(uTime * 2.2 + hash12(gc + 9.) * 40.) * 2. - .8); }
  #elif COAT == 3
  if (slot > .5 && slot < 2.5) { // a hide from the deep: it shifts colour as you walk round it, and carries its own stars
    s.alb *= mix(vec3(1.), .75 + .75 * cos(6.2832 * (cnv * .8 + vec3(.0, .33, .67))), .55 * sat(1.1 - lum(s.alb) * 2.2)); vec2 q = (abs(no.y) > .7 ? vO.xz : vec2(atan(vO.x, vO.z) * max(length(vO.xz), .2), vO.y)) * 7.5; vec2 ce = floor(q); float h = hash12(ce); vec2 o = .5 + (hash22(ce) - .5) * .5; float ra = .10 + .17 * hash12(ce + 3.), d = length(fract(q) - o), w = max(fwidth(d), .01);
    if (h > .42 && w < .4) glo += uCoatG * (smoothstep(ra + w, ra - w, d) * (.75 + .55 * sin(uTime * 1.6 + h * 30.)) + .18 * smoothstep(ra * 2.6, ra, d)); glo += uCoatG * .16 * pow(1. - cnv, 3.); }
  #endif
  #endif
  s.alb = mix(s.alb, vec3(.55, .85, 1.) * (lum(s.alb) * .7 + .4), vFx.y * .75); s.rough = mix(s.rough, .12, vFx.y * .8);
  float wet = sat((uWater + .22 - vW.y) * 3.5) * uWet; s.alb *= 1. - .42 * wet; s.rough = mix(s.rough, .16, wet * .85);
  vec3 c = lightSurf(s, vW, cameraPosition); c = mix(c, vc * 2.7, em);
  #ifdef COAT
  c += glo * (1. - em);
  #endif
  float fr = pow(1. - sat(dot(s.ng, normalize(cameraPosition - vW))), 2.);
  c = mix(c, c * 1.9 + vec3(.62, .50, .40), vFx.x * (.42 + .58 * fr)); // a hit flares, it doesn't bleach
  if (vFx.w > 0.) c += vec3(2.4, .8, .12) * vFx.w * (.07 + fr * .8) * (.6 + .4 * vnoise(vO.xy * 8. - vec2(0., uTime * 5.))); else if (vFx.w < 0.) c += vec3(.2, 1.4, 1.3) * -vFx.w * fr * 1.4;
  #ifdef MURK
  { vec3 q = vO / max(.35, uScale2) * 2.6; float n = vnoise(q.xy * 1.3 + q.z * .9) * .62 + vnoise(q.zy * 2.7 + 7.) * .38, v = smoothstep(.055, .0, abs(n - .5)) * smoothstep(.30, .62, vnoise(q.xz * .8 + q.y * .5 + 3.)), pu = .55 + .45 * sin(uTime * 2.4 + q.y * 1.7 + vTint.r * 20.); c = mix(c, c * .72, 1. - em); c += uVein * (v * (1.15 * pu + .25) + pow(fr, 1.6) * .16) * (1. - em) * (1. - vFx.y * .6); } // ink that glows under the shell
  #endif
  if (vTint.a > 9.5) c += ELC[int(vTint.a - 9.5)] * (pow(fr, 1.8) * 1.15 + .025 + .02 * sin(uTime * 12.)); else if (vTint.a > 1.5) c += MUTC[int(vTint.a - 1.5)] * (pow(fr, 1.7) * 1.05 + .012); else if (vTint.a > 0.) c += vec3(2.2, 1.35, .3) * fr * vTint.a * 1.1; if (vFx.z > .001) c += vec3(.3, 2.4, 2.1) * smoothstep(.1, 0., dn - vFx.z);
  gl_FragColor = vec4(fogged(c, vW, cameraPosition), cover);
  #endif
}`;
export const DEPTH_FS = /* glsl */`flat varying vec4 vFx;
#ifdef LEAF
varying vec2 vUL; flat varying vec4 vE; uniform sampler2D uLeaf;
#endif
void main() { if (vFx.z > .5) discard;
  #ifdef LEAF
  if (vE.x > 63.5 && texture(uLeaf, vUL).r < .46) discard;
  #endif
  gl_FragColor = vec4(1.); }`;
