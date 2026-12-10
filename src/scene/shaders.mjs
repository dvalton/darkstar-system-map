/** GLSL for the map. Outputs are linear HDR; the composer does bloom, tone mapping and sRGB. */

// 3D simplex noise, Ashima Arts / Stefan Gustavson (MIT).
export const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+10.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 105.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*snoise(p); p*=2.03; a*=0.5; } return s; }
`;

const WORLD_VARYINGS = /* glsl */ `
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPosW; varying vec3 vPosL;
`;

export const WORLD_VERT = /* glsl */ `
${WORLD_VARYINGS}
void main(){
  vUv = uv; vPosL = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPosW = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** Photosphere: the real texture, slowly boiling granulation, limb darkening. */
export const SUN_FRAG = /* glsl */ `
uniform sampler2D map; uniform float time; uniform float gain;
${WORLD_VARYINGS}
${NOISE}
void main(){
  vec3 p = normalize(vPosL);
  float g = fbm(p * 22.0 + vec3(0.0, time * 0.04, time * 0.03));
  float cells = fbm(p * 5.0 - vec3(time * 0.006));
  vec3 tex = texture2D(map, vUv + 0.006 * vec2(cells, g)).rgb;
  vec3 V = normalize(cameraPosition - vPosW);
  float mu = clamp(dot(normalize(vNormalW), V), 0.0, 1.0);
  float limb = 0.32 + 0.68 * pow(mu, 0.5);
  vec3 c = tex * (0.85 + 0.35 * g + 0.15 * cells);
  c = mix(c, vec3(1.0, 0.93, 0.78), 0.25);
  gl_FragColor = vec4(c * limb * gain, 1.0);
}`;

/** Corona: a camera-facing disc with soft falloff and slow streamers. uv centred, edge = 1. */
export const CORONA_VERT = /* glsl */ `
varying vec2 vQ;
void main(){ vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export const CORONA_FRAG = /* glsl */ `
uniform float time; uniform float inner; uniform float gain;
varying vec2 vQ;
${NOISE}
void main(){
  float d = length(vQ);
  if (d < inner * 0.98) discard;
  float a = atan(vQ.y, vQ.x);
  float streak = 0.55 + 0.45 * snoise(vec3(cos(a) * 3.0, sin(a) * 3.0, time * 0.02));
  float fine = 0.75 + 0.25 * snoise(vec3(cos(a) * 14.0, sin(a) * 14.0, time * 0.05));
  float x = (d - inner) / (1.0 - inner);
  float glow = exp(-x * (9.0 - 4.0 * streak)) * fine + 0.35 * exp(-x * 3.2);
  glow *= (1.0 - smoothstep(0.6, 1.0, d));
  vec3 col = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.95, 0.86), exp(-x * 6.0));
  gl_FragColor = vec4(col * glow * gain, 1.0);
}`;

/** Planets and moons: real texture (or procedural rock), soft terminator, city lights on the night side. */
export const BODY_FRAG = /* glsl */ `
uniform sampler2D map; uniform sampler2D nightMap; uniform float hasMap; uniform float hasNight;
uniform vec3 rock; uniform vec3 sunPos; uniform float ambient;
uniform vec3 c1; uniform vec3 c2; uniform vec3 c3; uniform float pattern;
${WORLD_VARYINGS}
${NOISE}
void main(){
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(sunPos - vPosW);
  float ndl = dot(N, L);
  vec3 base;
  if (hasMap > 0.5) base = texture2D(map, vUv).rgb;
  else if (pattern < 0.0) {
    vec3 q = normalize(vPosL) * 3.0;
    float n = fbm(q) * 0.5 + 0.5;
    float crater = smoothstep(0.55, 0.75, snoise(q * 2.7)) * 0.25;
    base = rock * (0.7 + 0.45 * n - crater);
  } else {
    // Procedural worlds with their real palettes (no licensed texture): 0 cratered, 1 Io, 2 Europa, 3 Ganymede,
    // 4 Titan haze, 5 Enceladus, 6 Triton, 7 Charon.
    vec3 p = normalize(vPosL);
    float n = fbm(p * 3.0) * 0.5 + 0.5, m = fbm(p * 9.0 + 7.0) * 0.5 + 0.5;
    base = mix(c1, c2, smoothstep(0.35, 0.75, n));
    if (pattern < 0.5) { base = mix(base, c3, smoothstep(0.78, 0.9, snoise(p * 22.0)) * 0.6); }
    else if (pattern < 1.5) { base = mix(base, c3, smoothstep(0.62, 0.72, m)); base += vec3(0.25, 0.08, 0.0) * smoothstep(0.85, 0.95, snoise(p * 14.0)); }
    else if (pattern < 2.5) { float l = abs(snoise(p * vec3(4.0, 11.0, 4.0))); base = mix(c3, c2, (1.0 - smoothstep(0.0, 0.05, l)) * 0.85); base = mix(base, c1, 0.5 * n); }
    else if (pattern < 3.5) { base = mix(c2, c3, smoothstep(0.45, 0.6, n)); base = mix(base, c1, 0.3 * m); }
    else if (pattern < 4.5) { base = mix(c1, c3, 0.5 + 0.5 * snoise(vec3(p.y * 6.0, 0.0, 0.0))); base = mix(base, c2, 0.25 * n); }
    else if (pattern < 5.5) { float stripes = (1.0 - smoothstep(-0.95, -0.75, p.y)) * (1.0 - smoothstep(0.0, 0.06, abs(snoise(p * vec3(14.0, 3.0, 14.0))))); base = mix(c1, c2, stripes * 0.8); }
    else if (pattern < 6.5) { base = mix(c1, c2, smoothstep(0.5, 0.8, m) * (1.0 - smoothstep(-0.4, 0.2, p.y))); base = mix(base, c3, (1.0 - smoothstep(-0.6, -0.2, p.y))); }
    else { base = mix(c1, c3, n * 0.6); base = mix(base, c2, smoothstep(0.75, 0.95, p.y)); }
  }
  float lit = max(ndl, 0.0);
  lit = lit * (1.0 - 0.15 * (1.0 - lit));
  vec3 col = base * (lit * 1.25 + ambient);
  if (hasNight > 0.5) {
    float night = 1.0 - smoothstep(-0.12, 0.08, ndl);
    col += texture2D(nightMap, vUv).rgb * vec3(1.0, 0.78, 0.52) * night * 0.85;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export const CLOUDS_FRAG = /* glsl */ `
uniform sampler2D map; uniform vec3 sunPos; uniform float drift;
${WORLD_VARYINGS}
void main(){
  vec3 N = normalize(vNormalW);
  float ndl = dot(N, normalize(sunPos - vPosW));
  float a = texture2D(map, vUv + vec2(drift, 0.0)).r;
  float lit = smoothstep(-0.1, 0.35, ndl);
  gl_FragColor = vec4(vec3(1.0) * (max(ndl, 0.0) * 1.15 + 0.01), a * (0.25 + 0.75 * lit) * 0.92);
}`;

/** Thin atmosphere: a rim that glows only on the sunlit limb. */
export const ATMO_FRAG = /* glsl */ `
uniform vec3 sunPos; uniform vec4 tint;
${WORLD_VARYINGS}
void main(){
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vPosW);
  vec3 L = normalize(sunPos - vPosW);
  float rim = pow(1.0 - abs(dot(N, V)), 3.2);
  float sun = smoothstep(-0.35, 0.45, dot(N, L));
  gl_FragColor = vec4(tint.rgb * rim * sun * tint.a * 1.6, 1.0);
}`;

/** Rings: radial texture, lit from either side, shadowed by the planet. */
export const RING_VERT = /* glsl */ `
varying vec3 vPosW; varying vec3 vPosL;
void main(){ vPosL = position; vec4 w = modelMatrix * vec4(position, 1.0); vPosW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

export const RING_FRAG = /* glsl */ `
uniform sampler2D map; uniform vec3 sunPos; uniform vec3 planetPos; uniform float planetR;
uniform float inner; uniform float outer; uniform vec3 ringNormal;
varying vec3 vPosW; varying vec3 vPosL;
void main(){
  float r = length(vPosL.xy);
  float u = (r - inner) / (outer - inner);
  if (u < 0.0 || u > 1.0) discard;
  vec4 t = texture2D(map, vec2(u, 0.5));
  vec3 L = normalize(sunPos - vPosW);
  // planet shadow: does the ray to the Sun pass through the planet?
  vec3 oc = vPosW - planetPos;
  float b = dot(oc, L); float c = dot(oc, oc) - planetR * planetR;
  float shadow = (b < 0.0 && b * b - c > 0.0) ? 0.06 : 1.0;
  float light = 0.25 + 0.85 * sqrt(abs(dot(normalize(ringNormal), L)));
  gl_FragColor = vec4(t.rgb * light * shadow, t.a * 0.95);
}`;

/** Background stars: round points sized by brightness. */
export const STAR_VERT = /* glsl */ `
attribute float size; attribute vec3 tint; varying vec3 vTint; uniform float pixelRatio;
void main(){ vTint = tint; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * pixelRatio; }`;

export const STAR_FRAG = /* glsl */ `
varying vec3 vTint;
void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.0, 1.0, d)); a *= a; gl_FragColor = vec4(vTint * a, 1.0); }`;

/** Belt particles: tiny soft dots that fade with distance from the camera. */
export const DUST_VERT = /* glsl */ `
attribute float bright; varying float vB; uniform float pixelRatio; uniform float size;
void main(){ vB = bright; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(size * 600.0 / -mv.z, 1.0, 3.0) * pixelRatio; }`;

export const DUST_FRAG = /* glsl */ `
varying float vB; uniform vec3 color; uniform float opacity;
void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.2, 1.0, d)); gl_FragColor = vec4(color * vB * a * opacity, 1.0); }`;

/** Glowing markers (light pulse, route pulses, ship): fixed pixel size, soft core. */
export const GLOW_VERT = /* glsl */ `
attribute float size; attribute float alpha; varying float vA; uniform float pixelRatio;
void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * pixelRatio; }`;

export const GLOW_FRAG = /* glsl */ `
uniform vec3 color; varying float vA;
void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float core = 1.0 - smoothstep(0.0, 0.35, d); float halo = 1.0 - smoothstep(0.2, 1.0, d);
  gl_FragColor = vec4(color * (core * 1.6 + halo * halo * 0.6) * vA, 1.0); }`;

/** Light front in true scale: a thin shell that glows at its rim. */
export const SHELL_FRAG = /* glsl */ `
uniform vec3 color; uniform float opacity;
varying vec2 vUv; varying vec3 vNormalW; varying vec3 vPosW; varying vec3 vPosL;
void main(){ vec3 V = normalize(cameraPosition - vPosW); float rim = pow(1.0 - abs(dot(normalize(vNormalW), V)), 2.5);
  gl_FragColor = vec4(color * (0.04 + rim * 0.5) * opacity, 1.0); }`;
