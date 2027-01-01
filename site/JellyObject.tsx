import * as React from "react"
import { useEffect, useRef, useState } from "react"
import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"

// ---------- Jelly engine: every drawing becomes a real 3D jelly body, ray traced on the graphics card ----------
type Part = { d: string; c: string; m: "body" | "up" | "in" | "cut"; w: number; s: boolean; h: number; r: number; eo: boolean }
const J_VERT = `#version 300 es
in vec2 a; out vec2 vUv; void main(){ vUv = a; gl_Position = vec4(a, 0.0, 1.0); }`
const J_FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUv; out vec4 outColor;
uniform float uSpan, uTime, uSquash, uDentAmt, uHover, uShadow, uSplit, uSeed, uPx, uClear, uTrue;
uniform vec2 uTilt, uGrab, uPull, uDent, uWob;
uniform vec4 uStir[4];
uniform int uPass, uArt;
uniform sampler2D uForm, uTint;     // form: front height, edge distance. tint: the colours
uniform vec3 uC1, uC2, uC3;
const float BACK = 0.24;
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return noise(p)*0.55+noise(p*2.03+7.1)*0.28+noise(p*4.1+3.7)*0.17; }
vec2 uvOf(vec2 p){ return vec2(p.x,-p.y)*0.5+0.5; }
vec2 form(vec2 p){ vec2 q = clamp(p,-0.99,0.99); return texture(uForm, uvOf(q)).xy - length(p-q); }
// smoother reading of the same picture, used for the surface direction
vec2 formSoft(vec2 p){
  vec2 q = clamp(p,-0.98,0.98), n = vec2(textureSize(uForm,0)), x = uvOf(q)*n-0.5, f = fract(x); x -= f;
  vec2 w0 = (1.0-f)*(1.0-f)*(1.0-f)/6.0, w1 = (4.0-6.0*f*f+3.0*f*f*f)/6.0, w3 = f*f*f/6.0, w2 = 1.0-w0-w1-w3;
  vec2 g0 = w0+w1, g1 = w2+w3, h0 = (x-0.5+w1/g0)/n, h1 = (x+1.5+w3/g1)/n;
  return (texture(uForm,h0).xy*g0.x+texture(uForm,vec2(h1.x,h0.y)).xy*g1.x)*g0.y+(texture(uForm,vec2(h0.x,h1.y)).xy*g0.x+texture(uForm,h1).xy*g1.x)*g1.y-length(p-q);
}
vec3 rest(vec3 p){
  float high = clamp((p.z+BACK)/0.7, 0.0, 1.2);
  vec2 gd = p.xy-(uGrab+uPull);
  p.xy -= uPull*exp(-dot(gd,gd)/1.3)*mix(0.35,1.0,high);
  p.x -= uWob.x*(0.35+0.65*high)*(0.6+0.4*sin(p.y*1.8+1.0));
  p.y -= uWob.y*(0.35+0.65*high)*(0.6+0.4*sin(p.x*1.8));
  float s = uSquash;
  p.z = (p.z+BACK)/(1.0-s)-BACK;
  p.xy /= 1.0+s*0.20*(0.6+0.4*sin(clamp((p.z+BACK)/0.6,0.0,1.0)*3.1416));
  vec2 dd = p.xy-uDent; p.z += uDentAmt*exp(-dot(dd,dd)/0.10)*smoothstep(-0.2,0.25,p.z);
  return p;
}
float solid(vec3 p, vec2 f){
  float k = clamp(f.y/0.15,0.0,1.0), b = BACK*sqrt(1.0-(1.0-k)*(1.0-k));
  return f.y < 0.0 ? length(vec2(f.y, p.z)) : max(p.z-f.x, -p.z-b);
}
float map(vec3 p){ p = rest(p); return solid(p, form(p.xy)); }
float mapSoft(vec3 p){ p = rest(p); return solid(p, formSoft(p.xy)); }
vec3 normalAt(vec3 p){ vec2 e = vec2(0.011,-0.011); return normalize(e.xyy*mapSoft(p+e.xyy)+e.yyx*mapSoft(p+e.yyx)+e.yxy*mapSoft(p+e.yxy)+e.xxx*mapSoft(p+e.xxx)+1e-6); }
vec3 room(vec3 d){
  float up = d.y*0.5+0.5;
  vec3 c = mix(vec3(0.34,0.35,0.38), vec3(0.95,0.97,1.0), smoothstep(0.15,0.95,up));
  vec2 w = d.xy/max(0.16,abs(d.z)+0.16);
  float l = smoothstep(-1.45,-1.25,w.x)*(1.0-smoothstep(-0.62,-0.48,w.x))*smoothstep(0.10,0.28,w.y)*(1.0-smoothstep(1.25,1.45,w.y));
  float r = smoothstep(1.35,1.45,w.x)*(1.0-smoothstep(1.72,1.84,w.x))*smoothstep(-0.9,-0.2,w.y)*(1.0-smoothstep(1.0,1.6,w.y));
  float t = smoothstep(1.7,1.95,w.y)*(1.0-smoothstep(2.6,3.3,w.y))*(1.0-smoothstep(1.9,2.8,abs(w.x)));
  return c+vec3(2.9)*l*step(0.0,d.z)+vec3(1.3)*r*step(0.0,d.z)+vec3(1.1)*t;
}
vec3 palette(float t){ t=fract(t)*3.0; vec3 a=mix(uC1,uC2,smoothstep(0.0,1.0,t)); a=mix(a,uC3,smoothstep(1.0,2.0,t)); return mix(a,uC1,smoothstep(2.0,3.0,t)); }
// Artwork painted on the inside back wall. It folds over the floor and lid without a seam.
vec3 pattern(vec3 q){
  vec2 u = vec2(q.x, q.y - (q.z + BACK) * 0.62);
  for(int i=0;i<4;i++){
    vec2 d = u - uStir[i].xy;
    u -= uStir[i].zw * exp(-dot(d,d) / 0.42);
  }
  float t = uTime;
  if(uArt == 1){                       // Beam
    float y = u.y + 0.16 + 0.10*sin(u.x*1.5 + t*0.6 + uSeed);
    float g = exp(-abs(y)*11.0);
    float g2 = exp(-abs(y+0.62+0.05*sin(u.x*2.0-t*0.4))*10.0);
    vec3 c = mix(uC1*0.55, uC2*0.55, smoothstep(0.1,-1.3,u.y));
    c = mix(c, uC2*1.15, exp(-abs(y)*4.2));
    return c + uC3*g*1.35 + uC3*g2*0.28;
  }
  if(uArt == 2){                       // Contour
    vec2 c0 = vec2(0.42 + 0.10*sin(t*0.5), -0.28 + 0.08*cos(t*0.43));
    vec2 d = u - c0;
    float r = length(d*vec2(1.0,0.86)) + 0.06*sin(atan(d.y,d.x)*2.0 + t*0.35 + uSeed) + 0.10*fbm(u*1.6+uSeed);
    float band = fract(r*4.6 - t*0.22);
    float line = smoothstep(0.0,0.16,band)*(1.0-smoothstep(0.30,0.62,band));
    float reach = smoothstep(1.02,0.30,r);
    vec3 c = mix(uC1*0.62, uC2, reach*0.92 + 0.35*smoothstep(-0.7,-1.25,u.y));
    c = mix(c, mix(uC2, uC3, 0.85)*1.18, line*reach);
    return c;
  }
  if(uArt == 3){                       // Marble
    vec2 g = u*1.55 + vec2(uSeed*3.0, 0.3);
    g += 0.34*vec2(sin(g.y*1.7 + t*0.35), sin(g.x*1.5 - t*0.28));
    g += 0.16*vec2(sin(g.y*3.7 + 2.0), cos(g.x*3.1 + t*0.2));
    float k = 9.0, k2 = 9.0; vec2 id = vec2(0.0);
    vec2 b = floor(g);
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 o = b + vec2(x,y);
      vec2 r = o + 0.5 + 0.36*sin(t*0.3 + 6.283*vec2(hash(o+3.1), hash(o+17.0))) - g;
      float d = length(r*vec2(1.0,0.82)) - 0.16*hash(o+5.0);
      if(d<k){ k2=k; k=d; id=o; } else if(d<k2){ k2=d; }
    }
    float h = mod(id.x*2.0 + id.y*3.0, 5.0);
    vec3 paper = vec3(0.965,0.97,0.985);
    vec3 c = h<0.5 ? uC1 : h<1.5 ? uC3 : h<2.5 ? uC2 : h<3.5 ? mix(uC1,vec3(0.06),0.80) : mix(uC2,vec3(1.0,0.45,0.25),0.75);
    return mix(paper, c, smoothstep(0.05,0.085,k2-k));
  }
  if(uArt == 4){                       // Prism
    vec2 g = u*2.9;
    vec3 c = vec3(0.0);
    float glint = 0.0;
    for(int k=0;k<3;k++){
      float fk = float(k);
      float an = uSeed + fk*1.13 + 0.10*sin(t*0.3+fk);
      mat2 m = mat2(cos(an),-sin(an),sin(an),cos(an));
      vec2 z = m*g*(0.72+0.42*fk) + fk*3.1;
      vec2 id = floor(z), f = fract(z);
      float tri = step(f.x, f.y);
      float h = hash(id + tri*7.3 + fk*11.0);
      float sh = 0.5 + 0.5*sin(6.283*h + t*0.5 + dot(f, vec2(1.4,-1.9)));
      c += palette(h*1.7 + f.x*0.25) * pow(sh, 3.0) * (0.78 - 0.14*fk);
      float e = min(min(f.x, f.y), abs(f.x-f.y)*0.7);
      glint += smoothstep(0.05, 0.0, e) * pow(sh, 2.0) * 0.55;
    }
    c = mix(uC1*0.35, c*1.15, 0.86);
    return c + glint*mix(vec3(1.0), uC3, 0.35);
  }
  if(uArt == 5){                       // Smoke
    float f = fbm(vec2(u.x*0.9 + uSeed, u.y*1.7 - t*0.08) + fbm(u*1.3 + t*0.06));
    vec3 c = mix(uC1*0.55, uC2, smoothstep(0.25,0.75,f));
    float glow = exp(-abs(u.y+0.28+0.22*(f-0.5))*3.2);
    return c + uC3*glow*0.55;
  }
  return uC1;
}
// The colour inside the body: deep at the top, glowing where light gathers at the bottom.
vec3 tintAt(vec2 p, float lod){ return textureLod(uTint, uvOf(clamp(p,-0.98,0.98)), lod).rgb; }
vec3 deepen(vec3 c){ float l = dot(c,vec3(0.3,0.6,0.1)); return pow(c, vec3(1.75))*mix(0.74,0.95,l); }
vec3 art(vec3 q){
  if(uArt > 0) return pattern(q);
  vec2 u = q.xy; for(int i=0;i<4;i++){ vec2 d=u-uStir[i].xy; u -= uStir[i].zw*0.35*exp(-dot(d,d)/0.3); }
  vec3 c = tintAt(u, 1.5), deep = deepen(c), lite = mix(c, vec3(1.0), 0.16)*1.10;
  float f = fbm(vec2(u.x*1.1+uSeed, u.y*1.5)+uTime*0.05);
  vec3 o = mix(deep, lite, smoothstep(0.75,-0.75,u.y+(f-0.5)*0.9));
  float e = form(u).y, low = smoothstep(0.35,-0.6,u.y+0.12*sin(u.x*2.0+uTime*0.5));
  return o + mix(c,vec3(1.0),0.45)*exp(-pow((e-0.13)/0.055,2.0))*low*0.42;
}
vec3 inside(vec3 p, vec3 dir){ float t=0.03; for(int i=0;i<22;i++){ float d=-map(p+dir*t); t+=max(d*0.7,0.008); if(d<0.004) break; } return p+dir*t; }
void main(){
  vec2 s = vUv*uSpan;
  if(uPass == 0){
    vec2 p = (s-uPull*0.3-vec2(0.0,-0.15-0.05*(1.0-uSquash)))/(1.0+uSquash*0.12);
    float d = form(p*1.03).y;
    float a = smoothstep(-0.34,0.12,d); a = a*a*0.34;
    float near = smoothstep(-0.10,0.10,form((p-vec2(0.0,0.03))*1.03).y)*0.20;
    vec3 c = uArt > 0 ? mix(uC1,uC2,0.3) : tintAt(p*0.9,5.0);
    c = mix(c*c*0.9, c*0.25, near/(a+near+0.001)*0.7);
    float al = clamp((a+near)*uShadow,0.0,1.0)*smoothstep(1.0,0.82,abs(vUv.x))*smoothstep(1.0,0.82,abs(vUv.y));
    outColor = vec4(c*al, al); return;
  }
  float cx=cos(uTilt.x), sx=sin(uTilt.x), cy=cos(uTilt.y), sy=sin(uTilt.y);
  mat3 R = mat3(cy,0.0,-sy, 0.0,1.0,0.0, sy,0.0,cy)*mat3(1.0,0.0,0.0, 0.0,cx,sx, 0.0,-sx,cx);
  vec3 rd = R*vec3(0.0,0.0,-1.0), ro = R*vec3(s,0.0)-rd*3.0;
  // start where the ray enters the slab that holds the body
  float top = 0.72, t = max(0.0,(top-ro.z)/rd.z), nearD = 9.0, d = 0.0, last = t; bool hit = false;
  for(int i=0;i<72;i++){
    vec3 p = ro+rd*t; d = map(p); nearD = min(nearD,d);
    if(d < 0.0012){ hit = true; break; }
    last = t; t += clamp(d*0.55,0.0025,0.25);
    if(p.z < -BACK-0.25) break;
  }
  if(hit){ float a=last,b=t; for(int i=0;i<5;i++){ float m=(a+b)*0.5; if(map(ro+rd*m)<0.0012) b=m; else a=m; } t=b; }
  float cover = hit ? 1.0 : 1.0-smoothstep(0.0, uPx*1.3, nearD);
  if(cover <= 0.004){ outColor = vec4(0.0); return; }
  vec3 p = ro+rd*t, q = rest(p), col;
  if(!hit){ col = art(vec3(q.xy*0.97,-BACK))*0.8; outColor = vec4(clamp(col,0.0,1.0)*cover,cover); return; }
  vec3 n = normalAt(p); if(dot(n,rd) > -0.02) n = normalize(n-rd*(dot(n,rd)+0.05));
  float facing = clamp(dot(n,-rd),0.0,1.0), fres = pow(1.0-facing,4.0);
  vec3 in0 = refract(rd,n,1.0/1.36), e = inside(p,in0), er = rest(e), en = normalAt(e);
  vec3 sp = (in0-rd)*0.05*uSplit, body = vec3(art(er-sp).r, art(er).g, art(er+sp).b);
  // light that bounces once more inside makes the bright lens along the rim
  vec3 r2 = reflect(in0,-en), e2 = inside(e-en*0.02,r2), re2 = rest(e2);
  float tir = smoothstep(0.50,0.85,1.0-clamp(dot(in0,en),0.0,1.0));
  body = mix(body, art(re2)*1.14, tir*0.7);
  vec3 skin = tintAt(q.xy,0.0);
  float thick = length(e-p);
  if(uArt == 0){
    // raised parts keep their own colour; the body stays clear
    vec3 own = mix(deepen(skin), mix(skin,vec3(1.0),0.14)*1.06, smoothstep(0.55,-0.55,q.y)*0.75+0.25*n.y*0.5+0.12);
    float crisp = smoothstep(0.05,0.30, length(skin-tintAt(q.xy,3.5))+length(skin-tintAt(er.xy,1.0))*0.8);
    body = mix(body, own, mix(0.34,0.86,crisp)*mix(1.0,0.72,uClear));
    // flags keep their exact colours
    body = mix(body, skin*mix(0.84,1.08,smoothstep(0.6,-0.6,q.y)), uTrue);
  }
  body = mix(body, mix(skin,vec3(1.0),0.5), 0.07*thick);
  float edge = form(q.xy).y;
  // thin edges let the light through
  body += mix(skin,vec3(1.0),0.25)*exp(-max(edge,0.0)/0.07)*0.20*smoothstep(0.1,0.9,facing);
  body += (body*0.55+0.05)*smoothstep(0.15,0.95,-n.y)*0.62;
  body *= 1.0-0.34*smoothstep(0.35,0.95,n.y)*(1.0-facing*0.5);
  vec3 rr = reflect(rd,n), refl = room(rr);
  float mirror = 0.045+0.62*fres;
  col = body*(1.0-mirror*0.6)+refl*mirror*mix(vec3(1.0),skin+0.25,0.25);
  vec3 bright = max(refl-1.15,0.0);
  col += bright*0.36;
  col += mix(skin,vec3(1.0),0.5)*pow(max(dot(n,normalize(vec3(0.25,-0.85,0.35))),0.0),5.0)*0.30;
  col += col*uHover*0.06;
  col = mix(col, 1.0-exp(-col*1.5), 0.28);
  // the very edge keeps the body colour, so the outline stays clean
  col = mix(mix(body, art(vec3(q.xy*0.96,0.0)), 0.6)*0.96, col, smoothstep(0.02,0.30,facing));
  outColor = vec4(clamp(col,0.0,1.0)*cover,cover);
}`

// ---------- turning a drawing into a 3D form ----------
const GRID = 256
const INF = 1e20
function edt1(f: Float64Array, o: number, step: number, n: number, v: Uint16Array, z: Float64Array, g: Float64Array) {
    v[0] = 0; z[0] = -INF; z[1] = INF; g[0] = f[o]
    for (let q = 1, k = 0, s = 0; q < n; q++) {
        g[q] = f[o + q * step]
        const q2 = q * q
        do { const r = v[k]; s = (g[q] - g[r] + q2 - r * r) / (q - r) / 2 } while (s <= z[k] && --k > -1)
        k++; v[k] = q; z[k] = s; z[k + 1] = INF
    }
    for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; f[o + q * step] = g[r] + (q - r) * (q - r) }
}
function edt(f: Float64Array, x0: number, y0: number, w: number, h: number, N: number) {
    const m = Math.max(w, h), v = new Uint16Array(m), z = new Float64Array(m + 1), g = new Float64Array(m)
    for (let x = x0; x < x0 + w; x++) edt1(f, y0 * N + x, N, h, v, z, g)
    for (let y = y0; y < y0 + h; y++) edt1(f, y * N + x0, 1, w, v, z, g)
}
function soften(a: Float32Array, N: number, r: number, times: number) {
    const b = new Float32Array(N)
    for (let pass = 0; pass < times; pass++) for (const [o, s] of [[N, 1], [1, N]]) for (let j = 0; j < N; j++) {
        let sum = 0
        const at = (i: number) => a[j * o + Math.max(0, Math.min(N - 1, i)) * s]
        for (let i = -r; i <= r; i++) sum += at(i)
        for (let i = 0; i < N; i++) { b[i] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r) }
        for (let i = 0; i < N; i++) a[j * o + i * s] = b[i]
    }
}
const round01 = (x: number, p: number) => { const t = 1 - Math.min(1, Math.max(0, x)); return Math.pow(1 - Math.pow(t, p), 1 / p) }

interface Form { form: Float32Array; tint: HTMLCanvasElement }
function buildForm(parts: Part[], recolor?: (c: string) => string): Form {
    const N = GRID, U = 2 / N, c = document.createElement("canvas")
    c.width = c.height = N
    const x = c.getContext("2d", { willReadFrequently: true })!
    x.lineJoin = x.lineCap = "round"
    const stamp = (g: CanvasRenderingContext2D, p: Part, size: number, grow = 0) => {
        g.save(); g.scale(size / 100, size / 100)
        const path = new Path2D(p.d)
        // every loop is filled on its own, so overlapping loops always add up
        if (!p.s) for (const d of p.eo ? [p.d] : p.d.split(/(?=M)/)) g.fill(new Path2D(d), p.eo ? "evenodd" : "nonzero")
        const w = p.w + grow * 2
        if (w > 0) { g.lineWidth = w; g.stroke(path) }
        g.restore()
    }
    const H = new Float32Array(N * N), mask = new Float32Array(N * N), f = new Float64Array(N * N), D = new Float32Array(N * N)
    for (const p of parts) {
        x.clearRect(0, 0, N, N); x.fillStyle = x.strokeStyle = "#000"; stamp(x, p, N)
        const px = x.getImageData(0, 0, N, N).data
        let x0 = N, x1 = -1, y0 = N, y1 = -1
        for (let i = 0; i < N * N; i++) if (px[i * 4 + 3]) { const a = i % N, b = (i / N) | 0; if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b }
        if (x1 < 0) continue
        x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(N - 1, x1 + 2); y1 = Math.min(N - 1, y1 + 2)
        for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) { const i = b * N + a, v = px[i * 4 + 3] / 255; f[i] = v <= 0 ? 0 : v >= 1 ? INF : Math.max(0, v - 0.5) ** 2 }
        edt(f, x0, y0, x1 - x0 + 1, y1 - y0 + 1, N)
        D.fill(0)
        for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) { const i = b * N + a; D[i] = Math.sqrt(Math.min(f[i], 1e6)) * U }
        // smooth the ridges in the middle, keep the outline exact
        const S = D.slice(); soften(S, N, p.m === "body" ? 5 : 2, 2)
        for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) {
            const i = b * N + a, v = px[i * 4 + 3] / 255
            if (p.m === "cut") { mask[i] *= 1 - v; H[i] *= 1 - v; continue }
            if (D[i] <= 0) { if (p.m === "body") mask[i] = Math.max(mask[i], v); continue }
            const k = Math.min(1, D[i] / 0.07), dist = D[i] + (S[i] - D[i]) * k * k * (3 - 2 * k), z = p.h * round01(dist / p.r, 2.3)
            if (p.m === "body") {
                mask[i] = Math.max(mask[i], v)
                // bodies that meet melt into each other
                const g = Math.max(0, 0.09 - Math.abs(z - H[i])) / 0.09
                H[i] = H[i] > 0.004 ? Math.max(z, H[i]) + g * g * 0.0225 * Math.min(1, Math.min(z, H[i]) * 8) : z
            } else H[i] += (p.m === "in" ? -1 : 1) * z
        }
    }
    // distance to the outline, inside and outside
    const inn = new Float64Array(N * N), out = new Float64Array(N * N)
    for (let i = 0; i < N * N; i++) { const v = mask[i]; inn[i] = v <= 0 ? 0 : v >= 1 ? INF : Math.max(0, v - 0.5) ** 2; out[i] = v >= 1 ? 0 : v <= 0 ? INF : Math.max(0, 0.5 - v) ** 2 }
    edt(inn, 0, 0, N, N, N); edt(out, 0, 0, N, N, N)
    const form = new Float32Array(N * N * 2)
    for (let i = 0; i < N * N; i++) { const d = (Math.sqrt(Math.min(inn[i], 1e6)) - Math.sqrt(Math.min(out[i], 1e6))) * U; form[i * 2] = d > 0 ? Math.max(0.02 * Math.min(1, d / 0.02), H[i]) : d; form[i * 2 + 1] = d }
    // colours: first painted a little too big, so no edge ever shows a gap
    const tint = document.createElement("canvas"), T = 512
    tint.width = tint.height = T
    const t = tint.getContext("2d")!, col = recolor || ((v: string) => v)
    t.lineJoin = t.lineCap = "round"; t.fillStyle = col(parts[0].c); t.fillRect(0, 0, T, T)
    for (const grow of [7, 3, 0]) for (const p of parts) { if (p.m === "cut" || (grow && p.m !== "body")) continue; t.fillStyle = t.strokeStyle = col(p.c); stamp(t, p, T, grow) }
    return { form, tint }
}

// ---------- flags ----------
const FLAG_SHAPES = ["waving", "round", "heart", "block"]
const waveAt = (x: number) => Math.sin((x / 100) * 7.2 + 0.5) * 3.4
/** A country flag as a jelly body. The picture is bent together with the cloth. */
function flagForm(shape: string, img: CanvasImageSource): Form {
    const top = Array.from({ length: 31 }, (_, i) => [9 + i * 2.733, 23 + waveAt(9 + i * 2.733)]), low = top.map(([x, y]) => [x, y + 54]).reverse()
    const wave = shape === "waving", d = wave ? P(...[...top, ...low].flat()) : shape === "round" ? C(50, 50, 42) : shape === "heart" ? Ht(50, 51) : R(7, 18, 86, 64, 12)
    const f = buildForm([B("#888", d, { h: wave ? 0.24 : shape === "block" ? 0.27 : 0.4, r: wave ? 0.13 : shape === "block" ? 0.18 : 0.42, w: wave ? 5 : 3 })]), t = f.tint.getContext("2d")!, k = f.tint.width / 100
    if (wave) {
        for (let i = 0; i < GRID * GRID; i++) if (f.form[i * 2 + 1] > 0) f.form[i * 2] *= 1 + 0.30 * Math.cos(((i % GRID) / GRID) * 7.2 + 0.5)
        const w = img as HTMLCanvasElement
        for (let x = 0; x < f.tint.width; x++) { const u = (x / k - 6) / 88; t.drawImage(w, Math.max(0, Math.min(w.width - 1, u * w.width)), 0, 1, w.height, x, (20 + waveAt(x / k)) * k, 1.2, 60 * k) }
        // carry the top and bottom rows on, so the rim keeps the right colour
        for (let x = 0; x < f.tint.width; x++) { const y0 = Math.floor((20.5 + waveAt(x / k)) * k), y1 = Math.floor((79 + waveAt(x / k)) * k); t.drawImage(f.tint, x, y0, 1, 1, x, 0, 1, y0); t.drawImage(f.tint, x, y1, 1, 1, x, y1, 1, f.tint.height - y1) }
    } else {
        const w = img as HTMLCanvasElement, [x, y, a, b] = shape === "block" ? [5, 16.5, 90, 67] : [-8, 6, 116, 87]
        t.drawImage(w, 0, 0, w.width, 1, x * k, 0, a * k, (y + 1) * k); t.drawImage(w, 0, w.height - 1, w.width, 1, x * k, (y + b - 1) * k, a * k, (101 - y - b) * k)
        t.drawImage(w, x * k, y * k, a * k, b * k)
    }
    return f
}

type RGB = [number, number, number]

// Reads any colour Framer can send: hex, rgb(), hsl() or a shared colour style.
function readColor(value: string, fallback: RGB): RGB {
    if (typeof document === "undefined") return fallback
    const c = document.createElement("canvas")
    c.width = c.height = 1
    const x = c.getContext("2d", { willReadFrequently: true })
    if (!x) return fallback
    let v = value || ""
    const token = v.match(/^var\((--[^,)]+)\s*(?:,\s*(.+))?\)$/)
    if (token) v = getComputedStyle(document.body).getPropertyValue(token[1]).trim() || token[2] || ""
    if (!v) return fallback
    x.fillStyle = v
    x.fillRect(0, 0, 1, 1)
    const d = x.getImageData(0, 0, 1, 1).data
    return [d[0] / 255, d[1] / 255, d[2] / 255]
}

interface JellyState {
    press: number; pressV: number; pressT: number
    pull: number[]; pullV: number[]; pullT: number[]
    grab: number[]
    dent: number[]; dentA: number; dentV: number; dentT: number
    wob: number[]; wobV: number[]
    hover: number; hoverT: number
    gloss: number; glossT: number
    stir: number[][]; stirI: number
}
const newState = (): JellyState => ({
    press: 0, pressV: 0, pressT: 0,
    pull: [0, 0], pullV: [0, 0], pullT: [0, 0],
    grab: [0, 0],
    dent: [0, 0], dentA: 0, dentV: 0, dentT: 0,
    wob: [0, 0], wobV: [0, 0],
    hover: 0, hoverT: 0,
    gloss: 1, glossT: 1,
    stir: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
    stirI: 0,
})

// One physics step. Springs overshoot, which is what makes it feel like jelly.
function stepState(s: JellyState, dt: number, stiff: number, damp: number) {
    const n = Math.max(1, Math.ceil(dt / 0.008))
    const h = dt / n
    for (let i = 0; i < n; i++) {
        s.pressV += ((s.pressT - s.press) * stiff - s.pressV * damp) * h
        s.press += s.pressV * h
        s.dentV += ((s.dentT - s.dentA) * stiff * 1.3 - s.dentV * damp * 1.2) * h
        s.dentA += s.dentV * h
        for (let k = 0; k < 2; k++) {
            s.pullV[k] += ((s.pullT[k] - s.pull[k]) * stiff - s.pullV[k] * damp) * h
            s.pull[k] += s.pullV[k] * h
            s.wobV[k] += (-s.wob[k] * stiff * 1.6 - s.wobV[k] * damp * 0.7) * h
            s.wob[k] += s.wobV[k] * h
        }
    }
    s.hover += (s.hoverT - s.hover) * Math.min(1, dt * 12)
    s.gloss += (s.glossT - s.gloss) * Math.min(1, dt * 7)
    // stirred artwork slowly flows back
    const back = Math.exp(-dt * 0.35)
    for (const a of s.stir) { a[2] *= back; a[3] *= back }
}
function isMoving(s: JellyState) {
    return (
        Math.abs(s.pressV) + Math.abs(s.pressT - s.press) + Math.abs(s.dentV) + Math.abs(s.wobV[0]) + Math.abs(s.wobV[1]) +
        Math.abs(s.pullV[0]) + Math.abs(s.pullV[1]) + Math.abs(s.pullT[0] - s.pull[0]) + Math.abs(s.pullT[1] - s.pull[1]) +
        Math.abs(s.hoverT - s.hover) + Math.abs(s.glossT - s.gloss) > 0.004
    )
}

// Soft press sound, made on the spot. Only ever starts from a real press.
let audio: AudioContext | null = null
function pop(volume: number, pitch: number, up: boolean) {
    try {
        audio = audio || new AudioContext()
        const now = audio.currentTime
        const o = audio.createOscillator()
        const g = audio.createGain()
        o.type = "sine"
        o.frequency.setValueAtTime(up ? pitch * 0.8 : pitch * 1.5, now)
        o.frequency.exponentialRampToValueAtTime(up ? pitch * 1.7 : pitch * 0.6, now + 0.09)
        g.gain.setValueAtTime(0.0001, now)
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume * 0.25), now + 0.012)
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
        o.connect(g).connect(audio.destination)
        o.start(now)
        o.stop(now + 0.18)
    } catch {}
}

// ---------- drawing kit: shapes live on a 100 x 100 board ----------
const C = (x: number, y: number, r: number) => E(x, y, r, r)
const E = (x: number, y: number, a: number, b: number) => `M${x - a} ${y}a${a} ${b} 0 1 0 ${2 * a} 0a${a} ${b} 0 1 0 ${-2 * a} 0Z`
const R = (x: number, y: number, w: number, h: number, r = 0) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`
const P = (...n: number[]) => "M" + n.reduce((a, v, i) => a + (i ? (i % 2 ? " " : "L") : "") + v, "") + "Z"
const L = (...n: number[]) => P(...n).slice(0, -1)
const spin = (n: number, f: (a: number, i: number) => string, from = -90) => Array.from({ length: n }, (_, i) => f(((from + (i * 360) / n) * Math.PI) / 180, i)).join("")
const starD = (n: number, x: number, y: number, a: number, b: number, from = -90) => P(...Array.from({ length: n * 2 }, (_, i) => { const t = ((from + (i * 180) / n) * Math.PI) / 180, r = i % 2 ? b : a; return [+(x + Math.cos(t) * r).toFixed(2), +(y + Math.sin(t) * r).toFixed(2)] }).flat())
// a petal or leaf from one point to another, w is how wide it gets
const leafD = (x: number, y: number, x2: number, y2: number, w: number) => { const dx = x2 - x, dy = y2 - y, l = Math.hypot(dx, dy), nx = (-dy / l) * w, ny = (dx / l) * w; return `M${x} ${y}C${x + dx * 0.25 + nx} ${y + dy * 0.25 + ny} ${x + dx * 0.8 + nx} ${y + dy * 0.8 + ny} ${x2} ${y2}C${x + dx * 0.8 - nx} ${y + dy * 0.8 - ny} ${x + dx * 0.25 - nx} ${y + dy * 0.25 - ny} ${x} ${y}Z` }
// an ellipse turned by an angle in degrees
const T = (x: number, y: number, a: number, b: number, deg: number) => { const t = (deg * Math.PI) / 180, cx = Math.cos(t) * a, cy = Math.sin(t) * a; return `M${x - cx} ${y - cy}A${a} ${b} ${deg} 1 0 ${x + cx} ${y + cy}A${a} ${b} ${deg} 1 0 ${x - cx} ${y - cy}Z` }
const polar = (x: number, y: number, r: number, a: number): [number, number] => [x + Math.cos(a) * r, y + Math.sin(a) * r]
type O = { w?: number; h?: number; r?: number; eo?: boolean }
const part = (m: Part["m"], s: boolean, h: number, r: number, w = 0) => (c: string, d: string, o: O = {}): Part => ({ d, c, m, s, w: o.w ?? w, h: o.h ?? h, r: o.r ?? r, eo: !!o.eo })
const B = part("body", false, 0.36, 0.3) // body
const BL = part("body", true, 0.3, 0.2, 10) // body made from a line
const U = part("up", false, 0.09, 0.09) // raised detail
const UL = part("up", true, 0.07, 0.06, 4) // raised line
const I = part("in", false, 0.1, 0.1) // pressed in detail
const IL = part("in", true, 0.08, 0.06, 3) // pressed in line
const X = (d: string, o: O = {}): Part => ({ d, c: "", m: "cut", s: false, w: o.w || 0, h: 0, r: 1, eo: false }) // hole
const blue = "#2F5BFF", sky = "#56B4FF", navy = "#1C2C73", red = "#F2334A", coral = "#FF6A52", pink = "#FF6FAE", blush = "#FFB3CF", orange = "#FF8A1F", yellow = "#FFC21F", lemon = "#FFE14A", green = "#22B45F", lime = "#8ED43B", forest = "#157A45", mint = "#3FD6B0", violet = "#7A55FF", lilac = "#B79BFF", white = "#F3F6FB", silver = "#B9C4D6", ink = "#222838", brown = "#8C4A22", tan = "#D9934E", cream = "#FFE3B5"

// ---------- the library: name: [group, parts] ----------
const SHAPES: Record<string, [string, () => Part[]]> = {
// ===== Essentials
Star: ["Essentials", () => [B(yellow, starD(5, 50, 53, 38, 20), { w: 12 })]],
Heart: ["Essentials", () => [B(red, "M50 85C22 66 9 51 9 33C9 20 19 11 30 11C39 11 46 16 50 23C54 16 61 11 70 11C81 11 91 20 91 33C91 51 78 66 50 85Z", { w: 3 })]],
Mail: ["Essentials", () => [B(blue, R(8, 20, 84, 60, 13)), U(sky, "M14 24L44 51Q50 56 56 51L86 24Q82 20 78 20H22Q18 20 14 24Z", { h: 0.11 })]],
Bell: ["Essentials", () => [B(orange, C(50, 82, 9)), B(yellow, "M50 10C32 10 24 24 24 40C24 56 20 62 13 68Q11 75 18 75H82Q89 75 87 68C80 62 76 56 76 40C76 24 68 10 50 10Z")]],
Home: ["Essentials", () => [B(cream, R(19, 42, 62, 46, 8)), B(coral, P(50, 15, 86, 46, 14, 46), { w: 13, h: 0.42 }), U(blue, "M40 88V66Q40 58 50 58Q60 58 60 66V88Z"), U(yellow, C(56, 74, 2))]],
Search: ["Essentials", () => [BL(violet, L(66, 66, 85, 85), { w: 15 }), B(sky, C(42, 42, 27), { h: 0.16 }), BL(violet, C(42, 42, 28), { w: 12, h: 0.34 })]],
Gear: ["Essentials", () => [B(silver, spin(8, (a) => L(...polar(50, 50, 20, a), ...polar(50, 50, 34, a))) + C(50, 50, 22), { w: 14, h: 0.3 }), X(C(50, 50, 11))]],
Lock: ["Essentials", () => [BL(silver, "M30 48V34Q30 14 50 14Q70 14 70 34V48", { w: 11 }), B(yellow, R(18, 44, 64, 46, 13)), I(brown, "M50 57a7 7 0 0 1 4 12.5L56 79H44L46 69.5A7 7 0 0 1 50 57Z", { h: 0.14 })]],
Key: ["Essentials", () => [BL(yellow, L(50, 50, 86, 86, 86, 86) + L(68, 68, 78, 58) + L(80, 80, 89, 71), { w: 11 }), B(yellow, C(34, 34, 24)), X(C(29, 29, 8))]],
Camera: ["Essentials", () => [B(ink, R(30, 15, 40, 24, 9)), B(ink, R(8, 25, 84, 58, 14)), U(coral, R(74, 33, 11, 7, 3.5)), U(silver, C(50, 54, 22), { h: 0.14, r: 0.1 }), I(navy, C(50, 54, 15.5), { h: 0.1 }), U(sky, C(50, 54, 10), { h: 0.12, r: 0.15 })]],
Phone: ["Essentials", () => [B(ink, R(26, 6, 48, 88, 12), { h: 0.28 }), U(sky, R(31, 12, 38, 76, 7), { h: 0.05 }), U(ink, R(42, 15.5, 16, 5, 2.5), { h: 0.03 }), UL(white, L(43, 82, 57, 82), { w: 2.5, h: 0.03 })]],
Call: ["Essentials", () => [B(green, "M27 12L38 14Q42 15 43 19L45 31Q46 35 43 38L37 43Q44 57 57 64L62 58Q65 55 69 56L81 59Q86 60 86 65V75Q85 87 73 87C38 86 13 57 14 26Q15 13 27 12Z", { w: 4 })]],
Chat: ["Essentials", () => [B(blue, R(8, 14, 84, 58, 24)), B(blue, P(26, 62, 50, 66, 24, 86), { w: 7 }), U(white, C(31, 43, 6)), U(white, C(50, 43, 6)), U(white, C(69, 43, 6))]],
User: ["Essentials", () => [B(violet, "M12 88C12 66 28 56 50 56C72 56 88 66 88 88Q88 91 84 91H16Q12 91 12 88Z"), B(lilac, C(50, 31, 21))]],
Bookmark: ["Essentials", () => [B(coral, P(28, 15, 72, 15, 72, 84, 50, 67, 28, 84), { w: 13 }), U(cream, starD(5, 50, 42, 10, 5), { w: 4 })]],
Calendar: ["Essentials", () => [B(white, R(10, 16, 80, 74, 14)), U(red, "M10 38V30Q10 16 24 16H76Q90 16 90 30V38Z", { h: 0.08 }), BL(silver, L(31, 11, 31, 23) + L(69, 11, 69, 23), { w: 8, h: 0.5 }), U(silver, [28, 50, 72].flatMap((x) => [52, 70].filter((y) => !(x === 72 && y === 70)).map((y) => R(x - 6, y - 5, 12, 11, 4))).join("")), U(blue, R(66, 65, 12, 11, 4))]],
Clock: ["Essentials", () => [B(blue, C(50, 50, 42)), U(white, C(50, 50, 32), { h: 0.05 }), UL(ink, L(50, 30, 50, 50, 64, 58), { w: 6 }), U(silver, spin(4, (a) => C(...polar(50, 50, 27, a), 2.2)), { h: 0.04 })]],
Cart: ["Essentials", () => [BL(silver, "M9 18H17Q21 18 22 22L31 62H78", { w: 8 }), B(coral, "M26 30H86Q91 30 90 35L84 54Q83 58 78 58H33Z", { w: 3 }), IL(red, "M44 37V51M58 37V51M72 37V51", { w: 3 }), B(ink, C(39, 80, 9)), B(ink, C(73, 80, 9)), U(silver, C(39, 80, 3.5)), U(silver, C(73, 80, 3.5))]],
Bag: ["Essentials", () => [BL(brown, "M35 36V27Q35 12 50 12Q65 12 65 27V36", { w: 7 }), B(orange, "M22 30H78Q83 30 84 35L89 82Q89 91 80 91H20Q11 91 11 82L16 35Q17 30 22 30Z"), IL(brown, "M16 44H84", { w: 3, h: 0.05 }), U(cream, R(39, 55, 22, 20, 6))]],
Gift: ["Essentials", () => [B(blue, R(15, 44, 70, 46, 9)), B(sky, R(9, 30, 82, 21, 7), { h: 0.44 }), U(yellow, R(43, 30, 14, 60, 2)), BL(yellow, "M50 29C42 8 22 8 24 20Q26 29 50 29C58 8 78 8 76 20Q74 29 50 29Z", { w: 7 })]],
Trash: ["Essentials", () => [B(silver, "M21 32H79L74 82Q73 92 63 92H37Q27 92 26 82Z"), BL(silver, "M39 20Q39 10 50 10Q61 10 61 20", { w: 6 }), B(red, R(12, 18, 76, 14, 7), { h: 0.44 }), IL(ink, "M39 44L41 80M50 44V80M61 44L59 80", { w: 4, h: 0.06 })]],
Folder: ["Essentials", () => [B(orange, "M9 30Q9 18 21 18H36Q41 18 44 22L48 27H79Q91 27 91 39V60H9Z"), B(yellow, R(9, 37, 82, 46, 12), { h: 0.44 })]],
Paperclip: ["Essentials", () => [BL(violet, "M68 34V66Q68 86 49 86Q30 86 30 66V30Q30 13 45 13Q59 13 59 30V62Q59 70 50 70Q42 70 42 62V36", { w: 7.5 })]],
Pin: ["Essentials", () => [B(red, "M50 93C28 66 18 54 18 38A32 31 0 0 1 82 38C82 54 72 66 50 93Z"), U(white, C(50, 38, 12), { h: 0.12 })]],
Cursor: ["Essentials", () => [B(ink, P(25, 16, 79, 55, 54, 59, 66, 82, 56, 87, 44, 63, 25, 78), { w: 9 })]],
Eye: ["Essentials", () => [B(white, "M5 50Q25 20 50 20Q75 20 95 50Q75 80 50 80Q25 80 5 50Z"), U(blue, C(50, 50, 21), { h: 0.1 }), U(ink, C(50, 50, 10.5), { h: 0.06 }), U(white, C(57, 43, 4), { h: 0.05 })]],
Shield: ["Essentials", () => [B(blue, "M50 9Q66 21 86 22C88 58 76 80 50 92C24 80 12 58 14 22Q34 21 50 9Z", { w: 2 }), UL(white, L(34, 50, 46, 62, 67, 38), { w: 9, h: 0.1 })]],
Flag: ["Essentials", () => [B(coral, "M24 15Q38 7 52 14T82 15Q86 15 86 19L79 34L86 49Q86 54 81 53Q66 48 52 53T24 55Z", { w: 3 }), BL(silver, L(22, 13, 22, 89), { w: 9 })]],
Tag: ["Essentials", () => [B(green, P(17, 17, 50, 17, 84, 51, 51, 84, 17, 50), { w: 15 }), X(C(32, 32, 6.5)), UL(white, L(49, 62, 62, 49), { w: 5 })]],
// ===== Actions
Play: ["Actions", () => [B(green, P(30, 20, 78, 50, 30, 80), { w: 22 })]],
Pause: ["Actions", () => [B(orange, R(18, 14, 25, 72, 11)), B(orange, R(57, 14, 25, 72, 11))]],
Plus: ["Actions", () => [BL(blue, L(50, 20, 50, 80) + L(20, 50, 80, 50), { w: 25, h: 0.36, r: 0.26 })]],
Check: ["Actions", () => [BL(green, L(19, 53, 41, 74, 81, 28), { w: 22, h: 0.36, r: 0.24 })]],
Close: ["Actions", () => [BL(red, L(25, 25, 75, 75) + L(75, 25, 25, 75), { w: 23, h: 0.36, r: 0.24 })]],
Arrow: ["Actions", () => [BL(violet, L(18, 50, 80, 50) + L(56, 24, 82, 50, 56, 76), { w: 19, h: 0.34, r: 0.22 })]],
Download: ["Actions", () => [BL(sky, L(50, 16, 50, 56) + L(32, 41, 50, 59, 68, 41), { w: 15, r: 0.16 }), BL(blue, "M17 66V74Q17 84 27 84H73Q83 84 83 74V66", { w: 13 })]],
Upload: ["Actions", () => [BL(coral, L(50, 20, 50, 62) + L(32, 36, 50, 18, 68, 36), { w: 15, r: 0.16 }), BL(red, "M17 66V74Q17 84 27 84H73Q83 84 83 74V66", { w: 13 })]],
Refresh: ["Actions", () => [BL(mint, "M78 38A32 32 0 1 0 82 56", { w: 14 }), B(mint, P(84, 17, 86, 43, 61, 38), { w: 9 })]],
Share: ["Actions", () => [BL(lilac, L(74, 22, 27, 50, 74, 78), { w: 9 }), B(violet, C(74, 22, 15)), B(violet, C(26, 50, 15)), B(violet, C(74, 78, 15))]],
Link: ["Actions", () => [BL(blue, "M44 62L37 69A15.5 15.5 0 0 1 15 47L30 32A15.5 15.5 0 0 1 52 32", { w: 12 }), BL(sky, "M56 38L63 31A15.5 15.5 0 0 1 85 53L70 68A15.5 15.5 0 0 1 48 68", { w: 12 })]],
Pencil: ["Actions", () => [B(cream, P(22, 62, 38, 78, 14, 86), { w: 4 }), B(yellow, P(61, 23, 77, 39, 38, 78, 22, 62), { w: 4 }), U(orange, P(66, 28, 72, 34, 33, 73, 27, 67), { h: 0.05 }), B(silver, P(67, 17, 83, 33, 77, 39, 61, 23), { w: 3, h: 0.38 }), B(pink, P(72, 12, 88, 28, 83, 33, 67, 17), { w: 6 }), U(ink, P(13, 87, 19.5, 84.5, 15.5, 80.5), { w: 2 })]],
Like: ["Actions", () => [B(blue, R(9, 42, 19, 46, 7)), B(sky, "M33 45L46 16Q49 9 56 12Q63 15 61 25L58 38H82Q92 39 90 49L84 78Q82 88 72 88H42Q33 88 33 79Z", { w: 2 })]],
Power: ["Actions", () => [BL(red, "M31 26A32 32 0 1 0 69 26", { w: 14 }), BL(red, L(50, 13, 50, 46), { w: 14 })]],
Send: ["Actions", () => [B(sky, P(88, 12, 64, 84, 42, 58), { w: 7 }), B(blue, P(88, 12, 12, 42, 42, 58), { w: 7, h: 0.42 })]],
Sliders: ["Actions", () => [BL(silver, L(14, 25, 86, 25) + L(14, 50, 86, 50) + L(14, 75, 86, 75), { w: 8, h: 0.2 }), B(blue, C(66, 25, 11)), B(coral, C(33, 50, 11)), B(green, C(58, 75, 11))]],
Toggle: ["Actions", () => [B(green, R(6, 26, 88, 48, 24), { h: 0.28 }), U(white, C(69, 50, 18), { h: 0.24, r: 0.24 })]],
// ===== Nature
Flower: ["Nature", () => [B(pink, spin(6, (a) => C(...polar(50, 50, 24, a), 17)), { h: 0.3 }), B(yellow, C(50, 50, 14), { h: 0.46 })]],
Daisy: ["Nature", () => [B(white, spin(10, (a) => T(...polar(50, 50, 28, a), 16, 9, (a * 180) / Math.PI)), { h: 0.28 }), B(yellow, C(50, 50, 16), { h: 0.44 })]],
Tulip: ["Nature", () => [BL(forest, L(50, 50, 50, 90), { w: 7 }), B(green, leafD(50, 90, 20, 54, 11)), B(green, leafD(50, 90, 80, 54, -11)), B(pink, "M27 17Q38 20 42 30Q45 15 50 9Q55 15 58 30Q62 20 73 17C78 42 70 58 50 58C30 58 22 42 27 17Z", { w: 3 }), U(red, "M50 12C60 26 62 46 50 57C38 46 40 26 50 12Z", { h: 0.1 })]],
Sunflower: ["Nature", () => [B(yellow, spin(14, (a) => leafD(...polar(50, 50, 14, a), ...polar(50, 50, 44, a), 8)), { w: 2, h: 0.24 }), B(brown, C(50, 50, 20), { h: 0.4 }), I(ink, spin(8, (a) => C(...polar(50, 50, 12.5, a), 2)) + spin(4, (a) => C(...polar(50, 50, 5.5, a), 2)), { h: 0.05 })]],
Rose: ["Nature", () => [BL(forest, L(50, 52, 50, 91), { w: 6 }), B(green, leafD(50, 82, 24, 62, 9)), B(green, leafD(50, 74, 76, 56, -9)), B(red, C(50, 34, 25)), IL("#B3122E", "M50 34Q54 30 50 27Q43 26 42 34Q42 43 51 43Q62 42 61 31Q58 19 47 19Q34 21 33 35Q35 50 50 52", { w: 2.8, h: 0.07 })]],
Leaf: ["Nature", () => [B(green, "M14 86C8 40 34 12 88 12C90 64 62 92 24 78Z", { w: 3 }), IL(forest, "M17 84Q40 56 68 34M37 62L36 44M50 50L51 32M44 57L62 58", { w: 2.6 })]],
Clover: ["Nature", () => [BL(forest, "M50 50Q52 76 64 91", { w: 6 }), B(green, spin(4, (a) => C(...polar(50, 44, 27, a + 0.3), 10.5) + C(...polar(50, 44, 27, a - 0.3), 10.5) + C(...polar(50, 44, 15, a), 9.5), -45) + C(50, 44, 7))]],
Tree: ["Nature", () => [B(brown, R(43, 58, 14, 34, 5)), B(green, C(50, 29, 22) + C(30, 46, 20) + C(70, 46, 20) + C(50, 50, 18)), U(lime, C(40, 30, 4) + C(64, 40, 4) + C(32, 50, 4) + C(54, 56, 4), { h: 0.07 })]],
Pine: ["Nature", () => [B(brown, R(44, 74, 12, 19, 4)), B(forest, P(50, 46, 78, 76, 22, 76), { w: 8, h: 0.3 }), B(green, P(50, 27, 73, 54, 27, 54), { w: 8, h: 0.37 }), B(lime, P(50, 11, 67, 32, 33, 32), { w: 8, h: 0.42 })]],
Cactus: ["Nature", () => [BL(green, "M28 34V46Q28 54 36 54H46M73 26V38Q73 46 65 46H54", { w: 13 }), B(green, R(38, 8, 24, 66, 12)), IL(forest, "M46 20V62M54 20V62", { w: 1.8, h: 0.05 }), B(coral, P(29, 68, 71, 68, 66, 91, 34, 91), { w: 6 }), U(orange, R(25, 64, 50, 10, 4))]],
Mushroom: ["Nature", () => [B(cream, "M37 50H63L66 82Q66 91 50 91Q34 91 34 82Z"), B(red, "M8 52C8 26 26 10 50 10C74 10 92 26 92 52Q92 60 82 60H18Q8 60 8 52Z", { h: 0.44 }), U(white, C(33, 32, 7) + C(60, 26, 6) + E(74, 45, 6.5, 5.5) + E(48, 48, 5, 4), { h: 0.06 })]],
Sun: ["Nature", () => [BL(orange, spin(8, (a) => L(...polar(50, 50, 35, a), ...polar(50, 50, 41, a))), { w: 10 }), B(yellow, C(50, 50, 24), { h: 0.4 })]],
Moon: ["Nature", () => [B(lemon, "M64 12A40 40 0 1 0 88 62A33 33 0 0 1 64 12Z", { w: 3 })]],
Cloud: ["Nature", () => [B(white, C(29, 58, 20) + C(51, 42, 25) + C(74, 58, 18) + R(20, 54, 64, 24, 12))]],
Rain: ["Nature", () => [B(blue, [30, 50, 70].map((x, i) => `M${x} ${i === 1 ? 72 : 67}q7 9 7 14a7 7 0 0 1-14 0q0-5 7-14Z`).join("")), B(silver, C(31, 42, 18) + C(51, 30, 21) + C(72, 43, 16) + R(21, 40, 60, 20, 10))]],
Lightning: ["Nature", () => [B(yellow, P(58, 12, 23, 54, 45, 54, 39, 88, 77, 42, 54, 42), { w: 9 })]],
Snowflake: ["Nature", () => [BL(sky, spin(6, (a) => { const p = (r: number, d = 0) => polar(50, 50, r, a + d); const m = p(26), e1 = polar(m[0], m[1], 14, a + 0.9), e2 = polar(m[0], m[1], 14, a - 0.9); return L(50, 50, ...p(40)) + L(...e1, ...m, ...e2) }), { w: 8 })]],
Drop: ["Nature", () => [B(sky, "M50 8C66 30 81 45 81 62A31 31 0 0 1 19 62C19 45 34 30 50 8Z")]],
Flame: ["Nature", () => [B(coral, "M52 7C56 25 80 36 80 62C80 80 67 92 50 92C33 92 20 80 20 63C20 50 27 44 31 33Q38 38 39 45Q50 30 52 7Z", { w: 2 }), U(yellow, "M51 47C55 56 65 61 65 73C65 82 58 88 50 88C42 88 35 82 35 73C35 66 40 64 42 58Q46 60 46 63Q51 56 51 47Z", { h: 0.1 })]],
Mountain: ["Nature", () => [B(lilac, P(70, 36, 90, 79, 48, 79), { w: 9, h: 0.24 }), B(violet, P(40, 21, 72, 79, 10, 79), { w: 9 }), U(white, "M40 17Q36 17 34 21L25 37L33 43L40 37L48 43L55 37L46 21Q44 17 40 17Z", { h: 0.07 })]],
Wave: ["Nature", () => [B(blue, "M7 78C18 76 20 40 46 25C66 14 88 24 90 42C82 34 68 34 64 46C60 60 72 70 93 70V80Q93 87 86 87H14Q7 87 7 80Z"), U(sky, "M24 70C32 56 36 42 50 34C44 48 46 64 60 74C46 78 32 76 24 70Z", { h: 0.07 }), B(white, C(88, 41, 6) + C(80, 33, 6) + C(70, 27, 5), { h: 0.38 })]],
Rainbow: ["Nature", () => [BL(red, "M14 72A36 36 0 0 1 86 72", { w: 12, h: 0.34 }), BL(yellow, "M25 72A25 25 0 0 1 75 72", { w: 12, h: 0.34 }), BL(blue, "M36 72A14 14 0 0 1 64 72", { w: 12, h: 0.34 }), B(white, C(17, 76, 10) + C(31, 77, 11) + C(24, 69, 9), { h: 0.44 }), B(white, C(69, 77, 11) + C(83, 76, 10) + C(76, 69, 9), { h: 0.44 })]],
Earth: ["Nature", () => [B(blue, C(50, 50, 42)), U(green, "M22 26Q36 12 50 14Q56 20 48 26Q50 34 40 36Q38 46 28 46Q16 44 14 38ZM58 44Q70 36 82 42Q88 52 82 64Q74 80 66 76Q66 66 58 62Q50 52 58 44ZM30 62Q42 62 44 72Q40 84 34 82Q26 74 30 62Z", { h: 0.07 })]],
Shell: ["Nature", () => [B(blush, "M50 90L36 84Q34 78 38 75C18 68 8 52 12 36Q20 32 24 26Q32 24 37 18Q45 18 50 13Q55 18 63 18Q68 24 76 26Q80 32 88 36C92 52 82 68 62 75Q66 78 64 84Z", { w: 2 }), IL(coral, "M50 74V24M44 73L31 31M56 73L69 31M39 70L20 43M61 70L80 43", { w: 3 })]],
// ===== Animals
Fish: ["Animals", () => [B(orange, "M70 50L90 31Q95 50 90 69Z", { w: 5, h: 0.22 }), B(coral, "M44 30Q52 14 64 18Q62 28 62 36Z", { w: 4, h: 0.2 }), B(coral, E(42, 50, 35, 26)), UL(cream, "M52 30Q59 50 52 70M64 36Q69 50 64 64", { w: 5 }), U(white, C(25, 45, 6)), U(ink, C(24, 45, 3.2))]],
Butterfly: ["Animals", () => [B(violet, "M50 48C44 22 26 10 13 15C3 21 10 48 48 54ZM50 48C56 22 74 10 87 15C97 21 90 48 52 54Z", { w: 3, h: 0.24 }), B(pink, "M48 52C30 52 16 62 22 78C30 92 46 78 50 58ZM52 52C70 52 84 62 78 78C70 92 54 78 50 58Z", { w: 3, h: 0.22 }), U(lilac, T(27, 29, 9, 6, 45) + T(73, 29, 9, 6, 135)), U(blush, C(33, 73, 5) + C(67, 73, 5)), BL(ink, "M49 30Q46 18 39 14M51 30Q54 18 61 14", { w: 2.8 }), B(ink, R(45.5, 27, 9, 54, 4.5), { h: 0.38 })]],
Bird: ["Animals", () => [B(orange, P(80, 34, 93, 40, 80, 45), { w: 4 }), B(blue, "M8 42Q24 46 34 40Q46 18 66 18C80 18 86 30 84 42C82 68 64 80 46 80C26 80 16 66 8 42Z", { w: 3 }), U(sky, "M32 48Q52 42 62 52Q56 68 40 68Q32 62 32 48Z", { h: 0.12 }), U(ink, C(71, 33, 3.6)), BL(orange, L(46, 80, 46, 90) + L(58, 78, 58, 89), { w: 4 })]],
Cat: ["Animals", () => [B(orange, P(18, 16, 40, 26, 20, 46) + P(82, 16, 60, 26, 80, 46), { w: 8 }), B(orange, E(50, 55, 39, 34)), U(cream, E(50, 66, 15, 11), { h: 0.08 }), U(ink, E(33, 51, 4, 5) + E(67, 51, 4, 5)), U(pink, P(46.5, 61, 53.5, 61, 50, 65), { w: 2.5 }), IL(brown, "M50 11M50 24V34M41 26V33M59 26V33", { w: 3.5 })]],
Dog: ["Animals", () => [B(tan, E(50, 52, 35, 37)), U(cream, E(50, 69, 19, 15), { h: 0.12 }), B(brown, "M20 20Q6 24 8 50Q10 66 20 62Q28 52 32 24Q28 18 20 20ZM80 20Q94 24 92 50Q90 66 80 62Q72 52 68 24Q72 18 80 20Z", { h: 0.44 }), U(ink, C(38, 47, 4.2) + C(62, 47, 4.2)), U(ink, E(50, 62, 6.5, 4.5)), IL(brown, "M50 67V73M43 75Q50 79 57 75", { w: 2.5 })]],
Rabbit: ["Animals", () => [B(white, T(36, 27, 21, 9, 82) + T(64, 27, 21, 9, 98)), U(blush, T(36, 27, 14, 4, 82) + T(64, 27, 14, 4, 98), { h: 0.05 }), B(white, E(50, 64, 33, 28)), U(ink, E(37, 60, 3.6, 4.6) + E(63, 60, 3.6, 4.6)), U(pink, E(50, 69, 4, 3)), U(blush, E(28, 71, 5, 3.5) + E(72, 71, 5, 3.5), { h: 0.03 })]],
Whale: ["Animals", () => [B(blue, "M6 56C6 34 24 24 44 26C64 28 70 48 82 46Q76 34 74 26Q84 26 88 32Q92 24 98 24Q98 42 91 50C90 74 70 84 46 84C22 84 6 76 6 56Z"), U(white, "M9 64C18 74 40 74 58 66Q62 76 54 82C34 86 14 82 9 64Z", { h: 0.05 }), U(ink, C(24, 54, 3.6)), BL(sky, "M40 22Q40 14 32 11M40 22Q40 14 48 11", { w: 5 })]],
Turtle: ["Animals", () => [B(lime, E(88, 48, 9.5, 8.5)), BL(lime, L(74, 60, 86, 52), { w: 9 }), B(lime, T(26, 76, 11, 7, 110) + T(66, 76, 11, 7, 70)), B(lime, P(12, 66, 5, 70, 14, 72), { w: 4 }), B(forest, "M10 66C10 38 26 24 46 24C66 24 82 38 82 66Q82 71 76 71H16Q10 71 10 66Z", { h: 0.42 }), U(green, P(46, 34, 57, 42, 53, 55, 39, 55, 35, 42) + P(25, 44, 29, 56, 21, 62) + P(67, 44, 63, 56, 71, 62), { w: 5, h: 0.08 }), U(ink, C(91, 46, 2.2))]],
Snail: ["Animals", () => [B(cream, "M8 80Q8 74 16 74H62Q72 70 72 52Q72 42 82 42Q92 42 91 56Q90 86 62 87H14Q8 86 8 80Z"), BL(cream, L(78, 46, 74, 30) + L(86, 46, 90, 31), { w: 4 }), B(coral, C(40, 50, 29), { h: 0.44 }), IL(red, "M40 50Q46 46 42 41Q33 38 30 48Q30 62 44 61Q56 58 54 44Q48 29 34 32", { w: 3.6 }), U(ink, C(74, 30, 3) + C(90, 31, 3))]],
Bee: ["Animals", () => [B(sky, T(36, 27, 17, 11, 60) + T(60, 25, 17, 11, 115), { h: 0.2 }), B(ink, P(8, 58, 18, 53, 18, 63), { w: 3 }), B(yellow, E(50, 58, 36, 24)), U(ink, "M34 37Q30 58 34 79L43 81.5Q39 58 43 34.5ZM54 34Q51 58 54 82L63 80Q61 58 63 36Z", { h: 0.05 }), U(ink, C(75, 53, 3.4)), BL(ink, "M76 38Q80 28 87 27", { w: 3 })]],
Ladybug: ["Animals", () => [B(ink, C(50, 24, 16)), BL(ink, "M43 12Q40 6 34 6M57 12Q60 6 66 6", { w: 3 }), B(red, E(50, 56, 37, 35), { h: 0.42 }), IL(ink, L(50, 24, 50, 88), { w: 3 }), U(ink, C(33, 46, 6) + C(67, 46, 6) + C(30, 66, 5) + C(70, 66, 5) + C(42, 78, 4) + C(58, 78, 4), { h: 0.04 }), U(white, C(43, 19, 2.6) + C(57, 19, 2.6))]],
Octopus: ["Animals", () => [BL(violet, "M28 52Q28 72 14 74M40 58Q42 80 30 88M60 58Q58 80 70 88M72 52Q72 72 86 74", { w: 11 }), B(violet, "M50 9C72 9 82 24 80 42C78 58 68 66 50 66C32 66 22 58 20 42C18 24 28 9 50 9Z"), U(white, C(39, 42, 6.5) + C(61, 42, 6.5)), U(ink, C(40, 43, 3.3) + C(60, 43, 3.3)), U(lilac, C(36, 22, 3.5) + C(47, 17, 2.5), { h: 0.05 })]],
Duck: ["Animals", () => [B(orange, E(85, 35, 10, 5.5)), B(yellow, "M10 52Q20 58 32 52Q42 48 46 42C40 24 50 11 64 11C78 11 86 22 82 36C80 42 80 46 82 54C84 76 68 87 46 87C22 87 10 74 10 52Z"), U(orange, "M28 62Q46 56 58 62Q54 76 40 76Q30 74 28 62Z", { h: 0.1 }), U(ink, C(68, 27, 3.4))]],
Paw: ["Animals", () => [B(tan, "M50 46C64 46 78 62 76 75C74 87 62 85 50 82C38 85 26 87 24 75C22 62 36 46 50 46Z"), B(tan, T(17, 44, 11, 8.5, 65) + T(37, 23, 13, 9.5, 80) + T(63, 23, 13, 9.5, 100) + T(83, 44, 11, 8.5, 115))]],
Penguin: ["Animals", () => [B(orange, E(37, 90, 10, 5) + E(63, 90, 10, 5)), B(ink, T(18, 55, 20, 7, 108) + T(82, 55, 20, 7, 72)), B(ink, "M50 7C70 7 77 22 77 42C84 74 72 90 50 90C28 90 16 74 23 42C23 22 30 7 50 7Z"), U(white, "M50 30Q58 20 65 28Q68 38 66 46C72 72 64 84 50 84C36 84 28 72 34 46Q32 38 35 28Q42 20 50 30Z", { h: 0.06 }), U(ink, C(41, 33, 2.8) + C(59, 33, 2.8)), U(orange, P(45, 39, 55, 39, 50, 45), { w: 3, h: 0.12 })]],
// ===== Food
Apple: ["Food", () => [BL(brown, "M50 30Q50 16 56 10", { w: 5 }), B(green, leafD(54, 23, 78, 10, 8)), B(red, "M50 28C58 21 88 20 87 50C86 74 72 91 60 91Q54 91 50 88Q46 91 40 91C28 91 14 74 13 50C12 20 42 21 50 28Z")]],
Cherry: ["Food", () => [BL(green, "M30 60Q36 30 60 12M70 64Q72 34 60 12", { w: 5 }), B(green, leafD(60, 13, 88, 24, -9)), B(red, C(29, 69, 20)), B(red, C(70, 73, 19))]],
Strawberry: ["Food", () => [B(red, "M50 24C70 18 88 28 85 46C80 70 62 92 50 92C38 92 20 70 15 46C12 28 30 18 50 24Z"), U(lemon, [[34, 42], [50, 46], [66, 42], [28, 56], [42, 60], [58, 60], [72, 56], [50, 74], [38, 74], [62, 74]].map(([x, y]) => E(x, y, 1.8, 2.8)).join(""), { h: 0.04 }), B(green, spin(5, (a) => leafD(50, 22, ...polar(50, 24, 25, a), 6), 18) + C(50, 22, 7), { w: 2, h: 0.42 }), BL(green, L(50, 20, 50, 9), { w: 5 })]],
Banana: ["Food", () => [B(yellow, "M26 12Q34 10 36 17C38 46 56 62 86 62Q93 64 90 71C76 90 44 88 28 66C16 48 18 28 26 12Z", { w: 2 }), IL(orange, "M29 22C30 50 50 72 82 69", { w: 2.6 }), U(brown, C(28, 13, 5) + C(89, 66, 4))]],
Orange: ["Food", () => [B(orange, C(50, 50, 42)), U(cream, C(50, 50, 35), { h: 0.04 }), U(orange, spin(8, (a) => P(...polar(50, 50, 9, a), ...polar(50, 50, 28, a - 0.26), ...polar(50, 50, 30, a), ...polar(50, 50, 28, a + 0.26))), { w: 4, h: 0.1 })]],
Melon: ["Food", () => [B(green, "M6 34Q6 28 12 28H88Q94 28 94 34C92 62 74 84 50 84C26 84 8 62 6 34Z"), U(white, "M12 28H88Q88 32 88 36C85 60 70 78 50 78C30 78 15 60 12 36Z", { h: 0.03 }), U(red, "M16 28H84Q84 33 83 36C80 58 67 73 50 73C33 73 20 58 17 36Z", { h: 0.07 }), I(ink, [[34, 40], [50, 42], [66, 40], [42, 55], [58, 55]].map(([x, y]) => E(x, y, 2.3, 3.8)).join(""), { h: 0.05 })]],
Grapes: ["Food", () => [BL(brown, "M50 26Q50 14 58 9", { w: 5 }), B(green, leafD(50, 22, 22, 11, -9)), ...[[28, 36], [50, 34], [72, 36], [39, 53], [61, 53], [50, 70]].map(([x, y], i) => B(i % 2 ? violet : "#8A63FF", C(x, y, 13.5), { h: 0.34 + i * 0.01 })), B(violet, C(50, 84, 8))]],
Lemon: ["Food", () => [B(green, leafD(63, 24, 84, 9, 8)), B(lemon, "M88 14Q92 22 84 30C90 56 70 84 42 84Q30 90 18 90Q8 90 12 80Q14 70 18 58C18 32 44 14 70 18Q80 8 88 14Z")]],
Pear: ["Food", () => [BL(brown, "M50 22Q50 12 56 7", { w: 5 }), B(green, leafD(53, 18, 76, 11, 7)), B(lime, "M50 16C64 16 64 32 69 44C76 54 82 60 80 72C78 86 66 92 50 92C34 92 22 86 20 72C18 60 24 54 31 44C36 32 36 16 50 16Z")]],
Avocado: ["Food", () => [B(forest, "M50 8C64 8 68 26 74 40C82 54 85 60 82 72C78 87 65 93 50 93C35 93 22 87 18 72C15 60 18 54 26 40C32 26 36 8 50 8Z"), U("#D8F08A", "M50 15C60 15 63 30 68 43C75 56 78 61 75 71C72 82 62 87 50 87C38 87 28 82 25 71C22 61 25 56 32 43C37 30 40 15 50 15Z", { h: 0.05 }), U(brown, C(50, 64, 15), { h: 0.2, r: 0.26 })]],
Pineapple: ["Food", () => [B(green, leafD(50, 38, 50, 5, 7) + leafD(48, 38, 31, 12, -6) + leafD(52, 38, 69, 12, 6) + leafD(48, 40, 21, 26, -5) + leafD(52, 40, 79, 26, 5), { w: 2 }), B(yellow, E(50, 63, 26, 30)), IL(orange, "M30 50L62 88M44 37L74 72M70 50L38 88M56 37L26 72", { w: 2.6, h: 0.06 })]],
Carrot: ["Food", () => [B(green, leafD(68, 34, 88, 8, 6) + leafD(66, 32, 66, 7, 6) + leafD(70, 36, 94, 30, 6), { w: 3 }), B(orange, "M50 30Q62 22 71 31Q80 40 71 52C54 72 34 84 15 90Q8 90 11 83C18 64 30 44 50 30Z"), IL(coral, "M43 40L52 49M62 64L54 57M28 58L37 66M43 76L37 71", { w: 3 })]],
Donut: ["Food", () => [B(tan, C(50, 50, 40), { h: 0.3 }), U(pink, "M50 13C60 11 66 16 73 20C84 25 88 36 87 47C88 58 83 66 76 74C70 82 60 84 50 87C40 86 30 84 24 76C15 70 13 58 13 48C14 36 18 27 27 21C34 16 40 12 50 13Z", { h: 0.1 }), UL(white, "M31 32L36 28M66 27L71 31M77 49L77 55M29 64L33 69M62 75L57 77"), UL(blue, "M24 46L23 52M50 21L55 22M70 65L66 69M44 78L40 76"), UL(lemon, "M40 24L44 20M76 38L79 42M24 58L27 61M73 57L71 61"), X(C(50, 50, 13))]],
IceCream: ["Food", () => [B(tan, P(31, 52, 69, 52, 50, 90), { w: 7 }), IL(brown, "M38 58L56 80M62 58L44 80M50 56L62 68M50 56L38 68", { w: 2, h: 0.05 }), B(pink, C(50, 33, 24) + R(23, 42, 54, 13, 6.5), { h: 0.42 }), B(red, C(50, 9, 6.5), { h: 0.4 })]],
Popsicle: ["Food", () => [B(tan, R(44, 66, 12, 28, 6), { h: 0.2 }), B(coral, "M26 34Q26 7 50 7Q74 7 74 34V66Q74 73 67 73H33Q26 73 26 66Z"), U(yellow, R(26, 42, 48, 16, 0), { h: 0.04 }), IL(red, "M41 24V60M59 24V60", { w: 5 })]],
Cupcake: ["Food", () => [B(blue, P(25, 58, 75, 58, 68, 90, 32, 90), { w: 6 }), IL(navy, "M38 62L41 89M50 62V89M62 62L59 89", { w: 2.6 }), B(blush, R(14, 46, 72, 16, 8), { h: 0.4 }), B(pink, R(23, 32, 54, 18, 9), { h: 0.42 }), B(blush, "M50 12Q56 22 64 26Q68 36 58 36H42Q32 36 36 26Q44 22 50 12Z", { h: 0.42 }), B(red, C(50, 13, 6.5), { h: 0.46 })]],
Lollipop: ["Food", () => [BL(white, L(50, 60, 50, 92), { w: 6 }), B(pink, C(50, 37, 30)), UL(white, "M50 37Q54 31 48 29Q40 30 41 39Q46 48 56 44Q65 36 58 26Q48 18 37 25Q29 34 32 46Q40 58 54 56Q68 51 70 38", { w: 4.5 })]],
Cookie: ["Food", () => [B(tan, "M50 9A41 41 0 1 0 91 52Q82 54 77 47Q66 47 66 36Q55 32 58 22Q50 18 50 9Z", { w: 2 }), U(brown, C(36, 34, 5.5) + C(28, 56, 5) + C(48, 54, 6) + C(44, 76, 5) + C(66, 66, 5.5), { h: 0.06 })]],
Pizza: ["Food", () => [B(yellow, P(18, 28, 82, 28, 50, 88), { w: 9 }), B(tan, "M10 25Q50 8 90 25Q93 34 84 35Q50 20 16 35Q7 34 10 25Z", { h: 0.44 }), U(red, C(41, 42, 7) + C(62, 46, 6.5) + C(50, 64, 6), { h: 0.06 }), U(green, E(52, 35, 3, 2) + E(50, 53, 2, 3), { h: 0.05 })]],
Burger: ["Food", () => [B(tan, "M12 70H88V74Q88 88 74 88H26Q12 88 12 74Z"), B(brown, R(9, 57, 82, 16, 8), { h: 0.4 }), B(yellow, P(14, 53, 86, 53, 70, 62, 62, 54), { w: 4, h: 0.43 }), B(green, "M8 52Q8 46 15 46H85Q92 46 92 52Q88 59 80 54Q72 60 64 54Q56 60 48 54Q40 60 32 54Q24 60 18 55Q10 58 8 52Z", { h: 0.45 }), B(tan, "M12 42C12 20 28 11 50 11C72 11 88 20 88 42Q88 47 82 47H18Q12 47 12 42Z", { h: 0.47 }), U(cream, T(34, 26, 3, 1.8, 30) + T(50, 21, 3, 1.8, 0) + T(66, 27, 3, 1.8, -30) + T(43, 34, 3, 1.8, 15) + T(58, 34, 3, 1.8, -15), { h: 0.04 })]],
Coffee: ["Food", () => [BL(white, "M72 44H78Q90 44 90 56Q90 68 76 68H70", { w: 8 }), B(white, "M14 36H76V64Q76 86 54 86H36Q14 86 14 64Z"), B(white, E(45, 37, 31, 9), { h: 0.44 }), U(brown, E(45, 37, 25, 5.5), { h: 0.02 }), BL(silver, "M34 22Q28 16 34 9M50 22Q44 16 50 9", { w: 4.5 })]],
Egg: ["Food", () => [B(white, "M44 12C62 8 70 24 82 34C96 48 90 68 74 74C64 90 42 92 30 80C10 78 4 58 16 44C18 26 28 14 44 12Z", { h: 0.2, r: 0.16 }), U(yellow, C(50, 50, 18), { h: 0.24, r: 0.32 })]],
Sushi: ["Food", () => [B(white, R(12, 48, 76, 36, 15)), B(coral, "M7 46C14 28 34 20 54 22C76 24 92 34 93 48Q92 57 82 56Q50 46 20 58Q6 58 7 46Z", { h: 0.44 }), IL(cream, "M32 32L26 48M48 29L44 46M64 31L62 46M78 37L78 50", { w: 3 }), B(ink, R(43, 20, 14, 65, 3), { h: 0.48 })]],
Soda: ["Food", () => [BL(red, L(56, 30, 62, 9, 74, 9), { w: 5 }), B(sky, P(27, 34, 73, 34, 67, 88, 33, 88), { w: 7 }), U(white, "M25 49H75L72 68H28Z", { h: 0.04 }), U(blue, C(50, 58.5, 6), { h: 0.05 }), B(white, R(18, 26, 64, 10, 5), { h: 0.44 })]],
// ===== Travel
Car: ["Travel", () => [B(red, "M8 62C8 51 13 48 22 46L31 32Q35 26 43 26H60Q67 26 71 31L81 45C89 47 92 51 92 60V64Q92 71 85 71H15Q8 71 8 64Z"), U(cream, "M28 45L36 34Q38 32 42 32H48V45Z", { h: 0.05 }), U(cream, "M53 32H60Q64 32 67 35L74 45H53Z", { h: 0.05 }), B(ink, C(28, 70, 12), { h: 0.42, r: 0.1 }), B(ink, C(72, 70, 12), { h: 0.42, r: 0.1 }), U(silver, C(28, 70, 5.5) + C(72, 70, 5.5)), U(yellow, E(87.5, 55, 3, 4.5))]],
Bus: ["Travel", () => [B(yellow, R(7, 20, 86, 54, 12)), U(sky, R(14, 29, 16, 17, 4) + R(34, 29, 16, 17, 4) + R(54, 29, 16, 17, 4) + R(74, 29, 13, 26, 4), { h: 0.05 }), UL(orange, L(13, 57, 69, 57), { w: 4 }), B(ink, C(28, 75, 11) + C(71, 75, 11), { h: 0.42, r: 0.1 }), U(silver, C(28, 75, 5) + C(71, 75, 5))]],
Truck: ["Travel", () => [B(blue, R(5, 22, 54, 48, 8)), B(coral, "M57 36H76Q81 36 84 41L93 54Q95 57 95 61V66Q95 71 90 71H57Z", { w: 2 }), U(cream, "M65 42H74Q77 42 79 45L84 54H65Z", { h: 0.05 }), B(ink, C(25, 73, 11) + C(75, 73, 11), { h: 0.42, r: 0.1 }), U(silver, C(25, 73, 5) + C(75, 73, 5))]],
Bicycle: ["Travel", () => [BL(ink, C(23, 64, 17) + C(77, 64, 17), { w: 6.5, h: 0.26 }), BL(mint, L(23, 64, 37, 36, 66, 36, 48, 64, 23, 64) + L(37, 36, 48, 64) + L(77, 64, 63, 24, 73, 22), { w: 5.5, h: 0.32 }), BL(ink, L(30, 29, 43, 29), { w: 7 }), BL(mint, L(37, 36, 35, 30), { w: 5 })]],
Plane: ["Travel", () => [B(blue, P(44, 42, 20, 14, 31, 14, 64, 40) + P(44, 58, 20, 86, 31, 86, 64, 60), { w: 6, h: 0.22 }), B(coral, P(14, 46, 7, 28, 14, 28, 27, 44) + P(14, 54, 7, 72, 14, 72, 27, 56), { w: 4, h: 0.2 }), B(white, "M9 50Q10 40 22 40H72Q90 41 94 50Q90 59 72 60H22Q10 60 9 50Z"), U(sky, E(82, 50, 4, 5.5), { h: 0.05 }), U(sky, [32, 42, 52, 62].map((x) => C(x, 50, 2.4)).join(""), { h: 0.04 })]],
Rocket: ["Travel", () => [B(orange, "M42 72Q50 100 58 72Z", { w: 6 }), B(red, "M34 46L18 64Q16 76 22 76L36 70ZM66 46L82 64Q84 76 78 76L64 70Z", { w: 4, h: 0.24 }), B(white, "M50 6C66 20 70 40 65 74H35C30 40 34 20 50 6Z"), U(red, "M50 6C57 12 62 19 64.5 27H35.5C38 19 43 12 50 6Z", { h: 0.05 }), U(blue, C(50, 44, 9.5)), I(sky, C(50, 44, 6))]],
Boat: ["Travel", () => [BL(brown, L(50, 12, 50, 64), { w: 5 }), B(white, "M54 14Q80 34 84 56H54Z", { w: 4, h: 0.24 }), B(coral, "M45 22Q28 38 20 56H45Z", { w: 4, h: 0.24 }), B(blue, "M9 64H91Q92 70 88 74Q80 88 66 88H34Q20 88 12 74Q8 70 9 64Z", { w: 3 }), UL(white, L(20, 72, 80, 72), { w: 4 })]],
Train: ["Travel", () => [BL(silver, L(34, 80, 24, 92) + L(66, 80, 76, 92), { w: 6 }), B(green, R(17, 8, 66, 74, 18)), U(cream, R(25, 20, 50, 27, 8), { h: 0.05 }), U(yellow, C(33, 64, 6) + C(67, 64, 6)), UL(forest, L(44, 64, 56, 64), { w: 4 }), IL(forest, L(50, 20, 50, 47), { w: 3 })]],
AirBalloon: ["Travel", () => [BL(brown, L(37, 66, 43, 80) + L(63, 66, 57, 80), { w: 2.6 }), B(brown, R(39, 79, 22, 15, 5)), B(coral, "M50 6C74 6 86 22 84 38C82 54 66 64 60 71H40C34 64 18 54 16 38C14 22 26 6 50 6Z"), U(yellow, "M50 6C60 14 64 26 63 40C62 54 57 64 55 71H45C43 64 38 54 37 40C36 26 40 14 50 6Z", { h: 0.06 })]],
Compass: ["Travel", () => [B(orange, C(50, 50, 42)), U(cream, C(50, 50, 33), { h: 0.04 }), U(red, P(68, 30, 57, 55, 45, 43), { w: 2, h: 0.1 }), U(blue, P(32, 70, 43, 45, 55, 57), { w: 2, h: 0.1 }), U(white, C(50, 50, 4), { h: 0.05 })]],
Anchor: ["Travel", () => [BL(navy, "M50 32V84M14 56Q16 84 50 86Q84 84 86 56M33 40H67", { w: 11 }), BL(navy, C(50, 20, 9), { w: 8 }), B(navy, P(14, 52, 8, 64, 24, 64) + P(86, 52, 92, 64, 76, 64), { w: 4 })]],
Umbrella: ["Travel", () => [BL(ink, "M50 40V80Q50 90 41 90Q33 90 33 82", { w: 6 }), B(violet, "M7 54C8 28 26 12 50 12C74 12 92 28 93 54Q85 46 76 54Q69 46 62 54Q56 46 50 54Q44 46 38 54Q31 46 24 54Q15 46 7 54Z", { h: 0.4 }), IL(blue, "M50 14Q36 30 37 50M50 14Q64 30 63 50", { w: 2.6 }), B(ink, C(50, 10, 4))]],
Suitcase: ["Travel", () => [BL(ink, "M37 26V17Q37 11 43 11H57Q63 11 63 17V26", { w: 6 }), B(ink, C(28, 89, 5) + C(72, 89, 5)), B(mint, R(13, 24, 74, 64, 14)), IL("#149E80", "M34 34V78M50 34V78M66 34V78", { w: 4 }), U(white, R(44, 50, 12, 9, 3))]],
Tent: ["Travel", () => [B(orange, P(50, 20, 88, 80, 12, 80), { w: 10 }), U(brown, "M50 40L66 84H34Z", { h: 0.03 }), U(yellow, "M50 38L42 84H30Z", { h: 0.1 }), BL(brown, L(46, 9, 50, 17, 54, 9), { w: 4 })]],
// ===== Objects
Bulb: ["Objects", () => [B(silver, R(37, 68, 26, 22, 8)), IL(ink, L(40, 76, 60, 76) + L(41, 83, 59, 83), { w: 2.4 }), B(lemon, "M50 8C70 8 82 22 82 39C82 54 68 58 66 70H34C32 58 18 54 18 39C18 22 30 8 50 8Z"), UL(orange, L(44, 68, 40, 46, 50, 52, 60, 46, 56, 68), { w: 3.2, h: 0.05 })]],
Crown: ["Objects", () => [B(yellow, P(18, 78, 13, 36, 33, 52, 50, 24, 67, 52, 87, 36, 82, 78), { w: 9 }), B(orange, C(13, 30, 6) + C(50, 17, 7) + C(87, 30, 6)), U(red, C(50, 67, 6)), U(blue, C(30, 68, 4.5) + C(70, 68, 4.5))]],
Trophy: ["Objects", () => [BL(orange, "M26 22H13Q10 44 30 48M74 22H87Q90 44 70 48", { w: 7 }), B(orange, R(44, 54, 12, 24, 3)), B(brown, R(27, 76, 46, 15, 6)), B(yellow, "M24 12H76V34Q76 62 50 62Q24 62 24 34Z", { w: 3 }), U(white, starD(5, 50, 35, 11, 5.5), { w: 3 })]],
Medal: ["Objects", () => [B(blue, P(24, 9, 44, 9, 56, 46, 40, 46), { w: 3, h: 0.2 }), B(red, P(76, 9, 56, 9, 44, 46, 60, 46), { w: 3, h: 0.22 }), B(yellow, C(50, 66, 26), { h: 0.4 }), U(orange, starD(5, 50, 67, 14, 7), { w: 3 })]],
Diamond: ["Objects", () => [B(sky, P(28, 18, 72, 18, 90, 42, 50, 87, 10, 42), { w: 6 }), IL(blue, L(10, 42, 90, 42) + L(28, 18, 36, 42, 50, 86, 64, 42, 72, 18) + L(36, 42, 50, 18, 64, 42), { w: 2.6, h: 0.07 })]],
Headphones: ["Objects", () => [BL(ink, "M17 62V50A33 33 0 0 1 83 50V62", { w: 10 }), B(coral, R(8, 52, 23, 37, 11), { h: 0.42 }), B(coral, R(69, 52, 23, 37, 11), { h: 0.42 })]],
Music: ["Objects", () => [BL(violet, L(38, 74, 38, 24, 80, 15, 80, 65), { w: 9 }), B(violet, P(38, 22, 80, 13, 80, 25, 38, 34), { w: 7 }), B(violet, T(28, 76, 15, 11, -18) + T(70, 67, 15, 11, -18), { h: 0.38 })]],
Microphone: ["Objects", () => [BL(silver, "M24 46Q24 72 50 72Q76 72 76 46M50 72V88M34 89H66", { w: 7.5 }), B(red, R(35, 7, 30, 56, 15)), IL("#A9142C", L(41, 22, 52, 22) + L(41, 31, 52, 31) + L(41, 40, 52, 40), { w: 3.2 })]],
Gamepad: ["Objects", () => [B(violet, "M30 27H70C86 27 91 44 94 62C97 82 82 84 74 70Q71 64 65 64H35Q29 64 26 70C18 84 3 82 6 62C9 44 14 27 30 27Z"), UL(white, L(31, 38, 31, 54) + L(23, 46, 39, 46), { w: 7 }), U(lemon, C(70, 38, 4.6)), U(red, C(78, 46, 4.6)), U(mint, C(62, 46, 4.6)), U(sky, C(70, 54, 4.6))]],
Palette: ["Objects", () => [B(tan, "M50 11C76 11 93 27 92 47C91 62 78 64 68 62C58 61 56 68 60 75C64 84 58 90 48 89C24 88 7 70 7 50C7 28 26 11 50 11Z"), U(red, C(29, 37, 7)), U(yellow, C(48, 27, 7)), U(blue, C(69, 34, 7)), U(green, C(25, 57, 7)), X(C(42, 72, 6))]],
Brush: ["Objects", () => [BL(coral, L(84, 15, 56, 44), { w: 11 }), BL(silver, L(57, 43, 47, 53), { w: 15, h: 0.34 }), B(blue, "M36 48L52 64C54 80 38 90 12 86C22 80 18 74 20 64C22 54 28 48 36 48Z", { w: 3 })]],
Laptop: ["Objects", () => [B(ink, R(16, 17, 68, 50, 8), { h: 0.24 }), U(sky, R(22, 23, 56, 38, 4), { h: 0.04 }), B(silver, "M5 69H95Q96 82 86 82H14Q4 82 5 69Z", { w: 2, h: 0.34 }), I(ink, R(41, 69, 18, 4, 2), { h: 0.05 })]],
Screen: ["Objects", () => [B(silver, R(43, 66, 14, 20, 2)), B(silver, R(28, 82, 44, 9, 4.5)), B(ink, R(7, 12, 86, 60, 10)), U(violet, R(13, 18, 74, 48, 6), { h: 0.04 }), U(pink, C(33, 42, 10), { h: 0.05 }), U(lemon, P(48, 54, 62, 32, 76, 54), { w: 4, h: 0.05 })]],
Battery: ["Objects", () => [B(ink, R(88, 40, 8, 20, 3)), B(ink, R(6, 27, 82, 46, 13)), U(green, R(13, 34, 20, 32, 6) + R(37, 34, 20, 32, 6), { h: 0.08 }), I(silver, R(61, 34, 20, 32, 6), { h: 0.05 })]],
Book: ["Objects", () => [B(blue, R(6, 18, 88, 68, 8), { h: 0.22 }), B(white, "M12 20Q34 12 49 22V80Q34 70 12 78Z", { w: 2, h: 0.34 }), B(white, "M88 20Q66 12 51 22V80Q66 70 88 78Z", { w: 2, h: 0.34 }), IL(silver, "M20 34Q32 30 42 35M20 46Q32 42 42 47M20 58Q32 54 42 59M80 34Q68 30 58 35M80 46Q68 42 58 47", { w: 3, h: 0.04 })]],
Glasses: ["Objects", () => [B(sky, R(6, 30, 39, 38, 15) + R(55, 30, 39, 38, 15), { h: 0.14 }), BL(ink, R(8, 32, 35, 34, 14) + R(57, 32, 35, 34, 14) + "M43 45Q50 38 57 45", { w: 7.5, h: 0.3 })]],
Hourglass: ["Objects", () => [B(sky, "M26 18H74C74 38 57 42 57 50C57 58 74 62 74 82H26C26 62 43 58 43 50C43 42 26 38 26 18Z", { h: 0.26 }), U(orange, "M33 30H67Q62 40 50 47Q38 40 33 30ZM50 62Q66 68 68 78H32Q34 68 50 62Z", { h: 0.07 }), B(brown, R(17, 8, 66, 13, 6) + R(17, 79, 66, 13, 6), { h: 0.38 })]],
Magnet: ["Objects", () => [BL(red, "M26 76V44A24 24 0 0 1 74 44V76", { w: 21, h: 0.36, r: 0.2 }), U(white, R(15, 68, 22, 20, 5) + R(63, 68, 22, 20, 5), { h: 0.05 })]],
Dice: ["Objects", () => [B(white, R(13, 13, 74, 74, 19)), I(ink, C(32, 32, 7) + C(68, 32, 7) + C(50, 50, 7) + C(32, 68, 7) + C(68, 68, 7), { h: 0.1 })]],
Puzzle: ["Objects", () => [B(lime, R(14, 32, 56, 56, 9) + C(42, 23, 11) + R(36, 26, 12, 12) + C(79, 60, 11) + R(65, 54, 12, 12)), X(C(23, 60, 9.5) + R(8, 55, 12, 10)), X(C(42, 79, 9.5) + R(37, 82, 10, 12))]],
Hat: ["Objects", () => [B(ink, R(6, 70, 88, 14, 7), { h: 0.42 }), B(ink, "M28 18Q50 10 72 18L75 74H25Z", { w: 2 }), U(red, "M26.5 56H73.5L74.5 70H25.5Z", { h: 0.06 })]],
Shirt: ["Objects", () => [B(mint, P(34, 18, 66, 18, 88, 34, 78, 51, 71, 47, 71, 84, 29, 84, 29, 47, 22, 51, 12, 34), { w: 9, h: 0.3 }), I(white, "M36 12Q50 32 64 12Z", { h: 0.12 }), U(white, R(38, 44, 24, 24, 6), { h: 0.04 }), U(coral, C(50, 56, 7), { h: 0.05 })]],
Sneaker: ["Objects", () => [B(white, R(5, 68, 90, 15, 7.5), { h: 0.38 }), B(blue, "M8 36Q20 42 30 30Q36 24 42 30C50 44 62 50 80 53Q93 56 92 70H8Z", { w: 2 }), UL(white, L(44, 46, 52, 38) + L(54, 52, 61, 44), { w: 4 }), U(sky, "M12 58Q34 60 48 69H12Z", { h: 0.05 })]],
Ghost: ["Objects", () => [B(white, "M50 9C72 9 82 25 82 44V82Q82 91 74 87L66 82L58 88Q50 93 42 88L34 82L26 87Q18 91 18 82V44C18 25 28 9 50 9Z"), U(ink, E(38, 42, 5, 7) + E(62, 42, 5, 7)), I(ink, E(50, 58, 5, 6), { h: 0.06 })]],
Balloon: ["Objects", () => [BL(silver, "M50 76Q42 84 52 92", { w: 3 }), B(coral, P(50, 68, 56, 77, 44, 77), { w: 3 }), B(coral, "M50 7C70 7 80 22 79 38C78 56 62 72 50 72C38 72 22 56 21 38C20 22 30 7 50 7Z")]],
Candle: ["Objects", () => [B(orange, "M50 6Q62 20 60 28A10 10 0 0 1 40 28Q38 20 50 6Z"), BL(ink, L(50, 36, 50, 44), { w: 3.5 }), B(blush, R(30, 44, 40, 46, 9)), U(white, "M30 52Q30 44 39 44H61Q70 44 70 52V58Q66 66 62 58Q58 52 54 62Q49 74 45 62Q42 54 38 60Q33 64 30 57Z", { h: 0.06 })]],
Guitar: ["Objects", () => [BL(brown, L(54, 46, 82, 18), { w: 8, h: 0.34 }), B(ink, P(78, 14, 86, 22, 92, 14, 86, 8), { w: 5 }), B(orange, C(32, 67, 24) + C(50, 50, 17)), I(ink, C(41, 59, 8), { h: 0.1 }), UL(brown, L(22, 68, 32, 78), { w: 5 }), IL(cream, L(28, 72, 80, 20), { w: 1.6, h: 0.02 })]],
Lamp: ["Objects", () => [BL(silver, L(50, 48, 50, 84), { w: 7 }), B(silver, R(28, 80, 44, 11, 5.5)), B(lemon, E(50, 54, 12, 8)), B(coral, P(37, 15, 63, 15, 82, 49, 18, 49), { w: 9, h: 0.42 })]],
Scissors: ["Objects", () => [BL(silver, L(60, 62, 30, 13), { w: 9, h: 0.24 }), BL(silver, L(40, 62, 70, 13), { w: 9, h: 0.32 }), BL(red, C(30, 76, 12) + C(70, 76, 12), { w: 9, h: 0.34 }), U(ink, C(50, 46, 3.5))]],
Potion: ["Objects", () => [B(sky, "M41 18H59V38C74 44 82 54 82 67C82 82 68 91 50 91C32 91 18 82 18 67C18 54 26 44 41 38Z", { h: 0.3 }), U(violet, "M23 62Q36 56 50 62T77 62C78 78 66 85 50 85C34 85 22 78 23 62Z", { h: 0.07 }), U(lilac, C(40, 73, 4) + C(57, 70, 3) + C(54, 79, 2.5), { h: 0.05 }), B(tan, R(38, 7, 24, 14, 5), { h: 0.38 })]],
UFO: ["Objects", () => [B(sky, "M28 46C28 24 38 15 50 15C62 15 72 24 72 46Z", { w: 2 }), B(silver, E(50, 55, 43, 17), { h: 0.4 }), U(lemon, C(22, 56, 4.5) + C(41, 62, 4.5) + C(59, 62, 4.5) + C(78, 56, 4.5)), BL(violet, L(30, 74, 24, 84) + L(70, 74, 76, 84) + L(50, 76, 50, 88), { w: 6 })]],
}

// moves, turns and resizes a path written around 0,0
const xf = (d: string, x: number, y: number, k = 1, deg = 0) => { const t = (deg * Math.PI) / 180, c = Math.cos(t) * k, s = Math.sin(t) * k; return d.replace(/(-?[\d.]+)[ ,](-?[\d.]+)/g, (_, a, b) => `${(x + a * c - b * s).toFixed(2)} ${(y + a * s + b * c).toFixed(2)}`) }
const HEART = "M0 37C-28 18 -41 3 -41 -15C-41 -28 -31 -37 -20 -37C-11 -37 -4 -32 0 -25C4 -32 11 -37 20 -37C31 -37 41 -28 41 -15C41 3 28 18 0 37Z"
const Ht = (x: number, y: number, k = 1, deg = 0) => xf(HEART, x, y, k, deg)
const St = (x: number, y: number, r: number) => `M${x} ${y - r}Q${x + r * 0.15} ${y - r * 0.15} ${x + r} ${y}Q${x + r * 0.15} ${y + r * 0.15} ${x} ${y + r}Q${x - r * 0.15} ${y + r * 0.15} ${x - r} ${y}Q${x - r * 0.15} ${y - r * 0.15} ${x} ${y - r}Z` // sparkle
const sun = "#FFC928", dusk = "#5A2A12", wine = "#8E1230", gray = "#8D97A8", sand = "#F2C48D", teal = "#14A6B5", plum = "#7B2C8F"
// ----- faces -----
const face = (...p: Part[]) => () => [B(sun, C(50, 50, 42)), ...p]
const eyes = (y = 43, a = 5, b = 7, dx = 15) => U(dusk, E(50 - dx, y, a, b) + E(50 + dx, y, a, b), { h: 0.06 })
const line = (d: string, w = 5, c = dusk) => UL(c, d, { w, h: 0.05 })
const smile = (w = 20, y = 60, q = 18) => line(`M${50 - w} ${y}Q50 ${y + q} ${50 + w} ${y}`)
const grin = (y = 56, w = 24, h = 24) => [U(dusk, `M${50 - w} ${y}H${50 + w}Q${50 + w} ${y + h} 50 ${y + h}Q${50 - w} ${y + h} ${50 - w} ${y}Z`, { h: 0.05, w: 2 }), U(white, `M${50 - w + 3} ${y}H${50 + w - 3}V${y + 5}H${50 - w + 3}Z`, { h: 0.04, w: 1 })]
const happyEyes = (y = 44) => line(`M27 ${y}Q35 ${y - 11} 43 ${y}M57 ${y}Q65 ${y - 11} 73 ${y}`)
const blushes = U("#FF8F6B", E(23, 59, 6, 4) + E(77, 59, 6, 4), { h: 0.03 })
const tongue = (x = 50, y = 74) => U(coral, `M${x - 9} ${y - 8}H${x + 9}V${y + 3}A9 9 0 0 1 ${x - 9} ${y + 3}Z`, { h: 0.08 })
const tear = (x: number, y: number, k = 1) => U(sky, xf("M0 -11C5 -3 8 1 8 5C8 10 4 13 0 13C-4 13 -8 10 -8 5C-8 1 -5 -3 0 -11Z", x, y, k), { h: 0.14 })
// ----- animal heads -----
const ears = (c: string, inC: string, x = 21, y = 22, r = 14) => [B(c, C(x, y, r) + C(100 - x, y, r), { h: 0.28 }), U(inC, C(x, y, r * 0.52) + C(100 - x, y, r * 0.52), { h: 0.04 })]
const look = (y = 46, x = 18, r = 4.2) => U(ink, C(50 - x, y, r) + C(50 + x, y, r), { h: 0.07 })
const nose = (y = 60, a = 6, b = 4.2, c = ink) => U(c, E(50, y, a, b), { h: 0.09 })
const mouth = (y = 64, c = ink) => UL(c, `M50 ${y}V${y + 4}M42 ${y + 5}Q46 ${y + 10} 50 ${y + 4}Q54 ${y + 10} 58 ${y + 5}`, { w: 2.6, h: 0.05 })
const ball = (c: string) => B(c, C(50, 50, 42), { h: 0.44, r: 0.55 })
const red2 = "#FF4D6D"
const heart = (...p: Part[]) => () => [B(red, Ht(50, 51), { w: 3 }), ...p]
Object.assign(SHAPES, {
// ===== Faces
Smile: ["Faces", face(eyes(), smile())],
Grin: ["Faces", face(eyes(38), ...grin(54))],
Laugh: ["Faces", face(happyEyes(42), ...grin(53, 25, 27), tongue(50, 76))],
TearsOfJoy: ["Faces", face(happyEyes(40), ...grin(53, 20, 23), tear(17, 54, 1.05), tear(83, 54, 1.05))],
Wink: ["Faces", face(U(dusk, E(35, 43, 5, 7), { h: 0.06 }), line("M57 44Q65 36 73 44"), smile())],
HeartEyes: ["Faces", face(U(red, Ht(32, 40, 0.3) + Ht(68, 40, 0.3), { h: 0.13 }), ...grin(59, 19, 20))],
Blush: ["Faces", face(happyEyes(45), blushes, smile(15, 62, 13))],
Kiss: ["Faces", face(U(dusk, E(33, 42, 5, 7), { h: 0.06 }), line("M56 43Q64 35 72 43"), line("M47 55Q58 58 49 64Q58 69 47 73", 4.5), U(red, Ht(74, 65, 0.24, -10), { h: 0.16 }))],
Cool: ["Faces", face(U(ink, "M14 35H86L83 47Q80 56 69 56Q58 56 54 45Q50 41 46 45Q42 56 31 56Q20 56 17 47Z", { h: 0.14, w: 2 }), UL(gray, "M24 41L30 48M62 41L68 48", { w: 3, h: 0.03 }), line("M34 68Q52 77 66 65"))],
StarEyes: ["Faces", face(U(orange, starD(5, 32, 41, 11, 5) + starD(5, 68, 41, 11, 5), { h: 0.13, w: 3 }), ...grin(59, 20, 20))],
TongueOut: ["Faces", face(eyes(40), line("M28 58Q50 70 72 58"), tongue(50, 73))],
Crazy: ["Faces", face(U(white, C(32, 40, 12) + C(69, 42, 8.5), { h: 0.08 }), U(dusk, C(34, 41, 5) + C(68, 43, 4), { h: 0.05 }), line("M28 61Q50 74 72 60"), tongue(58, 75))],
Thinking: ["Faces", () => [B(sun, C(52, 46, 38)), U(dusk, E(39, 41, 4.5, 6) + E(67, 41, 4.5, 6), { h: 0.06 }), line("M30 29Q38 24 46 30M61 25Q70 20 78 27", 4), line("M44 59Q54 54 64 60"), BL("#FFAA1C", L(30, 84, 23, 60), { w: 11, h: 0.44 }), B("#FFAA1C", R(22, 72, 36, 20, 10), { h: 0.46 }), IL(orange, L(38, 82, 52, 82), { w: 2.4 })]],
Neutral: ["Faces", face(eyes(), line(L(34, 65, 66, 65)))],
NoMouth: ["Faces", face(eyes(50))],
RollingEyes: ["Faces", face(U(white, C(33, 42, 11.5) + C(67, 42, 11.5), { h: 0.08 }), U(dusk, C(35, 35, 4.6) + C(69, 35, 4.6), { h: 0.05 }), line(L(38, 69, 62, 69)))],
Smirk: ["Faces", face(line("M26 44H43M57 44H74"), U(dusk, C(38, 47, 4) + C(69, 47, 4), { h: 0.04 }), line("M38 66Q56 72 69 58"))],
Relieved: ["Faces", face(line("M27 43Q35 52 43 43M57 43Q65 52 73 43"), smile(16, 63, 13))],
Sleepy: ["Faces", () => [B(sun, C(46, 55, 37)), line("M24 53Q31 60 38 53M54 53Q61 60 68 53"), U(dusk, E(46, 73, 6.5, 7.5), { h: 0.05 }), BL(blue, L(71, 9, 90, 9, 71, 29, 91, 29), { w: 7, h: 0.44 })]],
Sad: ["Faces", face(eyes(46), line("M33 72Q50 56 67 72"))],
Crying: ["Faces", face(eyes(42), line("M26 30Q32 25 40 27M60 27Q68 25 74 30", 4), line("M36 73Q50 62 64 73"), tear(31, 66, 1.1))],
Sobbing: ["Faces", face(U(sky, R(25, 45, 14, 43, 6) + R(61, 45, 14, 43, 6), { h: 0.08 }), line("M24 43Q32 50 41 43M59 43Q68 50 76 43"), U(dusk, E(50, 68, 10, 12)))],
Angry: ["Faces", () => [B("#FF6A3D", C(50, 50, 42)), line("M23 34L43 43M77 34L57 43", 6), U(dusk, C(35, 49, 5) + C(65, 49, 5), { h: 0.05 }), line("M34 73Q50 60 66 73")]],
Rage: ["Faces", () => [B(red, C(50, 50, 42)), line("M23 32L43 42M77 32L57 42", 6, wine), U(wine, C(35, 48, 5) + C(65, 48, 5), { h: 0.05 }), U(wine, R(30, 62, 40, 16, 7), { h: 0.06 }), U(white, R(33, 65, 34, 10, 4), { h: 0.05 }), IL(wine, L(42, 64, 42, 76) + L(50, 64, 50, 76) + L(58, 64, 58, 76), { w: 2, h: 0.03 })]],
Surprised: ["Faces", face(eyes(39, 5.5, 7.5), line("M25 25Q33 19 41 24M59 24Q67 19 75 25", 4), U(dusk, E(50, 68, 10, 13)))],
Scared: ["Faces", () => [B("#8FB6FF", "M50 8C77 8 92 27 92 50C92 73 77 92 50 92C23 92 8 73 8 50C8 27 23 8 50 8Z"), U(sun, "M8 52C20 46 34 52 50 46C66 52 80 46 92 52C90 76 74 92 50 92C26 92 10 76 8 52Z", { h: 0.04 }), U(white, C(33, 42, 11) + C(67, 42, 11), { h: 0.08 }), U(dusk, C(33, 42, 4) + C(67, 42, 4), { h: 0.05 }), U(dusk, E(50, 72, 10, 13))]],
Dizzy: ["Faces", face(line("M27 35L42 50M42 35L27 50M58 35L73 50M73 35L58 50"), U(dusk, E(50, 70, 9, 9)))],
Confused: ["Faces", face(eyes(42), line("M35 70Q48 60 66 64"))],
ZipMouth: ["Faces", face(eyes(42), UL(silver, L(28, 67, 72, 67), { w: 9, h: 0.08 }), UL(gray, L(32, 63, 32, 71) + L(40, 63, 40, 71) + L(48, 63, 48, 71) + L(56, 63, 56, 71), { w: 2.5, h: 0.04 }), U(gray, R(66, 62, 11, 17, 4), { h: 0.13 }))],
Sick: ["Faces", () => [B("#A9CF3C", C(50, 50, 42)), line("M25 36L41 42M75 36L59 42", 4), U(dusk, C(35, 48, 4.6) + C(65, 48, 4.6), { h: 0.05 }), line("M31 70Q37 62 43 69T56 69T69 68")]],
Mask: ["Faces", face(eyes(38), UL(white, "M10 50L26 57M90 50L74 57M14 72L28 74M86 72L72 74", { w: 3.5 }), U(white, "M25 55Q50 46 75 55V72Q68 84 50 85Q32 84 25 72Z", { h: 0.13 }), IL(silver, "M33 64H67M35 73H65", { w: 2.5, h: 0.04 }))],
Hot: ["Faces", () => [B("#FF5B45", C(50, 50, 42)), line("M26 36L42 42M74 36L58 42", 4), U(dusk, C(35, 48, 4.6) + C(65, 48, 4.6), { h: 0.05 }), line("M30 62H70"), U(blush, "M41 64H59V75A9 9 0 0 1 41 75Z", { h: 0.1 }), tear(16, 36, 0.75), tear(86, 54, 0.75)]],
Cold: ["Faces", () => [B("#6FB4FF", C(50, 50, 42)), eyes(42), U(white, R(28, 59, 44, 17, 7), { h: 0.06 }), IL(navy, "M30 67.5H70M39 60V75M50 60V75M61 60V75", { w: 2.4 }), B(white, leafD(26, 78, 28, 97, 5) + leafD(74, 78, 72, 95, 5) + leafD(50, 86, 50, 98, 5), { h: 0.38, w: 3 })]],
Party: ["Faces", () => [B(sun, C(47, 56, 37)), B(violet, P(28, 8, 62, 22, 27, 38), { w: 6, h: 0.42 }), U(lemon, C(37, 20, 3.5) + C(46, 26, 3)), B(coral, C(25, 7, 5.5)), line("M26 53Q33 45 40 53M52 53Q59 45 66 53", 4.5), BL(blue, L(56, 72, 82, 66), { w: 7, h: 0.4 }), B(red, C(88, 64, 6), { h: 0.4 }), U(pink, C(84, 22, 4) + C(76, 36, 3), {}), B(mint, C(82, 24, 4.5) + C(92, 42, 4), { h: 0.24 })]],
Nerd: ["Faces", face(UL(ink, C(33, 42, 13.5) + C(67, 42, 13.5) + "M46 40Q50 37 54 40", { w: 5, h: 0.1 }), U(dusk, C(33, 42, 4.6) + C(67, 42, 4.6), { h: 0.05 }), ...grin(62, 18, 16))],
Angel: ["Faces", () => [B(sun, C(50, 58, 35)), BL(lemon, E(50, 13, 24, 6.5), { w: 6, h: 0.42 }), line("M31 54Q37 46 43 54M57 54Q63 46 69 54"), line("M36 68Q50 80 64 68")]],
Devil: ["Faces", () => [B(violet, leafD(28, 36, 15, 6, 8) + leafD(72, 36, 85, 6, -8), { w: 3 }), B(violet, C(50, 55, 38)), line("M29 42L43 49M71 42L57 49", 5, navy), U(navy, C(37, 54, 4.5) + C(63, 54, 4.5), { h: 0.05 }), line("M32 68Q50 84 68 68", 5, navy)]],
Money: ["Faces", face(line("M41 35Q28 33 28 39Q28 43 35 43Q42 44 42 49Q40 54 28 51M35 30V56M72 35Q59 33 59 39Q59 43 66 43Q73 44 73 49Q71 54 59 51M66 30V56", 3.4, forest), line("M30 64H70"), U(green, R(37, 66, 26, 20, 3), { h: 0.1 }), U(lime, C(50, 76, 5), { h: 0.03 }))],
Cowboy: ["Faces", () => [B(sun, C(50, 62, 33)), B(brown, "M5 42Q12 30 24 36Q30 8 42 10Q50 15 58 10Q70 8 76 36Q88 30 95 42Q86 54 50 52Q14 54 5 42Z", { h: 0.46 }), UL(orange, "M26 38Q50 47 74 38", { w: 4 }), U(dusk, E(38, 62, 4, 5.5) + E(62, 62, 4, 5.5), { h: 0.05 }), line("M36 75Q50 86 64 75")]],
// ===== Emoji
Sparkles: ["Emoji", () => [B(yellow, St(42, 54, 35), { w: 4 }), B(orange, St(79, 23, 16), { w: 3 }), B(lemon, St(80, 80, 13), { w: 3 })]],
Boom: ["Emoji", () => [B(red, starD(11, 50, 50, 43, 27), { w: 5, h: 0.28 }), U(orange, starD(11, 50, 50, 29, 18, -80), { w: 4, h: 0.09 }), U(lemon, starD(9, 50, 50, 16, 9), { w: 3, h: 0.09 })]],
Hundred: ["Emoji", () => [BL(red, "M13 30L24 22V62", { w: 9 }), BL(red, T(45, 42, 21, 10, 96) + T(75, 40, 21, 10, 96), { w: 8 }), BL(red, "M15 78L84 68M30 89L76 82", { w: 7 })]],
Popper: ["Emoji", () => [B(orange, P(10, 90, 30, 38, 62, 70), { w: 6 }), UL(red, "M23 62L39 78M17 76L25 83", { w: 6 }), B(brown, T(46, 54, 24, 8, 45), { h: 0.38 }), BL(blue, "M54 42Q50 24 62 12", { w: 6 }), BL(pink, "M62 52Q76 42 91 50", { w: 6 }), B(mint, C(76, 26, 6) + C(44, 14, 4)), B(violet, C(88, 72, 5) + C(74, 66, 4)), B(yellow, starD(5, 87, 14, 6, 3), { w: 3 })]],
Skull: ["Emoji", () => [B(white, "M50 9C76 9 90 26 88 48C87 60 80 65 75 69V82Q74 91 65 91H35Q26 91 25 82V69C20 65 13 60 12 48C10 26 24 9 50 9Z"), I(ink, C(33, 48, 10.5) + C(67, 48, 10.5), { h: 0.14 }), I(ink, P(50, 59, 55, 68, 45, 68), { w: 2 }), IL(gray, L(41, 78, 41, 91) + L(50, 78, 50, 91) + L(59, 78, 59, 91), { w: 3 })]],
Alien: ["Emoji", () => [B("#7FE08A", "M50 7C78 7 91 27 87 48C82 72 62 93 50 93C38 93 18 72 13 48C9 27 22 7 50 7Z"), U(ink, T(32, 48, 15, 9, 38) + T(68, 48, 15, 9, 142), { h: 0.1 }), line("M43 78Q50 82 57 78", 3.5, forest)]],
Robot: ["Emoji", () => [BL(gray, L(50, 24, 50, 12), { w: 5 }), B(red, C(50, 10, 6)), B(coral, R(4, 44, 14, 24, 6) + R(82, 44, 14, 24, 6), { h: 0.26 }), B(silver, R(13, 22, 74, 68, 16)), U(ink, R(22, 34, 56, 24, 11), { h: 0.06 }), U(sky, C(37, 46, 6.5) + C(63, 46, 6.5), { h: 0.08 }), U(white, R(32, 69, 36, 11, 4), { h: 0.05 }), IL(gray, L(41, 69, 41, 80) + L(50, 69, 50, 80) + L(59, 69, 59, 80), { w: 2 })]],
Pumpkin: ["Emoji", () => [B(forest, "M46 30Q44 14 54 8L62 13Q55 18 57 30Z", { w: 2 }), B(orange, E(28, 58, 21, 30) + E(72, 58, 21, 30), { h: 0.28 }), B("#FF9A2E", E(50, 58, 21, 32), { h: 0.36 }), I(dusk, P(28, 54, 42, 54, 35, 43) + P(58, 54, 72, 54, 65, 43), { w: 2, h: 0.12 }), I(dusk, P(24, 65, 36, 69, 42, 65, 50, 69, 58, 65, 64, 69, 76, 65, 66, 78, 57, 75, 50, 80, 43, 75, 34, 78), { h: 0.12, w: 1 })]],
Lips: ["Emoji", () => [B(red, "M6 50Q24 30 38 27Q45 26 50 32Q55 26 62 27Q76 30 94 50Q76 76 50 76Q24 76 6 50Z"), I(wine, "M14 50Q34 46 50 49Q66 46 86 50Q66 57 50 56Q34 57 14 50Z", { h: 0.14 })]],
Eyes: ["Emoji", () => [B(white, E(29, 50, 21, 31) + E(71, 50, 21, 31)), U(ink, E(23, 54, 9.5, 14) + E(65, 54, 9.5, 14), { h: 0.08 }), U(white, C(20, 48, 3.4) + C(62, 48, 3.4), { h: 0.05 })]],
HandOpen: ["Emoji", () => [BL(sun, L(32, 50, 29, 22) + L(45, 48, 45, 14) + L(58, 48, 61, 17) + L(68, 54, 76, 29) + "M34 72Q22 62 13 52", { w: 12.5 }), B(sun, R(26, 42, 48, 49, 20), { h: 0.34 })]],
Peace: ["Emoji", () => [BL(sun, L(40, 52, 29, 14) + L(54, 52, 65, 14), { w: 13.5 }), B(sun, R(25, 44, 48, 47, 19), { h: 0.34 }), BL("#FFB81C", L(64, 50, 66, 62) + "M30 62Q42 56 52 66", { w: 12, h: 0.44 })]],
Fist: ["Emoji", () => [B(sun, R(28, 52, 44, 40, 14)), B(sun, R(15, 24, 18, 36, 9) + R(32, 19, 18, 41, 9) + R(49, 20, 18, 40, 9) + R(66, 25, 17, 34, 8.5), { h: 0.34 }), BL("#FFB81C", "M28 66Q44 58 60 66", { w: 14, h: 0.44 })]],
RockOn: ["Emoji", () => [BL(sun, L(28, 50, 23, 13) + L(70, 50, 76, 15) + "M28 72Q16 64 10 54", { w: 12.5 }), B(sun, R(22, 42, 54, 49, 19), { h: 0.34 }), B("#FFB81C", R(34, 38, 16, 27, 8) + R(50, 38, 16, 27, 8), { h: 0.42 })]],
PointUp: ["Emoji", () => [BL(sun, L(33, 52, 33, 13), { w: 14 }), B(sun, R(25, 46, 54, 46, 18), { h: 0.34 }), B("#FFB81C", R(42, 40, 13, 25, 6.5) + R(54, 42, 13, 24, 6.5) + R(66, 46, 12, 21, 6), { h: 0.42 }), BL("#FFB81C", "M25 66Q20 58 14 54", { w: 12, h: 0.36 })]],
Dislike: ["Emoji", () => [B(blue, R(9, 12, 19, 46, 7)), B(sky, "M33 55L46 84Q49 91 56 88Q63 85 61 75L58 62H82Q92 61 90 51L84 22Q82 12 72 12H42Q33 12 33 21Z", { w: 2 })]],
Muscle: ["Emoji", () => [B(sun, "M30 88C12 86 8 70 14 52L26 20Q30 10 42 11L52 14Q58 18 54 26L42 30L39 46Q46 40 58 42C80 42 94 56 92 72C90 86 72 90 30 88Z"), IL(orange, "M42 52Q50 44 62 50M33 66Q40 76 54 72", { w: 3, h: 0.05 })]],
MoneyBag: ["Emoji", () => [B(tan, "M34 12Q42 17 50 12Q58 17 66 12L60 28C82 40 92 58 90 72C88 88 72 92 50 92C28 92 12 88 10 72C8 58 18 40 40 28Z"), BL(brown, L(38, 29, 62, 29), { w: 7, h: 0.44 }), UL(forest, "M61 51Q55 46 49 46Q39 47 39 54Q40 60 50 61Q61 62 61 70Q60 77 50 77Q43 77 38 72M50 41V82", { w: 5 })]],
CrystalBall: ["Emoji", () => [B(brown, "M22 76H78L84 90H16Z", { w: 4, h: 0.34 }), B(violet, C(50, 44, 37), { h: 0.44, r: 0.5 }), U(lilac, St(40, 38, 12) + St(62, 54, 8), { h: 0.05 })]],
SpeechHeart: ["Emoji", () => [B(pink, R(8, 12, 84, 60, 22)), B(pink, P(28, 64, 50, 66, 28, 88), { w: 7 }), U(white, Ht(50, 43, 0.42), { h: 0.12 })]],
FirstAid: ["Emoji", () => [B(red, R(10, 26, 80, 60, 14)), BL(wine, "M36 25V20Q36 13 43 13H57Q64 13 64 20V25", { w: 7 }), UL(white, L(50, 42, 50, 70) + L(36, 56, 64, 56), { w: 12, h: 0.1 })]],
Warning: ["Emoji", () => [B(yellow, P(50, 18, 86, 80, 14, 80), { w: 15 }), UL(ink, L(50, 38, 50, 58), { w: 9 }), U(ink, C(50, 73, 5.5))]],
Question: ["Emoji", () => [BL(violet, "M30 33Q31 15 50 15Q70 15 70 33Q70 46 56 50Q50 53 50 64", { w: 16, r: 0.2 }), B(violet, C(50, 84, 9))]],
Exclaim: ["Emoji", () => [BL(red, L(50, 18, 50, 58), { w: 19, r: 0.22 }), B(red, C(50, 83, 10.5))]],
Infinity: ["Emoji", () => [BL(blue, "M50 50C38 32 28 28 20 32C8 38 8 62 20 68C28 72 38 68 50 50C62 32 72 28 80 32C92 38 92 62 80 68C72 72 62 68 50 50Z", { w: 13 })]],
// ===== Animals
Bear: ["Animals", () => [...ears(brown, tan), B(brown, E(50, 54, 39, 36)), U(sand, E(50, 67, 17, 14), { h: 0.12 }), look(48), nose(61), mouth(65)]],
Panda: ["Animals", () => [...ears(ink, ink), B(white, E(50, 54, 39, 36)), U(ink, T(32, 50, 11, 8.5, 130) + T(68, 50, 11, 8.5, 50), { h: 0.05 }), U(white, C(34, 48, 3.6) + C(66, 48, 3.6), { h: 0.05 }), nose(63), mouth(67)]],
PolarBear: ["Animals", () => [...ears(white, silver, 23, 24, 12), B(white, E(50, 54, 38, 36)), U("#DCE6F5", E(50, 67, 17, 13), { h: 0.12 }), look(49), nose(61, 7, 5), mouth(65)]],
Koala: ["Animals", () => [...ears(gray, blush, 17, 32, 17), B(gray, E(50, 54, 36, 36)), look(47, 17), U(ink, E(50, 60, 8, 13), { h: 0.12 })]],
Fox: ["Animals", () => [B(orange, P(18, 14, 42, 32, 16, 50) + P(82, 14, 58, 32, 84, 50), { w: 7, h: 0.28 }), U(ink, P(20, 18, 28, 24, 20, 32) + P(80, 18, 72, 24, 80, 32), { h: 0.04, w: 2 }), B(orange, "M10 44Q24 26 50 27Q76 26 90 44Q84 70 50 90Q16 70 10 44Z", { w: 2 }), U(white, "M10 48Q34 50 50 78Q66 50 90 48Q84 72 50 90Q16 72 10 48Z", { h: 0.06 }), look(49, 17), nose(83, 6, 4.6)]],
Wolf: ["Animals", () => [B(gray, P(20, 10, 42, 32, 16, 48) + P(80, 10, 58, 32, 84, 48), { w: 6, h: 0.28 }), B(gray, "M8 52Q20 28 50 27Q80 28 92 52L80 62L74 74L50 91L26 74L20 62Z", { w: 3 }), U(white, "M18 58Q36 52 44 64L50 60L56 64Q64 52 82 58L74 74L50 90L26 74Z", { h: 0.06 }), look(49, 16, 3.8), nose(75, 6, 4.4)]],
Lion: ["Animals", () => [B("#C9641A", spin(12, (a) => C(...polar(50, 50, 31, a), 12)), { h: 0.26 }), B(yellow, C(50, 52, 29), { h: 0.42 }), U(cream, E(50, 64, 13, 10), { h: 0.08 }), look(48, 12, 3.6), nose(58, 5, 3.6, dusk), mouth(61, dusk)]],
Tiger: ["Animals", () => [...ears(orange, blush, 23, 23, 12), B(orange, E(50, 54, 39, 36)), U(white, E(50, 68, 18, 14), { h: 0.09 }), IL(ink, "M50 19V33M41 20V29M59 20V29M12 50L23 53M13 62L23 62M88 50L77 53M87 62L77 62", { w: 4.5, h: 0.03 }), look(48), nose(61, 6, 4, coral), mouth(65)]],
Pig: ["Animals", () => [B(pink, P(20, 18, 38, 24, 22, 40) + P(80, 18, 62, 24, 78, 40), { w: 8, h: 0.28 }), B(blush, E(50, 54, 40, 36)), U(pink, E(50, 61, 17, 13), { h: 0.13 }), I(wine, E(43.5, 61, 3, 5) + E(56.5, 61, 3, 5)), look(43, 22)]],
Cow: ["Animals", () => [BL(cream, "M26 28Q18 22 18 10M74 28Q82 22 82 10", { w: 8 }), B(ink, T(12, 40, 12, 7, 20) + T(88, 40, 12, 7, 160)), B(white, "M24 30Q34 20 50 20Q66 20 76 30Q82 46 74 64H26Q18 46 24 30Z"), U(ink, "M24 30Q34 20 46 21Q46 44 33 48Q20 46 24 30Z", { h: 0.04 }), B(blush, E(50, 72, 29, 18), { h: 0.42 }), I(wine, E(40, 70, 3.6, 5) + E(60, 70, 3.6, 5)), U(ink, C(61, 42, 4.4)), U(white, C(36, 42, 4.4))]],
Mouse: ["Animals", () => [...ears(silver, blush, 22, 28, 20), B(silver, "M50 30C74 30 84 50 78 66C72 82 60 90 50 90C40 90 28 82 22 66C16 50 26 30 50 30Z"), look(56, 14), U(pink, C(50, 76, 5.5), { h: 0.12 }), UL(gray, "M30 74L14 70M30 79L16 83M70 74L86 70M70 79L84 83", { w: 1.8 })]],
Hamster: ["Animals", () => [...ears(tan, blush, 25, 24, 11), B(tan, E(50, 56, 40, 34)), U(white, "M50 42Q62 50 78 58Q84 70 72 80Q62 90 50 90Q38 90 28 80Q16 70 22 58Q38 50 50 42Z", { h: 0.06 }), look(50, 20), nose(61, 4, 3, pink), mouth(64)]],
Frog: ["Animals", () => [B(green, C(27, 27, 17) + C(73, 27, 17)), B(green, E(50, 58, 42, 31)), U(white, C(27, 26, 10.5) + C(73, 26, 10.5), { h: 0.06 }), U(ink, C(28, 27, 5.5) + C(72, 27, 5.5), { h: 0.05 }), UL(forest, "M20 60Q50 84 80 60", { w: 4 }), U(blush, E(20, 70, 5, 3.4) + E(80, 70, 5, 3.4), { h: 0.03 })]],
Monkey: ["Animals", () => [...ears(brown, sand, 13, 50, 12), B(brown, C(50, 50, 38)), U(sand, "M50 38C58 26 76 30 76 46C76 54 72 58 74 66C72 82 60 86 50 86C40 86 28 82 26 66C28 58 24 54 24 46C24 30 42 26 50 38Z", { h: 0.07 }), look(48, 13), U(dusk, C(47, 60, 1.8) + C(53, 60, 1.8), { h: 0.03 }), line("M37 69Q50 79 63 69", 3.4)]],
Sheep: ["Animals", () => [B(white, spin(9, (a) => C(...polar(50, 46, 26, a), 14)) + C(50, 46, 24), { h: 0.28 }), B(ink, T(19, 53, 11, 6, 160) + T(81, 53, 11, 6, 20), { h: 0.36 }), B("#3A3F50", E(50, 60, 21, 27), { h: 0.44 }), B(white, C(41, 33, 9) + C(54, 30, 10) + C(63, 36, 7), { h: 0.48 }), U(white, C(42, 57, 4) + C(58, 57, 4), { h: 0.05 }), U(ink, C(42, 57, 1.9) + C(58, 57, 1.9), { h: 0.03 })]],
Elephant: ["Animals", () => [B("#8FA6C9", E(20, 42, 18, 27) + E(80, 42, 18, 27), { h: 0.24 }), U(blush, E(18, 43, 10, 17) + E(82, 43, 10, 17), { h: 0.04 }), B("#9DB3D6", C(50, 40, 29), { h: 0.38 }), BL("#9DB3D6", "M50 50V76Q50 90 62 89Q70 87 69 79", { w: 16, h: 0.42 }), look(41, 14, 3.8), IL(gray, L(44, 62, 56, 62) + L(44, 70, 56, 70), { w: 2, h: 0.04 }), B(white, leafD(34, 60, 28, 78, 4) + leafD(66, 60, 72, 72, -4), { h: 0.36, w: 2 })]],
Giraffe: ["Animals", () => [BL(brown, L(40, 30, 38, 13) + L(60, 30, 62, 13), { w: 5 }), B(brown, C(38, 11, 5) + C(62, 11, 5)), B(yellow, T(18, 37, 11, 6, 15) + T(82, 37, 11, 6, 165)), B(yellow, "M50 24C70 24 76 38 72 54Q70 70 66 78H34Q30 70 28 54C24 38 30 24 50 24Z"), U(brown, C(50, 32, 5) + C(36, 52, 4) + C(64, 52, 4) + C(50, 56, 3.5), { h: 0.04 }), B(cream, E(50, 78, 23, 14), { h: 0.42 }), I(brown, C(42, 76, 2.6) + C(58, 76, 2.6)), look(42, 15, 4)]],
Unicorn: ["Animals", () => [B(lemon, leafD(50, 28, 50, 3, 7), { w: 3, h: 0.42 }), B(white, P(24, 22, 38, 28, 25, 42) + P(76, 22, 62, 28, 75, 42), { w: 6, h: 0.28 }), B(white, "M50 24C72 24 80 40 75 56L68 80Q62 91 50 91Q38 91 32 80L25 56C20 40 28 24 50 24Z"), B(pink, C(42, 30, 9) + C(32, 42, 8)), B(violet, C(55, 29, 8) + C(26, 55, 7)), B(sky, C(66, 34, 6) + C(25, 67, 6)), look(53, 14, 4), I(blush, C(43, 78, 2.6) + C(57, 78, 2.6)), U(blush, E(36, 66, 4, 3) + E(64, 66, 4, 3), { h: 0.03 })]],
Owl: ["Animals", () => [B(brown, P(20, 12, 42, 24, 20, 40) + P(80, 12, 58, 24, 80, 40), { w: 6, h: 0.28 }), B(brown, E(50, 54, 37, 38)), U(cream, E(50, 70, 20, 19), { h: 0.05 }), U(white, C(34, 43, 15) + C(66, 43, 15), { h: 0.09 }), U(ink, C(36, 44, 6.5) + C(64, 44, 6.5), { h: 0.05 }), U(orange, P(45, 52, 55, 52, 50, 62), { w: 3, h: 0.14 }), IL(tan, "M40 68Q45 73 50 68Q55 73 60 68M43 78Q50 84 57 78", { w: 2.4, h: 0.03 })]],
Chick: ["Animals", () => [BL(orange, L(40, 82, 38, 92) + L(60, 82, 62, 92), { w: 5 }), B(lemon, C(50, 50, 37)), B(lemon, leafD(18, 50, 6, 66, 6) + leafD(82, 50, 94, 66, -6), { w: 5, h: 0.26 }), BL(lemon, "M50 15Q48 8 42 7M50 15Q54 8 60 8", { w: 4 }), look(45, 15), U(orange, P(43, 53, 57, 53, 50, 61), { w: 4, h: 0.15 }), U("#FFB08A", E(28, 56, 5, 3.4) + E(72, 56, 5, 3.4), { h: 0.03 })]],
Dolphin: ["Animals", () => [B("#3D8BFF", "M52 26Q58 12 72 10Q66 20 70 30Z", { w: 3, h: 0.24 }), B("#3D8BFF", "M6 50C10 34 30 22 52 25C76 29 88 46 86 68Q94 72 95 84Q86 82 80 82Q72 90 62 91Q64 80 74 72C66 58 52 54 38 57C28 59 20 58 16 56Q8 56 6 50Z"), U(white, "M16 55C30 46 52 46 68 62C54 54 40 58 30 58Z", { h: 0.04 }), U(ink, C(24, 44, 3.2)), B("#2F74E6", leafD(42, 54, 46, 78, 7), { w: 2, h: 0.4 })]],
Shark: ["Animals", () => [B(gray, P(44, 30, 58, 10, 66, 34), { w: 5, h: 0.24 }), B(gray, P(80, 50, 93, 26, 90, 54, 94, 74), { w: 5, h: 0.24 }), B(gray, "M6 54C10 36 32 26 54 30C72 33 82 44 88 52C80 66 62 78 42 78C22 78 6 68 6 54Z"), U(white, "M8 60C22 66 46 66 70 62C60 74 50 78 42 78C24 78 10 70 8 60Z", { h: 0.04 }), U(ink, C(24, 48, 3.2)), IL(ink, "M40 46V56M46 45V56M52 46V56", { w: 2.4 }), B(gray, leafD(44, 66, 58, 90, 7), { w: 3, h: 0.4 })]],
Crab: ["Animals", () => [BL(coral, "M28 64L12 72M30 72L18 84M72 64L88 72M70 72L82 84M24 50Q12 46 14 34M76 50Q88 46 86 34", { w: 6 }), B(red, "M14 36Q2 28 10 12L16 22L26 14Q30 30 14 36ZM86 36Q98 28 90 12L84 22L74 14Q70 30 86 36Z", { w: 3 }), BL(red, L(42, 46, 40, 34) + L(58, 46, 60, 34), { w: 5 }), B(red, E(50, 60, 32, 22), { h: 0.42 }), B(white, C(40, 32, 7) + C(60, 32, 7), { h: 0.4 }), U(ink, C(40, 32, 3.2) + C(60, 32, 3.2), { h: 0.05 }), line("M40 64Q50 72 60 64", 3.4, wine)]],
Lobster: ["Animals", () => [BL(red, "M38 46Q20 42 20 28M62 46Q80 42 80 28M38 58L22 64M40 66L26 76M62 58L78 64M60 66L74 76", { w: 5.5 }), B(red, E(18, 20, 10, 14) + E(82, 20, 10, 14)), BL(coral, "M44 28Q40 14 34 8M56 28Q60 14 66 8", { w: 3 }), B(red, E(50, 42, 15, 19), { h: 0.4 }), B(red, E(50, 64, 13, 9) + E(50, 74, 11, 8) + E(50, 82, 9, 7), { h: 0.38 }), B(coral, leafD(50, 82, 30, 94, 7) + leafD(50, 82, 70, 94, -7) + leafD(50, 82, 50, 97, 7), { w: 2, h: 0.3 }), U(ink, C(44, 32, 2.8) + C(56, 32, 2.8))]],
Jellyfish: ["Animals", () => [BL(pink, "M30 52Q24 64 31 74T28 92M44 54Q38 66 45 78T43 94M57 54Q63 66 56 78T58 94M70 52Q76 64 69 74T72 92", { w: 6, h: 0.24 }), B(violet, "M50 8C76 8 88 28 87 50Q86 58 78 54Q71 50 64 56Q57 60 50 55Q43 60 36 56Q29 50 22 54Q14 58 13 50C12 28 24 8 50 8Z"), U(lilac, C(36, 30, 5.5) + C(54, 24, 4) + C(66, 36, 4.6), { h: 0.05 })]],
Starfish: ["Animals", () => [B(coral, starD(5, 50, 53, 37, 15), { w: 15 }), U(cream, spin(5, (a) => C(...polar(50, 53, 12, a), 2.6) + C(...polar(50, 53, 22, a), 2.3) + C(...polar(50, 53, 31, a), 1.9)) + C(50, 53, 3), { h: 0.05 })]],
Seal: ["Animals", () => [B(gray, "M78 76Q92 70 95 82Q88 86 82 86Z", { w: 3, h: 0.26 }), B(gray, "M34 12C52 10 60 24 58 40C60 56 82 62 88 80Q80 90 50 90H26Q14 90 16 76C20 62 18 50 14 36C12 22 22 12 34 12Z"), U(silver, E(28, 41, 14, 9), { h: 0.09 }), U(ink, E(25, 36, 5, 3.6), { h: 0.09 }), U(ink, C(41, 28, 3.6) + C(22, 26, 3)), B(gray, leafD(40, 70, 26, 92, 8), { w: 3, h: 0.44 })]],
Dino: ["Animals", () => [B(lime, P(40, 30, 32, 24, 34, 38) + P(32, 46, 20, 46, 28, 58) + P(26, 62, 12, 66, 24, 72), { w: 4, h: 0.24 }), B(green, "M44 14Q52 8 72 10Q90 12 90 26Q90 38 72 40L66 42Q72 54 68 70V86Q68 91 62 91H54Q50 91 50 86V80H42V86Q42 91 36 91H28Q24 91 24 86V78Q10 82 6 92Q4 66 24 56Q38 48 40 28Q40 18 44 14Z"), BL(green, "M64 54Q74 52 78 58", { w: 6, h: 0.38 }), U(ink, C(62, 21, 3.6)), IL(forest, "M76 30H88", { w: 2.6 }), U(lime, E(56, 62, 9, 15), { h: 0.05 })]],
Snake: ["Animals", () => [BL(green, "M20 84H66Q84 84 84 70Q84 56 66 56H38Q22 56 22 42Q22 28 40 28H58", { w: 16, r: 0.17 }), B(green, E(66, 26, 17, 13), { h: 0.4 }), BL(red, "M83 28H91M91 28L96 24M91 28L96 32", { w: 2.6 }), U(ink, C(70, 21, 3.2)), U(lime, C(36, 84, 3.6) + C(54, 84, 3.6) + C(82, 70, 3.6) + C(62, 56, 3.6) + C(44, 56, 3.6) + C(23, 42, 3.6), { h: 0.05 })]],
Hedgehog: ["Animals", () => [B(brown, starD(13, 44, 52, 41, 32), { w: 5, h: 0.32 }), B(sand, "M50 38C66 34 78 46 84 58Q94 62 92 69Q88 76 72 78H46C38 64 40 46 50 38Z", { h: 0.44 }), U(ink, C(91, 65, 4.5), { h: 0.12 }), U(ink, C(70, 55, 3.8)), B(tan, C(51, 42, 7), { h: 0.46 }), B(sand, E(42, 86, 8, 5) + E(66, 84, 8, 5))]],
Bat: ["Animals", () => [B(violet, "M40 44C28 26 14 24 4 30Q12 40 10 54Q20 48 26 58Q34 54 42 64ZM60 44C72 26 86 24 96 30Q88 40 90 54Q80 48 74 58Q66 54 58 64Z", { w: 2, h: 0.24 }), B(plum, P(38, 26, 46, 34, 36, 42) + P(62, 26, 54, 34, 64, 42), { w: 5 }), B(plum, E(50, 54, 18, 24), { h: 0.42 }), U(white, C(43, 48, 4.4) + C(57, 48, 4.4)), U(ink, C(44, 48, 2) + C(56, 48, 2), { h: 0.04 }), U(white, P(45, 59, 49, 59, 47, 65) + P(51, 59, 55, 59, 53, 65), { h: 0.06 })]],
Spider: ["Animals", () => [BL(ink, "M38 48Q24 40 20 24M36 56Q20 54 8 44M36 64Q22 68 10 80M40 70Q30 80 28 92M62 48Q76 40 80 24M64 56Q80 54 92 44M64 64Q78 68 90 80M60 70Q70 80 72 92", { w: 5 }), B(ink, C(50, 38, 13), { h: 0.34 }), B(ink, E(50, 62, 20, 21), { h: 0.44 }), U(white, C(45, 35, 3.6) + C(55, 35, 3.6)), U(red, P(43, 54, 57, 54, 46, 72, 54, 72), { w: 2, h: 0.06 })]],
Dragonfly: ["Animals", () => [B(sky, T(28, 34, 24, 7, 12) + T(72, 34, 24, 7, 168) + T(30, 50, 22, 6.5, -14) + T(70, 50, 22, 6.5, 194), { h: 0.18 }), BL(teal, L(50, 34, 50, 88), { w: 7, h: 0.32 }), B(teal, E(50, 36, 7.5, 13), { h: 0.38 }), B(green, C(44, 19, 7) + C(56, 19, 7), { h: 0.36 }), IL(blue, L(47, 58, 53, 58) + L(47, 66, 53, 66) + L(47, 74, 53, 74), { w: 2 })]],
Flamingo: ["Animals", () => [BL(pink, L(48, 64, 48, 93) + L(58, 62, 64, 78, 56, 80), { w: 4 }), BL(pink, "M34 50Q20 40 30 28Q40 16 28 12", { w: 9 }), B(pink, "M30 46C40 36 66 38 90 50C80 68 56 72 40 66C30 62 26 54 30 46Z"), B(pink, C(27, 14, 9)), B(ink, "M18 14Q8 16 8 27Q16 26 20 20Z", { w: 2 }), U(ink, C(28, 12, 2.2)), U(red2, "M46 52Q62 46 80 52Q66 62 52 60Z", { h: 0.1 })]],
// ===== Fruits
GreenApple: ["Fruits", () => [BL(brown, "M50 30Q50 16 56 10", { w: 5 }), B(forest, leafD(54, 23, 78, 10, 8)), B(lime, "M50 28C58 21 88 20 87 50C86 74 72 91 60 91Q54 91 50 88Q46 91 40 91C28 91 14 74 13 50C12 20 42 21 50 28Z")]],
Mango: ["Fruits", () => [BL(brown, L(66, 18, 71, 9), { w: 5 }), B(green, leafD(68, 16, 92, 20, -6)), B("#FFB02E", "M66 16C86 22 92 44 82 64C72 84 46 94 28 86C10 78 8 58 20 44C34 28 46 12 66 16Z"), U(coral, "M66 16C86 22 90 42 82 58C78 42 66 30 48 28C54 20 60 15 66 16Z", { h: 0.03 })]],
Peach: ["Fruits", () => [B(green, leafD(50, 20, 80, 8, 9)), BL(brown, L(50, 26, 48, 12), { w: 5 }), B("#FF9E7A", "M50 24C68 14 92 26 90 52C88 74 66 84 50 92C34 84 12 74 10 52C8 26 32 14 50 24Z"), IL(coral, "M50 26Q36 46 46 74", { w: 4, h: 0.1 })]],
Apricot: ["Fruits", () => [BL(brown, L(50, 24, 54, 12), { w: 5 }), B(orange, C(50, 56, 35)), IL("#D9650C", "M52 23Q36 48 48 84", { w: 3.6, h: 0.08 }), B(green, leafD(53, 20, 78, 16, -7), { h: 0.4 })]],
Plum: ["Fruits", () => [BL(brown, "M50 26Q48 16 54 9", { w: 5 }), B(green, leafD(53, 18, 76, 12, 7)), B(plum, E(50, 58, 34, 34)), IL("#4E1660", "M52 25Q66 46 56 86", { w: 3.6, h: 0.08 })]],
Blueberry: ["Fruits", () => [B(green, leafD(56, 28, 86, 12, 9)), B(blue, C(34, 62, 24)), B("#4468FF", C(66, 56, 25), { h: 0.42 }), I(navy, starD(6, 66, 48, 10, 5) + starD(6, 30, 56, 9, 4.5), { w: 2, h: 0.12 })]],
Raspberry: ["Fruits", () => [B(red2, [[32, 36], [50, 34], [68, 36], [26, 50], [42, 49], [58, 49], [74, 50], [33, 63], [50, 64], [67, 63], [41, 77], [59, 77], [50, 87]].map(([x, y]) => C(x, y, 9.8)).join(""), { h: 0.34, r: 0.18 }), B(green, spin(5, (a) => leafD(50, 24, ...polar(50, 26, 23, a), 5), 18), { w: 2, h: 0.44 }), BL(green, L(50, 24, 50, 9), { w: 5 })]],
Blackberry: ["Fruits", () => [B("#4A2A7A", [[32, 36], [50, 34], [68, 36], [26, 50], [42, 49], [58, 49], [74, 50], [33, 63], [50, 64], [67, 63], [41, 77], [59, 77], [50, 87]].map(([x, y]) => C(x, y, 9.8)).join(""), { h: 0.34, r: 0.18 }), B(lime, spin(5, (a) => leafD(50, 24, ...polar(50, 26, 23, a), 5), 18), { w: 2, h: 0.44 }), BL(lime, L(50, 24, 50, 9), { w: 5 })]],
Kiwi: ["Fruits", () => [B("#8A5A2B", C(50, 50, 42)), U("#9BD63C", C(50, 50, 35), { h: 0.05 }), U("#EAF6C0", E(50, 50, 11, 9), { h: 0.05 }), I(ink, spin(12, (a) => T(...polar(50, 50, 19, a), 3.4, 1.7, (a * 180) / Math.PI)), { h: 0.05 })]],
Lime: ["Fruits", () => [B(green, C(50, 50, 42)), U("#EAF8C4", C(50, 50, 35), { h: 0.04 }), U(lime, spin(8, (a) => P(...polar(50, 50, 9, a), ...polar(50, 50, 28, a - 0.26), ...polar(50, 50, 30, a), ...polar(50, 50, 28, a + 0.26))), { w: 4, h: 0.1 })]],
Grapefruit: ["Fruits", () => [B("#FF9A4D", C(50, 50, 42)), U("#FFE0CF", C(50, 50, 35), { h: 0.04 }), U("#FF5C6C", spin(9, (a) => P(...polar(50, 50, 9, a), ...polar(50, 50, 28, a - 0.22), ...polar(50, 50, 30, a), ...polar(50, 50, 28, a + 0.22))), { w: 4, h: 0.1 })]],
Coconut: ["Fruits", () => [B(dusk, C(50, 50, 42)), U(white, C(50, 50, 34), { h: 0.05 }), I("#DCE8F2", C(50, 50, 22), { h: 0.16, r: 0.2 })]],
Papaya: ["Fruits", () => [B("#F2A11F", "M50 7C66 8 70 28 76 44C84 62 80 92 50 93C20 92 16 62 24 44C30 28 34 8 50 7Z"), U(coral, "M50 14C61 16 64 32 69 46C76 62 72 86 50 87C28 86 24 62 31 46C36 32 39 16 50 14Z", { h: 0.05 }), I(ink, [[50, 46], [45, 54], [55, 54], [50, 61], [43, 64], [57, 64], [47, 71], [54, 71]].map(([x, y]) => C(x, y, 3.2)).join(""), { h: 0.06 })]],
DragonFruit: ["Fruits", () => [B("#FF3F8E", E(50, 54, 33, 36)), B(lime, leafD(24, 40, 10, 24, 6) + leafD(76, 40, 90, 24, -6) + leafD(20, 62, 6, 54, 6) + leafD(80, 62, 94, 54, -6) + leafD(42, 24, 34, 6, 5) + leafD(58, 24, 66, 6, -5), { w: 3, h: 0.26 }), U(white, E(50, 56, 25, 28), { h: 0.05 }), I(ink, [[42, 42], [56, 40], [50, 50], [38, 54], [62, 53], [46, 61], [57, 63], [39, 68], [50, 73], [61, 73]].map(([x, y]) => C(x, y, 1.9)).join(""), { h: 0.03 })]],
Pomegranate: ["Fruits", () => [B("#C81E3E", P(40, 20, 36, 6, 45, 12, 50, 5, 55, 12, 64, 6, 60, 20), { w: 3 }), B("#D92A48", C(50, 56, 36)), U(cream, E(52, 58, 21, 23), { h: 0.04 }), U("#A80F32", [[44, 46], [56, 44], [39, 57], [51, 56], [63, 56], [45, 68], [57, 68], [51, 77]].map(([x, y]) => C(x, y, 5)).join(""), { h: 0.11 })]],
Fig: ["Fruits", () => [BL(forest, L(50, 20, 50, 8), { w: 6 }), B(plum, "M50 14C56 26 84 44 84 64C84 82 68 92 50 92C32 92 16 82 16 64C16 44 44 26 50 14Z"), IL("#A765C0", "M50 22Q34 50 36 86M50 22Q66 50 64 86", { w: 2.6, h: 0.05 })]],
StarFruit: ["Fruits", () => [B("#F4D02C", starD(5, 50, 53, 36, 18), { w: 14 }), U("#FFF0A0", starD(5, 50, 53, 27, 13), { w: 7, h: 0.05 }), I(orange, spin(5, (a) => T(...polar(50, 53, 12, a), 4.6, 2, (a * 180) / Math.PI)), { h: 0.06 })]],
PassionFruit: ["Fruits", () => [B(plum, C(50, 50, 42)), U("#F7E3E8", C(50, 50, 34), { h: 0.04 }), U(yellow, C(50, 50, 27), { h: 0.07 }), I(ink, spin(7, (a) => E(...polar(50, 50, 16, a), 3, 4)) + spin(3, (a) => E(...polar(50, 50, 6, a), 3, 4)), { h: 0.05 })]],
Lychee: ["Fruits", () => [BL(brown, "M50 24Q50 14 58 8", { w: 5 }), B("#E8405E", C(50, 56, 35)), U("#FF7A8C", [[38, 36], [52, 34], [66, 40], [30, 50], [44, 49], [58, 50], [72, 54], [34, 64], [48, 63], [62, 66], [42, 77], [56, 79]].map(([x, y]) => C(x, y, 5)).join(""), { h: 0.06 })]],
Cantaloupe: ["Fruits", () => [B("#9DB35B", "M8 32Q50 48 92 32C94 64 74 88 50 88C26 88 6 64 8 32Z"), U("#FFA552", "M14 36Q50 52 86 36C86 62 70 79 50 79C30 79 14 62 14 36Z", { h: 0.07 }), U(cream, [[36, 50], [44, 53], [53, 54], [62, 51]].map(([x, y]) => E(x, y, 2, 3.4)).join(""), { h: 0.04 })]],
Cranberry: ["Fruits", () => [BL(forest, "M26 48Q40 22 64 12M52 40Q54 24 64 12M76 48Q76 28 64 12", { w: 3.6 }), B(red, C(25, 60, 17) + C(76, 60, 16)), B("#D41434", C(50, 68, 19), { h: 0.42 }), I(wine, C(50, 80, 3.4) + C(24, 71, 3) + C(77, 71, 3))]],
Guava: ["Fruits", () => [B("#9CCB3B", "M50 10C66 10 88 30 88 56C88 80 70 92 50 92C30 92 12 80 12 56C12 30 34 10 50 10Z"), U("#FF7F92", "M50 19C62 20 79 36 79 56C79 74 66 84 50 84C34 84 21 74 21 56C21 36 38 20 50 19Z", { h: 0.05 }), U(cream, spin(9, (a) => C(...polar(50, 55, 16, a), 2.6)) + C(50, 50, 2.6) + C(46, 59, 2.6) + C(55, 59, 2.6), { h: 0.05 })]],
// ===== Sports
SoccerBall: ["Sports", () => [ball(white), U(ink, starD(5, 50, 50, 13, 10.6) + spin(5, (a) => P(...polar(50, 50, 41, a - 0.2), ...polar(50, 50, 32, a - 0.23), ...polar(50, 50, 27, a), ...polar(50, 50, 32, a + 0.23), ...polar(50, 50, 41, a + 0.2))), { h: 0.03, w: 1.5 }), IL(gray, spin(5, (a) => L(...polar(50, 50, 13, a), ...polar(50, 50, 27, a))), { w: 2, h: 0.04 })]],
Basketball: ["Sports", () => [ball("#F47B20"), IL(ink, "M50 8V92M8 50H92M20 20Q40 50 20 80M80 20Q60 50 80 80", { w: 3, h: 0.06 })]],
TennisBall: ["Sports", () => [ball("#CDE83A"), IL(white, "M16 22Q44 50 16 78M84 22Q56 50 84 78", { w: 4.4, h: 0.05 })]],
Baseball: ["Sports", () => [ball(white), IL(red, "M24 17Q42 50 24 83M76 17Q58 50 76 83", { w: 2.6, h: 0.04 }), UL(red, [28, 38, 50, 62, 72].map((y) => { const o = 7 - ((y - 50) / 22) ** 2 * 3; return L(20 + o, y, 29 + o, y - 2) + L(80 - o, y, 71 - o, y - 2) }).join(""), { w: 2, h: 0.03 })]],
Volleyball: ["Sports", () => [ball(white), U(blue, "M50 50Q30 40 26 15A42 42 0 0 1 50 8Q44 30 50 50ZM50 50Q70 62 90 62A42 42 0 0 1 74 84Q56 74 50 50ZM50 50Q34 66 16 75A42 42 0 0 1 8 50Q28 56 50 50Z", { h: 0.02 }), IL(gray, "M50 50Q42 28 50 8M50 50Q30 40 26 15M50 50Q62 34 86 30M50 50Q70 62 90 62M50 50Q56 74 74 84M50 50Q48 74 34 88M50 50Q34 66 16 75M50 50Q28 56 8 50", { w: 2.4, h: 0.05 })]],
AmericanFootball: ["Sports", () => [B(brown, "M10 90Q2 46 26 24Q48 4 90 10Q98 52 74 76Q52 96 10 90Z", { h: 0.42 }), UL(white, L(34, 66, 66, 34) + L(39, 53, 47, 61) + L(46, 46, 54, 54) + L(53, 39, 61, 47), { w: 4 }), UL(white, "M14 64Q24 74 36 86M64 14Q76 24 86 36", { w: 5 })]],
Rugby: ["Sports", () => [B(white, "M10 90Q2 46 26 24Q48 4 90 10Q98 52 74 76Q52 96 10 90Z", { h: 0.42 }), U(green, "M10 90Q5 68 12 48Q26 70 52 88Q32 94 10 90Z", { h: 0.03 }), U(blue, "M90 10Q95 32 88 52Q74 30 48 12Q68 6 90 10Z", { h: 0.03 }), IL(gray, "M14 86Q50 60 86 14", { w: 2.4 })]],
Golf: ["Sports", () => [BL(silver, L(40, 10, 40, 84), { w: 5 }), B(red, P(42, 12, 74, 24, 42, 37), { w: 5 }), B(green, E(50, 84, 43, 10), { h: 0.28 }), B(white, C(70, 74, 9.5), { h: 0.42 })]],
GolfBall: ["Sports", () => [ball(white), I(silver, Array.from({ length: 37 }, (_, i) => { const r = i < 1 ? 0 : i < 7 ? 12 : i < 19 ? 23 : 33, n = i < 1 ? 1 : i < 7 ? 6 : i < 19 ? 12 : 18, j = i < 1 ? 0 : i < 7 ? i - 1 : i < 19 ? i - 7 : i - 19; return C(...polar(50, 50, r, (j * 6.283) / n), 3.1) }).join(""), { h: 0.04 })]],
Bowling: ["Sports", () => [B(white, "M66 8C76 8 79 18 75 29C73 38 84 50 84 66C84 82 78 92 66 92C54 92 48 82 48 66C48 50 59 38 57 29C53 18 56 8 66 8Z"), U(red, R(54, 26, 24, 4.5, 2) + R(56, 34, 20, 4.5, 2), { h: 0.04 }), B(navy, C(33, 66, 26), { h: 0.48, r: 0.44 }), I(ink, C(30, 53, 3.4) + C(40, 55, 3.4) + C(33, 63, 3.4), { h: 0.1 })]],
EightBall: ["Sports", () => [ball(ink), U(white, C(50, 44, 19), { h: 0.03 }), UL(ink, C(50, 38.5, 5) + C(50, 50, 6.4), { w: 4, h: 0.04 })]],
Tennis: ["Sports", () => [BL(ink, L(54, 58, 26, 90), { w: 9 }), B(white, T(62, 36, 26, 21, 118), { h: 0.1 }), IL(gray, "M48 18L80 48M42 28L72 60M56 12L84 38M46 50L74 14M54 58L84 24", { w: 1.6, h: 0.03 }), BL(red, T(62, 36, 27, 22, 118), { w: 7, h: 0.3 }), B("#CDE83A", C(20, 30, 13), { h: 0.4 })]],
PingPong: ["Sports", () => [B(tan, "M58 58L82 80Q88 88 82 92Q76 94 70 88L50 66Z", { w: 4 }), B(red, C(40, 42, 32), { h: 0.3 }), IL(wine, L(50, 72, 70, 54), { w: 3 }), B(white, C(82, 30, 11), { h: 0.4 })]],
Badminton: ["Sports", () => [B(white, "M14 30L30 14L72 56L56 72Z", { h: 0.24, w: 2 }), B(white, leafD(60, 62, 16, 40, 8) + leafD(62, 60, 40, 16, -8) + leafD(61, 61, 24, 24, 9), { h: 0.3 }), IL(gray, "M34 44L44 34M44 56L56 44", { w: 2.6 }), B(red, C(70, 70, 16), { h: 0.42 }), UL(white, L(58, 72, 72, 58), { w: 4 })]],
Cricket: ["Sports", () => [BL(red, L(60, 40, 80, 20), { w: 9 }), B(tan, P(64, 46, 54, 36, 16, 70, 30, 84), { w: 8 }), IL(brown, L(58, 42, 24, 76), { w: 2.4, h: 0.04 }), B(red, C(76, 74, 15), { h: 0.42 }), IL(white, "M66 64Q78 72 82 87", { w: 2.4 })]],
Hockey: ["Sports", () => [BL(tan, "M76 10L48 74Q44 84 34 84H16", { w: 10 }), UL(ink, L(28, 84, 16, 84), { w: 10, h: 0.05 }), UL(ink, L(76, 10, 69, 26), { w: 10, h: 0.05 }), B(ink, E(76, 80, 18, 9), { h: 0.4 })]],
BoxingGlove: ["Sports", () => [B(white, R(28, 72, 46, 20, 7), { h: 0.4 }), B(red, "M30 76C24 62 10 56 10 38C10 18 28 8 52 8C78 8 90 24 88 44C86 58 78 64 74 76Z"), B("#FF5266", "M30 42C18 40 12 50 20 60C28 68 44 66 50 56C52 48 42 44 30 42Z", { h: 0.44 }), IL(wine, "M52 34Q66 30 80 36", { w: 3 })]],
Dumbbell: ["Sports", () => [BL(silver, L(20, 50, 80, 50), { w: 10 }), B(ink, R(22, 22, 15, 56, 7) + R(63, 22, 15, 56, 7), { h: 0.42 }), B(blue, R(9, 31, 13, 38, 6) + R(78, 31, 13, 38, 6), { h: 0.34 })]],
Kettlebell: ["Sports", () => [BL(ink, "M34 46L30 24Q30 12 42 12H58Q70 12 70 24L66 46", { w: 11 }), B(ink, "M50 32C74 32 86 48 84 66Q82 80 72 90H28Q18 80 16 66C14 48 26 32 50 32Z"), U(orange, C(50, 62, 16), { h: 0.06 })]],
Skateboard: ["Sports", () => [B(ink, C(28, 68, 9) + C(72, 68, 9)), BL(silver, L(28, 58, 28, 66) + L(72, 58, 72, 66), { w: 6 }), BL(violet, "M8 38Q14 54 28 54H72Q86 54 92 38", { w: 11, h: 0.4 }), U(white, C(28, 68, 3.4) + C(72, 68, 3.4))]],
RollerSkate: ["Sports", () => [B(orange, C(24, 84, 9) + C(50, 84, 9) + C(76, 84, 9)), B(white, "M22 10H54Q58 10 58 16V38Q60 48 74 50Q88 52 88 66Q88 72 82 72H20Q14 72 14 66L16 16Q16 10 22 10Z"), U(pink, R(14, 62, 74, 10, 4), { h: 0.06 }), UL(pink, L(44, 22, 56, 22) + L(44, 32, 56, 32) + L(48, 43, 60, 41), { w: 4 })]],
Surfboard: ["Sports", () => [B(sky, leafD(18, 86, 84, 10, 25), { w: 6, h: 0.28 }), UL(white, L(23, 80, 80, 15), { w: 5, h: 0.04 }), U(coral, "M40 42Q54 48 62 60L50 72Q42 60 29 55Z", { h: 0.05 })]],
Skis: ["Sports", () => [BL(blue, "M26 90V22Q26 10 34 8", { w: 12 }), BL(blue, "M50 90V22Q50 10 58 8", { w: 12 }), UL(ink, L(26, 52, 26, 66) + L(50, 52, 50, 66), { w: 10 }), BL(coral, L(76, 14, 76, 90) + L(69, 78, 83, 78), { w: 5 }), BL(ink, L(76, 12, 76, 26), { w: 8 })]],
Whistle: ["Sports", () => [BL(silver, C(72, 24, 7), { w: 4 }), B(orange, "M10 34Q10 28 16 28H60Q62 38 70 38C86 42 92 54 88 68C84 84 66 90 52 82C42 76 40 64 42 54H16Q10 54 10 48Z"), I(ink, R(28, 28, 12, 15, 3), { h: 0.14 }), U(ink, C(65, 62, 10), { h: 0.05 })]],
Target: ["Sports", () => [B(red, C(47, 53, 39), { h: 0.3 }), U(white, C(47, 53, 30), { h: 0.04 }), U(red, C(47, 53, 20.5), { h: 0.04 }), U(white, C(47, 53, 11), { h: 0.04 }), BL(ink, L(48, 52, 80, 20), { w: 5, h: 0.5 }), B(blue, P(77, 24, 80, 10, 92, 4, 91, 12, 97, 12, 90, 22), { w: 3, h: 0.46 })]],
Stopwatch: ["Sports", () => [B(gray, R(42, 5, 16, 14, 4)), BL(gray, L(80, 24, 85, 19), { w: 9 }), B(ink, C(50, 56, 37)), U(white, C(50, 56, 28), { h: 0.05 }), UL(red, L(50, 56, 62, 40), { w: 5 }), U(ink, C(50, 56, 4.4) + spin(8, (a) => C(...polar(50, 56, 22.5, a), 1.8)), { h: 0.05 })]],
Hoop: ["Sports", () => [B(white, R(8, 10, 84, 52, 9), { h: 0.26 }), UL(red, R(35, 24, 30, 24, 2), { w: 4 }), IL(silver, "M30 62L38 90M70 62L62 90M42 62L60 90M58 62L40 90M38 76H62", { w: 2 }), BL(white, "M30 62L38 90M70 62L62 90M43 62L60 90M57 62L40 90M36 78H64", { w: 3.4, h: 0.16 }), BL(orange, E(50, 61, 23, 5), { w: 6, h: 0.44 })]],
Karate: ["Sports", () => [B(white, P(30, 14, 70, 14, 90, 30, 84, 56, 74, 54, 74, 88, 26, 88, 26, 54, 16, 56, 10, 30), { w: 7, h: 0.3 }), IL(gray, "M34 12L54 44V58M66 12L46 44", { w: 3 }), UL(ink, L(25, 62, 75, 62), { w: 9, h: 0.1 }), BL(ink, L(50, 62, 42, 82) + L(50, 62, 58, 82), { w: 6, h: 0.44 })]],
Podium: ["Sports", () => [B(silver, R(6, 52, 30, 38, 6)), B(tan, R(64, 62, 30, 28, 6)), B(yellow, R(33, 34, 34, 56, 6), { h: 0.44 }), UL(white, L(46, 54, 51, 50, 51, 72), { w: 5 }), B(yellow, starD(5, 50, 18, 9, 4.4), { w: 5 })]],
// ===== Tech
ComputerMouse: ["Tech", () => [B(white, R(22, 8, 56, 84, 28)), IL(gray, L(50, 10, 50, 42) + "M24 44Q50 50 76 44", { w: 2.6 }), U(blue, R(45.5, 21, 9, 18, 4.5), { h: 0.1 })]],
Keyboard: ["Tech", () => [B(silver, R(5, 26, 90, 50, 10), { h: 0.24 }), U(white, [0, 1, 2].flatMap((r) => Array.from({ length: 7 }, (_, i) => R(12 + i * 11.1, 33 + r * 10, 9, 8, 2.2))).join("") + R(12, 63, 14.5, 7.5, 2.2) + R(73.5, 63, 14, 7.5, 2.2), { h: 0.08 }), U(blue, R(29, 63, 42, 7.5, 2.4), { h: 0.08 })]],
Earbuds: ["Tech", () => [B(violet, E(28, 46, 18, 21) + E(72, 46, 18, 21), { h: 0.42 }), B(ink, T(39, 68, 11, 7.5, 55) + T(61, 68, 11, 7.5, 125), { h: 0.3 }), U(lilac, C(26, 41, 7) + C(74, 41, 7), { h: 0.06 })]],
EarbudCase: ["Tech", () => [B(violet, R(9, 26, 82, 52, 20)), IL(navy, L(10, 46, 90, 46), { w: 2.6 }), U(lilac, R(42, 42, 16, 9, 4), { h: 0.06 }), U(lemon, C(40, 64, 2.6) + C(50, 64, 2.6) + C(60, 64, 2.6), { h: 0.05 })]],
Smartwatch: ["Tech", () => [B(teal, P(36, 8, 64, 8, 66, 30, 34, 30) + P(36, 92, 64, 92, 66, 70, 34, 70), { w: 5, h: 0.24 }), B(silver, C(50, 50, 31), { h: 0.38 }), U(ink, C(50, 50, 25), { h: 0.04 }), UL(white, L(50, 35, 50, 50, 60, 56), { w: 5 }), U(teal, spin(4, (a) => C(...polar(50, 50, 20, a), 2)), { h: 0.04 })]],
Tablet: ["Tech", () => [B(ink, R(16, 7, 68, 86, 10), { h: 0.24 }), U(sky, R(22, 14, 56, 72, 4), { h: 0.04 }), U(white, [0, 1, 2].flatMap((c) => [0, 1].map((r) => R(28 + c * 16, 21 + r * 16, 11, 11, 3.5))).join(""), { h: 0.05 }), U(blue, R(28, 69, 44, 11, 4), { h: 0.05 })]],
Stylus: ["Tech", () => [B(white, P(70, 14, 86, 30, 38, 78, 22, 62), { w: 4 }), B(silver, P(22, 62, 38, 78, 14, 86), { w: 3 }), IL(gray, L(61, 23, 77, 39), { w: 2.6 }), U(ink, P(13, 87, 19, 84.5, 15.5, 81), { w: 2 })]],
Plug: ["Tech", () => [BL(silver, L(38, 12, 38, 34) + L(62, 12, 62, 34), { w: 8 }), B(ink, "M22 34H78V50Q78 70 58 72V78H42V72Q22 70 22 50Z", { w: 4 }), BL(ink, "M50 76Q50 92 66 91", { w: 7 }), U(yellow, P(53, 41, 42, 56, 50, 56, 47, 66, 59, 51, 51, 51), { w: 2 })]],
Cable: ["Tech", () => [BL(mint, "M24 46Q24 74 42 74Q58 74 58 54Q58 26 76 30Q80 32 80 54", { w: 7.5 }), B(white, R(14, 26, 20, 24, 5) + R(70, 52, 20, 24, 5), { h: 0.34 }), B(silver, R(18, 10, 12, 18, 3) + R(74, 74, 12, 18, 3), { h: 0.24 })]],
PowerBank: ["Tech", () => [B(violet, R(24, 8, 52, 84, 13)), U(white, C(40, 24, 2.6) + C(50, 24, 2.6) + C(60, 24, 2.6), { h: 0.04 }), U(lemon, P(54, 38, 38, 59, 49, 59, 46, 75, 62, 53, 51, 53), { w: 3 })]],
Webcam: ["Tech", () => [B(gray, R(44, 66, 12, 16, 3)), B(ink, R(26, 78, 48, 12, 6)), B(ink, C(50, 40, 32)), U(silver, C(50, 40, 20), { h: 0.06 }), I(navy, C(50, 40, 14), { h: 0.1 }), U(sky, C(50, 40, 8), { h: 0.1 }), U(green, C(50, 14, 2.6), { h: 0.04 })]],
Speaker: ["Tech", () => [B(ink, R(22, 7, 56, 86, 13)), U(gray, C(50, 30, 12), { h: 0.05 }), I(ink, C(50, 30, 7), { h: 0.06 }), U(gray, C(50, 64, 20), { h: 0.05 }), I(ink, C(50, 64, 14), { h: 0.1 }), U(coral, C(50, 64, 6), { h: 0.1 })]],
Router: ["Tech", () => [BL(ink, L(24, 58, 20, 22) + L(76, 58, 80, 22), { w: 7 }), B(white, R(8, 54, 84, 28, 12)), U(green, C(24, 68, 3.4) + C(35, 68, 3.4), { h: 0.05 }), U(blue, C(46, 68, 3.4), { h: 0.05 }), BL(sky, "M36 40Q50 28 64 40M43 48Q50 42 57 48", { w: 5, h: 0.24 })]],
UsbStick: ["Tech", () => [B(silver, P(64, 12, 88, 36, 76, 48, 52, 24), { w: 4, h: 0.22 }), I(ink, P(66, 22, 70, 26, 67, 29, 63, 25) + P(75, 31, 79, 35, 76, 38, 72, 34), { h: 0.07 }), B(blue, P(54, 24, 76, 46, 38, 84, 16, 62), { w: 11 }), U(white, C(38, 62, 5), { h: 0.06 })]],
MemoryCard: ["Tech", () => [B(ink, P(26, 12, 62, 12, 80, 30, 80, 88, 26, 88), { w: 8, h: 0.24 }), U(yellow, [31, 41, 51].map((x) => R(x, 16, 6, 15, 2)).join(""), { h: 0.05 }), U(coral, R(30, 44, 46, 36, 5), { h: 0.05 }), UL(white, L(38, 56, 68, 56) + L(38, 67, 58, 67), { w: 4 })]],
HardDrive: ["Tech", () => [B(silver, R(16, 8, 68, 84, 11), { h: 0.3 }), U(gray, C(48, 40, 25), { h: 0.05 }), U(white, C(48, 40, 8), { h: 0.06 }), UL(ink, L(72, 76, 56, 46), { w: 6 }), U(ink, C(72, 76, 6), { h: 0.06 })]],
Chip: ["Tech", () => [BL(yellow, [30, 43, 57, 70].map((v) => L(v, 9, v, 91) + L(9, v, 91, v)).join(""), { w: 5, h: 0.18 }), B(ink, R(18, 18, 64, 64, 9)), U(mint, R(33, 33, 34, 34, 6), { h: 0.06 }), IL(forest, R(40, 40, 20, 20, 3), { w: 2.4 })]],
SimCard: ["Tech", () => [B(sky, P(30, 12, 60, 12, 78, 30, 78, 88, 30, 88), { w: 10, h: 0.24 }), U(yellow, R(33, 44, 38, 34, 7), { h: 0.07 }), IL(brown, "M46 44V78M58 44V78M33 61H46M58 61H71", { w: 2.4 })]],
Printer: ["Tech", () => [B(white, R(28, 8, 44, 30, 4), { h: 0.22 }), B(gray, R(8, 32, 84, 42, 11)), B(white, R(24, 58, 52, 33, 4), { h: 0.42 }), IL(blue, L(34, 70, 66, 70) + L(34, 79, 56, 79), { w: 3, h: 0.03 }), U(green, C(80, 43, 3.4), { h: 0.05 })]],
VrHeadset: ["Tech", () => [BL(gray, "M14 42Q20 18 50 18Q80 18 86 42", { w: 9 }), B(white, "M10 44Q10 32 22 32H78Q90 32 90 44V66Q90 80 76 80H64Q57 80 54 73Q50 66 46 73Q43 80 36 80H24Q10 80 10 66Z", { h: 0.42 }), U(ink, R(17, 39, 66, 21, 10), { h: 0.05 }), U(violet, C(33, 49, 4) + C(67, 49, 4), { h: 0.04 })]],
Drone: ["Tech", () => [BL(ink, L(22, 28, 78, 72) + L(78, 28, 22, 72), { w: 7 }), BL(silver, C(21, 27, 13.5) + C(79, 27, 13.5) + C(21, 73, 13.5) + C(79, 73, 13.5), { w: 4, h: 0.22 }), B(coral, C(21, 27, 4) + C(79, 27, 4) + C(21, 73, 4) + C(79, 73, 4), { h: 0.3 }), B(white, R(34, 34, 32, 32, 12), { h: 0.44 }), U(ink, C(50, 50, 7.5), { h: 0.06 }), U(sky, C(50, 50, 3.6), { h: 0.05 })]],
Tripod: ["Tech", () => [BL(ink, L(50, 48, 22, 91) + L(50, 48, 78, 91) + L(50, 48, 50, 90), { w: 6.5 }), B(gray, R(44, 36, 12, 16, 4), { h: 0.34 }), B(ink, R(22, 10, 56, 28, 8)), U(sky, C(50, 24, 9), { h: 0.1 }), U(red, C(70, 17, 2.6), { h: 0.05 })]],
RingLight: ["Tech", () => [BL(gray, L(50, 62, 50, 92) + L(34, 92, 66, 92), { w: 6 }), BL("#FFF3D0", C(50, 37, 25), { w: 12, h: 0.32 }), B(ink, R(43, 22, 14, 30, 4), { h: 0.24 })]],
Joystick: ["Tech", () => [BL(silver, L(50, 64, 50, 32), { w: 9 }), B(ink, R(12, 60, 76, 30, 12)), B(red, C(50, 24, 17), { h: 0.44 }), U(yellow, E(74, 70, 7, 4.6), { h: 0.1 })]],
Handheld: ["Tech", () => [B(coral, R(5, 24, 90, 52, 20)), U(ink, R(28, 31, 44, 38, 5), { h: 0.04 }), U(sky, R(32, 35, 36, 30, 3), { h: 0.03 }), U(white, C(17, 42, 6) , { h: 0.1 }), U(white, C(83, 58, 6), { h: 0.1 }), UL(wine, L(17, 54, 17, 64) + L(12, 59, 22, 59), { w: 4 }), U(lemon, C(83, 38, 3) + C(83, 47, 3) + C(78.5, 42.5, 3) + C(87.5, 42.5, 3), { h: 0.08 })]],
GraphicsCard: ["Tech", () => [B(yellow, R(24, 68, 42, 12, 2), { h: 0.16 }), B(ink, R(6, 26, 88, 46, 9)), U(gray, C(30, 49, 17) + C(69, 49, 17), { h: 0.05 }), IL(ink, [30, 69].map((x) => spin(7, (a) => L(...polar(x, 49, 5, a), ...polar(x, 49, 14, a + 0.5)))).join(""), { w: 3 }), U(violet, C(30, 49, 4.4) + C(69, 49, 4.4), { h: 0.06 })]],
DesktopTower: ["Tech", () => [B(ink, R(24, 6, 52, 88, 9)), U(violet, C(50, 34, 15), { h: 0.04 }), I(ink, C(50, 34, 9), { h: 0.06 }), U(sky, C(50, 67, 15), { h: 0.04 }), I(ink, C(50, 67, 9), { h: 0.06 }), U(green, C(66, 13, 2.4), { h: 0.05 })]],
Projector: ["Tech", () => [B(ink, R(18, 72, 12, 12, 3) + R(70, 72, 12, 12, 3)), B(white, R(6, 30, 88, 46, 13)), U(ink, C(68, 53, 17), { h: 0.06 }), U(sky, C(68, 53, 11), { h: 0.1 }), IL(gray, L(18, 46, 38, 46) + L(18, 54, 38, 54) + L(18, 62, 38, 62), { w: 3 })]],
SatelliteDish: ["Tech", () => [BL(gray, L(44, 60, 30, 90) + L(44, 60, 60, 90) + L(22, 90, 68, 90), { w: 6 }), B(white, "M18 18C8 44 26 76 66 74Z", { w: 6, h: 0.32 }), BL(gray, L(42, 46, 64, 26), { w: 4.5, h: 0.4 }), B(red, C(66, 24, 6), { h: 0.42 }), BL(sky, "M76 30Q72 16 60 14M88 30Q84 6 60 4", { w: 4.5, h: 0.22 })]],
SmartBulb: ["Tech", () => [B(gray, R(38, 70, 24, 20, 7)), B(violet, "M50 8C70 8 82 22 82 39C82 54 68 60 66 72H34C32 60 18 54 18 39C18 22 30 8 50 8Z"), UL(white, "M32 38Q50 22 68 38M40 47Q50 38 60 47", { w: 4.5 }), U(white, C(50, 56, 3.6), { h: 0.06 })]],
// ===== Hearts
PinkHeart: ["Hearts", () => [B(pink, Ht(50, 51), { w: 3 })]],
PuffyHeart: ["Hearts", () => [B(red2, Ht(50, 51), { w: 3, h: 0.5, r: 0.6 })]],
BrokenHeart: ["Hearts", () => [B(red, "M44 86C20 68 7 52 7 34C7 21 17 12 28 12C37 12 43 17 46 23L38 38L50 50L40 64Z", { w: 2 }), B(red, "M56 86C80 68 93 52 93 34C93 21 83 12 72 12C64 12 58 16 55 21L48 37L61 50L50 65Z", { w: 2 })]],
ArrowHeart: ["Hearts", () => [BL(tan, L(10, 84, 90, 16), { w: 5, h: 0.24 }), B(red, Ht(50, 51, 0.82), { w: 3, h: 0.4 }), B(yellow, P(94, 11, 90, 27, 78, 15), { w: 4 }), B(white, P(18, 77, 6, 76, 4, 88, 12, 94, 22, 84), { w: 3, h: 0.28 }), BL(tan, L(62, 40.5, 78, 27), { w: 5, h: 0.5 })]],
TwoHearts: ["Hearts", () => [B(pink, Ht(37, 42, 0.72, -10), { w: 3 }), B(red, Ht(70, 69, 0.5, 12), { w: 3, h: 0.44 })]],
HeartTrio: ["Hearts", () => [B(pink, Ht(24, 58, 0.44, -18), { w: 3 }), B(coral, Ht(74, 72, 0.4, 14), { w: 3, h: 0.34 }), B(red, Ht(56, 32, 0.58, 8), { w: 3, h: 0.42 })]],
SparkleHeart: ["Hearts", () => [B(pink, Ht(48, 54, 0.88), { w: 3 }), B(lemon, St(83, 20, 14) + St(14, 82, 11), { w: 3, h: 0.44 }), U(white, St(37, 44, 10), { h: 0.07 })]],
WingedHeart: ["Hearts", () => [B(white, "M34 40C26 24 12 20 3 26Q6 36 12 38Q8 42 12 50Q16 54 20 52Q20 60 36 62ZM66 40C74 24 88 20 97 26Q94 36 88 38Q92 42 88 50Q84 54 80 52Q80 60 64 62Z", { w: 2, h: 0.26 }), B(red, Ht(50, 54, 0.62), { w: 3, h: 0.44 })]],
LockHeart: ["Hearts", () => [BL(silver, "M34 32V24Q34 8 50 8Q66 8 66 24V32", { w: 9 }), B(red, Ht(50, 58, 0.86), { w: 3, h: 0.42 }), I(wine, "M50 48a6 6 0 0 1 3.5 10.8L55 68H45L46.500 58.800A6 6 0 0 1 50 48Z", { h: 0.12 })]],
KeyHeart: ["Hearts", () => [BL(yellow, L(50, 48, 50, 90) + L(50, 88, 64, 88) + L(50, 75, 60, 75), { w: 9 }), BL(yellow, Ht(50, 30, 0.54), { w: 10, h: 0.32 })]],
BandageHeart: ["Hearts", heart(UL(sand, L(33, 62, 67, 38), { w: 17, h: 0.09 }), UL(cream, L(46, 53, 54, 47), { w: 13, h: 0.03 }), U(brown, C(35, 57, 1.4) + C(39, 62, 1.4) + C(62, 38, 1.4) + C(66, 43, 1.4), { h: 0.02 }))],
FireHeart: ["Hearts", () => [B(orange, "M50 88C24 74 8 58 10 38Q14 42 20 42Q16 24 30 8Q32 22 42 26Q46 10 58 4Q58 18 68 24Q78 20 78 10Q90 24 86 42Q90 42 92 36C96 58 76 74 50 88Z", { w: 2, h: 0.28 }), B(red, Ht(50, 60, 0.6), { w: 3, h: 0.44 })]],
CrownHeart: ["Hearts", () => [B(red, Ht(50, 62, 0.76), { w: 3 }), B(yellow, P(30, 32, 27, 12, 40, 21, 50, 8, 60, 21, 73, 12, 70, 32), { w: 5, h: 0.44 }), U(blue, C(50, 27, 3.4))]],
StripedHeart: ["Hearts", heart(U(white, P(-10, 34, 110, 14, 110, 24, -10, 44) + P(-10, 56, 110, 36, 110, 46, -10, 66) + P(-10, 78, 110, 58, 110, 68, -10, 88), { h: 0.03 }))],
DottedHeart: ["Hearts", () => [B(pink, Ht(50, 51), { w: 3 }), U(white, [[30, 28], [50, 38], [70, 28], [22, 44], [38, 50], [62, 50], [78, 44], [50, 62], [34, 66], [66, 66], [50, 78]].map(([x, y]) => C(x, y, 4)).join(""), { h: 0.04 })]],
RainbowHeart: ["Hearts", () => [B(red, Ht(50, 51), { w: 3 }), ...[orange, yellow, green, blue, violet].map((c, i) => U(c, `M0 ${26 + i * 13}H100V100H0Z`, { h: 0.006 }))]],
PixelHeart: ["Hearts", () => [B(red, [[2, 0], [3, 0], [6, 0], [7, 0], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [3, 5], [4, 5], [5, 5], [6, 5], [4, 6], [5, 6]].map(([x, y]) => R(x * 10.4 - 2, 13 + y * 10.4, 11, 11)).join(""), { h: 0.26, r: 0.07 }), U(white, R(19, 24, 10, 10, 1), { h: 0.05 })]],
HeartBeat: ["Hearts", heart(UL(white, L(6, 48, 30, 48, 38, 32, 50, 66, 59, 42, 64, 48, 94, 48), { w: 5, h: 0.07 }))],
HeartRing: ["Hearts", () => [BL(yellow, C(50, 64, 24), { w: 8 }), B(red, Ht(50, 26, 0.5), { w: 4, h: 0.46 })]],
HeartOutline: ["Hearts", () => [BL(red, Ht(50, 51, 0.92), { w: 13 })]],
HeartFrame: ["Hearts", () => [B(red, Ht(50, 51), { w: 3, h: 0.24 }), U(blush, Ht(50, 50, 0.72), { h: 0.06 }), U(red, Ht(50, 49, 0.42), { h: 0.1 })]],
HeartLetter: ["Hearts", () => [B(blush, R(8, 22, 84, 60, 11)), U(white, "M13 26L44 51Q50 56 56 51L87 26Q84 22 79 22H21Q16 22 13 26Z", { h: 0.09 }), B(red, Ht(50, 56, 0.34), { w: 3, h: 0.5 })]],
HeartBalloon: ["Hearts", () => [BL(silver, "M50 74Q42 84 52 93", { w: 3 }), B(red, P(50, 68, 56, 77, 44, 77), { w: 3 }), B(red, Ht(50, 38, 0.82), { w: 3, h: 0.42, r: 0.5 })]],
HeartLollipop: ["Hearts", () => [BL(white, L(50, 62, 50, 93), { w: 6 }), B(pink, Ht(50, 38, 0.8), { w: 3 }), IL(red, Ht(50, 37, 0.5), { w: 3.4, h: 0.05 })]],
DripHeart: ["Hearts", () => [B(red, Ht(50, 45, 0.88), { w: 3 }), BL(red, L(33, 56, 33, 76) + L(50, 70, 50, 92) + L(66, 58, 66, 70), { w: 9 })]],
HalfHeart: ["Hearts", () => [B(silver, Ht(50, 51), { w: 3 }), U(red, R(-5, 0, 55, 100), { h: 0.05 })]],
GemHeart: ["Hearts", () => [B(pink, Ht(50, 51), { w: 3 }), IL("#C23A7C", "M11 36H89M30 14L24 36L50 86L76 36L70 14M30 14L50 36L70 14M37 36L50 26L63 36L50 86Z", { w: 2.2, h: 0.06 })]],
SmileHeart: ["Hearts", heart(U(wine, E(36, 41, 4, 5.4) + E(64, 41, 4, 5.4), { h: 0.06 }), line("M36 55Q50 67 64 55", 4.4, wine))],
GrowHeart: ["Hearts", () => [BL(green, "M50 90V46M50 74Q34 74 28 62M50 66Q64 66 70 56", { w: 6 }), B(green, leafD(36, 73, 18, 54, 7) + leafD(62, 65, 82, 50, -7), { w: 2 }), B(red, Ht(50, 30, 0.58), { w: 3, h: 0.42 })]],
BowHeart: ["Hearts", heart(U(white, R(-5, 42, 110, 11), { h: 0.05 }), U(white, "M50 47C34 30 24 34 26 47C24 60 34 64 50 47ZM50 47C66 30 76 34 74 47C76 60 66 64 50 47Z", { h: 0.1, w: 3 }), U(silver, C(50, 47, 6), { h: 0.1 }))],
PuzzleHeart: ["Hearts", () => [B(red, Ht(50, 51), { w: 3 }), U(violet, "M50 0H100V100H50V62A8 8 0 0 0 50 46V36Z", { h: 0.03 }), U(red, C(53, 52, 8), { h: 0.03 }), IL(wine, "M50 20V43A9 9 0 1 1 50 61V90", { w: 2.6, h: 0.09 })]],
})
for (const n of ["Apple", "Cherry", "Strawberry", "Banana", "Orange", "Melon", "Grapes", "Lemon", "Pear", "Avocado", "Pineapple"]) SHAPES[n][0] = "Fruits"
for (const n of ["Headphones", "Microphone", "Gamepad", "Laptop", "Screen", "Battery", "Phone", "Camera"]) SHAPES[n][0] = "Tech"

// 193 UN members, 2 observer states, Kosovo and Taiwan
const FLAGS: Record<string, string> = {"af": "Afghanistan", "al": "Albania", "dz": "Algeria", "ad": "Andorra", "ao": "Angola", "ag": "Antigua and Barbuda", "ar": "Argentina", "am": "Armenia", "au": "Australia", "at": "Austria", "az": "Azerbaijan", "bs": "Bahamas", "bh": "Bahrain", "bd": "Bangladesh", "bb": "Barbados", "by": "Belarus", "be": "Belgium", "bz": "Belize", "bj": "Benin", "bt": "Bhutan", "bo": "Bolivia", "ba": "Bosnia and Herzegovina", "bw": "Botswana", "br": "Brazil", "bn": "Brunei", "bg": "Bulgaria", "bf": "Burkina Faso", "bi": "Burundi", "cv": "Cabo Verde", "kh": "Cambodia", "cm": "Cameroon", "ca": "Canada", "cf": "Central African Republic", "td": "Chad", "cl": "Chile", "cn": "China", "co": "Colombia", "km": "Comoros", "cg": "Congo", "cr": "Costa Rica", "ci": "Côte d'Ivoire", "hr": "Croatia", "cu": "Cuba", "cy": "Cyprus", "cz": "Czechia", "cd": "DR Congo", "dk": "Denmark", "dj": "Djibouti", "dm": "Dominica", "do": "Dominican Republic", "ec": "Ecuador", "eg": "Egypt", "sv": "El Salvador", "gq": "Equatorial Guinea", "er": "Eritrea", "ee": "Estonia", "sz": "Eswatini", "et": "Ethiopia", "fj": "Fiji", "fi": "Finland", "fr": "France", "ga": "Gabon", "gm": "Gambia", "ge": "Georgia", "de": "Germany", "gh": "Ghana", "gr": "Greece", "gd": "Grenada", "gt": "Guatemala", "gn": "Guinea", "gw": "Guinea-Bissau", "gy": "Guyana", "ht": "Haiti", "hn": "Honduras", "hu": "Hungary", "is": "Iceland", "in": "India", "id": "Indonesia", "ir": "Iran", "iq": "Iraq", "ie": "Ireland", "il": "Israel", "it": "Italy", "jm": "Jamaica", "jp": "Japan", "jo": "Jordan", "kz": "Kazakhstan", "ke": "Kenya", "ki": "Kiribati", "xk": "Kosovo", "kw": "Kuwait", "kg": "Kyrgyzstan", "la": "Laos", "lv": "Latvia", "lb": "Lebanon", "ls": "Lesotho", "lr": "Liberia", "ly": "Libya", "li": "Liechtenstein", "lt": "Lithuania", "lu": "Luxembourg", "mg": "Madagascar", "mw": "Malawi", "my": "Malaysia", "mv": "Maldives", "ml": "Mali", "mt": "Malta", "mh": "Marshall Islands", "mr": "Mauritania", "mu": "Mauritius", "mx": "Mexico", "fm": "Micronesia", "md": "Moldova", "mc": "Monaco", "mn": "Mongolia", "me": "Montenegro", "ma": "Morocco", "mz": "Mozambique", "mm": "Myanmar", "na": "Namibia", "nr": "Nauru", "np": "Nepal", "nl": "Netherlands", "nz": "New Zealand", "ni": "Nicaragua", "ne": "Niger", "ng": "Nigeria", "kp": "North Korea", "mk": "North Macedonia", "no": "Norway", "om": "Oman", "pk": "Pakistan", "pw": "Palau", "ps": "Palestine", "pa": "Panama", "pg": "Papua New Guinea", "py": "Paraguay", "pe": "Peru", "ph": "Philippines", "pl": "Poland", "pt": "Portugal", "qa": "Qatar", "ro": "Romania", "ru": "Russia", "rw": "Rwanda", "kn": "Saint Kitts and Nevis", "lc": "Saint Lucia", "vc": "Saint Vincent and the Grenadines", "ws": "Samoa", "sm": "San Marino", "st": "Sao Tome and Principe", "sa": "Saudi Arabia", "sn": "Senegal", "rs": "Serbia", "sc": "Seychelles", "sl": "Sierra Leone", "sg": "Singapore", "sk": "Slovakia", "si": "Slovenia", "sb": "Solomon Islands", "so": "Somalia", "za": "South Africa", "kr": "South Korea", "ss": "South Sudan", "es": "Spain", "lk": "Sri Lanka", "sd": "Sudan", "sr": "Suriname", "se": "Sweden", "ch": "Switzerland", "sy": "Syria", "tw": "Taiwan", "tj": "Tajikistan", "tz": "Tanzania", "th": "Thailand", "tl": "Timor-Leste", "tg": "Togo", "to": "Tonga", "tt": "Trinidad and Tobago", "tn": "Tunisia", "tr": "Türkiye", "tm": "Turkmenistan", "tv": "Tuvalu", "ug": "Uganda", "ua": "Ukraine", "ae": "United Arab Emirates", "gb": "United Kingdom", "us": "United States", "uy": "Uruguay", "uz": "Uzbekistan", "vu": "Vanuatu", "va": "Vatican City", "ve": "Venezuela", "vn": "Vietnam", "ye": "Yemen", "zm": "Zambia", "zw": "Zimbabwe"}

// ---------- one shared studio draws every jelly on the page, so 100 of them still use a single 3D context ----------
interface Studio { cv: HTMLCanvasElement; gl: WebGL2RenderingContext; u: Record<string, WebGLUniformLocation | null> }
let studio: Studio | null | undefined
const J_UNIFORMS = ["uSpan", "uTime", "uSquash", "uDentAmt", "uHover", "uShadow", "uSplit", "uSeed", "uPx", "uClear", "uTrue", "uTilt", "uGrab", "uPull", "uDent", "uWob", "uStir", "uPass", "uArt", "uForm", "uTint", "uC1", "uC2", "uC3"]
function getStudio(): Studio | null {
    if (studio !== undefined && !(studio && studio.gl.isContextLost())) return studio
    forms.clear()
    const cv = document.createElement("canvas"), gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" })
    if (!gl) return (studio = null)
    const prog = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, J_VERT], [gl.FRAGMENT_SHADER, J_FRAG]] as [number, string][]) {
        const sh = gl.createShader(type)!
        gl.shaderSource(sh, src); gl.compileShader(sh)
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) { console.error("Jelly shader:", gl.getShaderInfoLog(sh)); return (studio = null) }
        gl.attachShader(prog, sh)
    }
    gl.bindAttribLocation(prog, 0, "a"); gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return (studio = null)
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const u: Record<string, WebGLUniformLocation | null> = {}
    for (const n of J_UNIFORMS) u[n] = gl.getUniformLocation(prog, n)
    gl.uniform1i(u.uForm, 0); gl.uniform1i(u.uTint, 1)
    return (studio = { cv, gl, u })
}
const forms = new Map<string, { form: WebGLTexture; tint: WebGLTexture }>()
function getForm(st: Studio, key: string, make: () => Form) {
    const old = forms.get(key)
    if (old) { forms.delete(key); forms.set(key, old); return old }
    const { gl } = st, made = make(), tex = () => {
        const t = gl.createTexture()!
        gl.bindTexture(gl.TEXTURE_2D, t)
        for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        return t
    }
    gl.activeTexture(gl.TEXTURE0)
    const form = tex()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, GRID, GRID, 0, gl.RG, gl.FLOAT, made.form)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    const tint = tex()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, made.tint)
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    const f = { form, tint }
    forms.set(key, f)
    // keep the last 90 objects ready, let the oldest go
    if (forms.size > 90) { const [k, o] = forms.entries().next().value!; gl.deleteTexture(o.form); gl.deleteTexture(o.tint); forms.delete(k) }
    return f
}
const ROOM = 1.5 // the canvas is this much larger than the object, for stretch and shadow
interface Look { art: number; c: RGB[]; shadow: number; split: number; clear: number; seed: number; tilt: number; exact?: boolean }
function drawJelly(out: HTMLCanvasElement, key: string, make: () => Form, s: JellyState, time: number, turn: number[], look: Look) {
    const st = getStudio(), ctx = out.getContext("2d")
    if (!st || !ctx || !out.width) return false
    const { gl, u, cv } = st, n = out.width, f = getForm(st, key, make)
    if (cv.width < n || cv.height < n) cv.width = cv.height = n
    gl.viewport(0, 0, n, n); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, n, n)
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, f.form)
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, f.tint)
    gl.uniform1f(u.uSpan, ROOM); gl.uniform1f(u.uPx, (2 * ROOM) / n); gl.uniform1f(u.uTime, time)
    gl.uniform1f(u.uSquash, Math.max(-0.3, Math.min(0.62, s.press))); gl.uniform1f(u.uDentAmt, s.dentA)
    gl.uniform2f(u.uGrab, s.grab[0], s.grab[1]); gl.uniform2f(u.uPull, s.pull[0], s.pull[1])
    gl.uniform2f(u.uDent, s.dent[0], s.dent[1]); gl.uniform2f(u.uWob, s.wob[0], s.wob[1])
    gl.uniform4fv(u.uStir, new Float32Array(s.stir.flat())); gl.uniform1f(u.uHover, s.hover)
    gl.uniform2f(u.uTilt, look.tilt + turn[1], turn[0])
    gl.uniform1f(u.uShadow, look.shadow); gl.uniform1f(u.uSplit, look.split); gl.uniform1f(u.uClear, look.clear); gl.uniform1f(u.uSeed, look.seed); gl.uniform1f(u.uTrue, look.exact ? 0.9 : 0)
    gl.uniform1i(u.uArt, look.art)
    gl.uniform3fv(u.uC1, look.c[0]); gl.uniform3fv(u.uC2, look.c[1]); gl.uniform3fv(u.uC3, look.c[2])
    for (let p = look.shadow > 0 ? 0 : 1; p < 2; p++) { gl.uniform1i(u.uPass, p); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }
    ctx.clearRect(0, 0, n, n)
    ctx.drawImage(cv, 0, cv.height - n, n, n, 0, 0, n, n)
    return true
}

const NAMES = Object.keys(SHAPES)
const GROUPS = [...new Set(NAMES.map((n) => SHAPES[n][0])), "Flags"]
const keyOf = (g: string) => g.toLowerCase()
const inGroup = (g: string) => (g === "Flags" ? Object.keys(FLAGS) : NAMES.filter((n) => SHAPES[n][0] === g))
const titleOf = (n: string) => FLAGS[n] || n.replace(/([a-z])([A-Z])/g, "$1 $2")
// flag pictures, each loaded once
const pictures = new Map<string, Promise<HTMLCanvasElement>>()
function flagPicture(code: string) {
    let p = pictures.get(code)
    if (!p) { p = loadFlag(code); p.catch(() => pictures.delete(code)); pictures.set(code, p) }
    return p
}
// Flag pictures come from the open source flag-icons set (MIT licence)
const FLAG_URL = "https://cdn.jsdelivr.net/npm/flag-icons@7.10.0/flags/4x3/"
async function loadFlag(code: string) {
    const r = await fetch(FLAG_URL + code + ".svg")
    if (!r.ok) throw new Error("Flag not found: " + code)
    const svg = (await r.text()).replace("<svg", '<svg width="640" height="480"'), url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }))
    try {
        const img = new Image()
        img.src = url
        await img.decode()
        const c = document.createElement("canvas")
        c.width = 640; c.height = 480
        const x = c.getContext("2d")!
        x.fillStyle = "#fff"; x.fillRect(0, 0, 640, 480) // Nepal has a flag that is not a rectangle
        x.drawImage(img, 0, 0, 640, 480)
        return c
    } finally { URL.revokeObjectURL(url) }
}

const ARTWORK = ["beam", "contour", "marble", "prism", "smoke"]
/** Turns a multi colour object into shades of one colour. Parts that were lighter stay lighter. */
function shadesOf(color: string, parts: Part[]) {
    const to = readColor(color, [0.18, 0.36, 1]), lum = (v: string) => { const c = readColor(v, [0.5, 0.5, 0.5]); return c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1 }
    const main = parts.filter((p) => p.m === "body").sort((a, b) => b.d.length - a.d.length)[0] || parts[0], base = lum(main.c)
    return (v: string) => { const f = lum(v) - base, k = Math.min(0.85, Math.abs(f) * 1.35); return "rgb(" + to.map((c) => Math.round(255 * (c + ((f > 0 ? 1 : 0.06) - c) * k))).join(",") + ")" }
}
// one loop for the whole page: only jelly that moves is drawn again
const moving = new Set<(now: number) => boolean>(), firsts: (() => void)[] = []
let loop = 0
const tick = (now: number) => {
    loop = 0
    const t = performance.now()
    while (firsts.length && performance.now() - t < 9) firsts.shift()!()
    for (const f of [...moving]) if (!f(now)) moving.delete(f)
    if (moving.size || firsts.length) loop = requestAnimationFrame(tick)
}
const run = () => { if (!loop) loop = requestAnimationFrame(tick) }

interface Props {
    object?: string // from code: any object name or country code
    group: string; flagShape: string
    [pick: string]: any
    material: { style: string; color: string; color2: string; color3: string; clear: number; rainbow: number; shadow: number }
    jelly: { softness: number; bounce: number; stretch: number }
    motion: { tilt: number; float: boolean; flow: boolean }
    label: string; link: string; newTab: boolean; sound: boolean; volume: number
    onTap?: () => void
    style?: React.CSSProperties
}

/**
 * Jelly Object
 * A library of soft 3D jelly objects. Pick one from the list, then press, pull and shake it.
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 * @framerIntrinsicWidth 160
 * @framerIntrinsicHeight 160
 */
export default function JellyObject(input: Partial<Props>) {
    const props = { ...DEFAULTS, ...input } as Props
    const picked = props.object || props[keyOf(props.group)] || inGroup(props.group)[0], object = SHAPES[picked] || FLAGS[picked] ? picked : "Star", flag = !!FLAGS[object], flagShape = props.flagShape
    const material = { ...DEFAULTS.material, ...props.material }, jelly = { ...DEFAULTS.jelly, ...props.jelly }, motion = { ...DEFAULTS.motion, ...props.motion }
    const { label, link, newTab, sound, volume, onTap, style } = props
    const isStatic = useIsStaticRenderer()
    const box = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null)
    const state = useRef<JellyState>(newState()), turn = useRef({ now: [0, 0], to: [0, 0] }), wake = useRef<() => void>(() => {})
    const [failed, setFailed] = useState(false)
    const key = JSON.stringify([object, flag && flagShape, material, jelly, motion, isStatic])

    useEffect(() => {
        const el = box.current, cv = canvas.current
        if (!el || !cv) return
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches, s = state.current, art = ARTWORK.indexOf(material.style) + 1, one = material.style === "one"
        const look: Look = {
            art, c: [readColor(material.color, [0.12, 0.3, 1]), readColor(material.color2, [0.3, 0.5, 1]), readColor(material.color3, [0.8, 0.9, 1])],
            shadow: material.shadow, split: material.rainbow, clear: material.clear, seed: (NAMES.indexOf(object) + 1) % 17, tilt: flag ? 0.26 : 0.34, exact: flag && !one,
        }
        let picture: HTMLCanvasElement | null = null
        const make = () => { if (flag) return flagForm(flagShape, picture!); const parts = SHAPES[object][1](); return buildForm(parts, one ? shadesOf(material.color, parts) : undefined) }
        const id = object + (flag ? flagShape : one ? material.color : "")
        let size = 0, seen = false, ready = false, last = 0, clock = look.seed, drawn = 0, gone = false
        const measure = () => {
            size = Math.min(el.offsetWidth, el.offsetHeight)
            const px = Math.min(1100, Math.round(size * ROOM * Math.min(3, Math.max(2, (window.devicePixelRatio || 1) * 1.3)))), css = size * ROOM + "px"
            if (cv.width !== px) cv.width = cv.height = px
            cv.style.width = cv.style.height = css
        }
        const draw = () => { if (size > 0 && !drawJelly(cv, id, make, s, clock, turn.current.now, look)) setFailed(true) }
        const live = motion.float || (motion.flow && art > 0)
        const step = (now: number) => {
            if (gone || !seen) return false
            const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000 || 0.016)), t = turn.current
            last = now
            stepState(s, dt, 520 - 400 * jelly.softness, 26 - 21 * jelly.bounce)
            if (!calm) clock += dt
            const goal = motion.float && !calm && s.hoverT === 0 ? [Math.sin(clock * 0.9) * 0.22, Math.sin(clock * 0.7 + 1) * 0.10] : t.to
            let off = 0
            for (let i = 0; i < 2; i++) { t.now[i] += (goal[i] - t.now[i]) * Math.min(1, dt * 7); off += Math.abs(goal[i] - t.now[i]) }
            const busy = isMoving(s) || off > 0.003
            // slow drifting needs only 30 pictures a second
            if (busy || now - drawn > 32) { draw(); drawn = now }
            return busy || (live && !calm)
        }
        const start = () => { if (!ready || !seen || isStatic) return; if (!moving.has(step)) { last = performance.now(); moving.add(step) } run() }
        wake.current = start
        measure()
        const first = () => { if (gone || !seen) return; measure(); draw(); ready = true; cv.style.opacity = "1"; start() }
        const queue = () => { if (!gone && seen && !ready && !firsts.includes(first)) { firsts.push(first); run() } }
        const io = new IntersectionObserver(([e]) => {
            seen = e.isIntersecting
            // far off screen it gives its memory back
            if (!seen) { if (ready) { ready = false; cv.style.opacity = "0"; cv.width = cv.height = 0 } return }
            if (ready) start()
            else if (flag && !picture) flagPicture(object).then((p) => { picture = p; queue() }).catch(() => { if (!gone) setFailed(true) })
            else queue()
        }, { rootMargin: "300px" })
        io.observe(el)
        const ro = new ResizeObserver(() => { const old = cv.width; if (!ready) return; measure(); if (old !== cv.width) draw() })
        ro.observe(el)
        return () => { gone = true; moving.delete(step); const i = firsts.indexOf(first); if (i >= 0) firsts.splice(i, 1); io.disconnect(); ro.disconnect() }
    }, [key])

    const drag = useRef<{ x: number; y: number; lx: number; ly: number; moved: number } | null>(null), blocked = useRef(false)
    const pitch = 165 + ((NAMES.indexOf(object) + 1) % 8) * 14
    const place = (e: React.PointerEvent<HTMLElement>) => {
        const b = e.currentTarget.getBoundingClientRect(), q = 2 / Math.min(b.width, b.height)
        return { q, at: [(e.clientX - b.left - b.width / 2) * q, -(e.clientY - b.top - b.height / 2) * q] }
    }
    const lean = (at: number[]) => { turn.current.to = [at[0] * 0.34 * motion.tilt, at[1] * 0.20 * motion.tilt] }
    const down = (e: React.PointerEvent<HTMLElement>) => {
        if (e.button !== 0) return
        const s = state.current, { at } = place(e)
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch {}
        drag.current = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: 0 }; blocked.current = false
        s.hoverT = 1; s.pressT = 0.46; s.dentT = 0.15; s.dent = at.slice(); s.grab = at.slice()
        lean(at)
        if (sound) pop(volume, pitch, false)
        wake.current()
    }
    const move = (e: React.PointerEvent<HTMLElement>) => {
        const s = state.current, { q, at } = place(e), d = drag.current
        if (d) {
            const dx = (e.clientX - d.x) * q, dy = -(e.clientY - d.y) * q, len = Math.hypot(dx, dy), max = 0.5 * jelly.stretch
            d.moved = Math.max(d.moved, Math.hypot(e.clientX - d.x, e.clientY - d.y))
            const f = len > 0 ? (max * (1 - Math.exp(-len / Math.max(0.01, max)))) / len : 0
            s.pullT = [dx * f, dy * f]
            if (d.moved > 6) { s.pressT = 0.12; s.dentT = 0.05 }
            const mx = (e.clientX - d.lx) * q, my = -(e.clientY - d.ly) * q
            if (Math.hypot(mx, my) > 0.12) {
                s.stirI = (s.stirI + 1) % 4
                s.stir[s.stirI] = [at[0], at[1], Math.max(-0.6, Math.min(0.6, mx * 1.8)), Math.max(-0.6, Math.min(0.6, my * 1.8))]
                d.lx = e.clientX; d.ly = e.clientY
            }
        } else if (e.pointerType === "mouse") { s.dent = at.slice(); s.dentT = 0.05; lean(at) }
        wake.current()
    }
    const up = (e: React.PointerEvent<HTMLElement>) => {
        const s = state.current
        if (!drag.current) return
        blocked.current = drag.current.moved > 6; drag.current = null
        s.pressT = 0; s.dentT = 0; s.pullT = [0, 0]; s.wobV[0] += s.pull[0] * 8 + 0.5; s.wobV[1] += s.pull[1] * 6
        if (e.pointerType !== "mouse") { s.hoverT = 0; turn.current.to = [0, 0] }
        if (sound) pop(volume * 0.7, pitch, true)
        wake.current()
    }
    const enter = (e: React.PointerEvent) => { if (e.pointerType !== "mouse") return; const s = state.current; s.hoverT = 1; s.wobV[0] += 1.1; wake.current() }
    const leave = () => { if (drag.current) return; const s = state.current; s.hoverT = 0; s.dentT = 0; turn.current.to = [0, 0]; wake.current() }
    const Tag: any = link ? "a" : "div"
    return (
        <Tag
            ref={box} href={link || undefined} target={link && newTab ? "_blank" : undefined} rel={link && newTab ? "noopener noreferrer" : undefined}
            role={link ? undefined : "button"} tabIndex={0} aria-label={label || titleOf(object)} draggable={false}
            onDragStart={(e: any) => e.preventDefault()}
            onPointerEnter={enter} onPointerLeave={leave} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            onKeyDown={(e: any) => { if (e.repeat || (e.key !== " " && e.key !== "Enter")) return; state.current.pressT = 0.46; if (sound) pop(volume, pitch, false); wake.current(); if (e.key === " ") { e.preventDefault(); if (link) e.currentTarget.click() } if (!link) onTap?.() }}
            onKeyUp={() => { state.current.pressT = 0; wake.current() }}
            onBlur={() => { state.current.pressT = 0; wake.current() }}
            onClick={(e: any) => { if (blocked.current) { e.preventDefault(); blocked.current = false } else onTap?.() }}
            style={{ width: 160, height: 160, ...style, position: "relative", display: "block", cursor: "pointer", touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none", WebkitTapHighlightColor: "transparent", WebkitTouchCallout: "none" } as any}
        >
            {failed
                ? <span style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", font: "500 14px Inter, sans-serif", color: "#555" }}>{titleOf(object)}</span>
                : <canvas ref={canvas} aria-hidden="true" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", maxWidth: "none", pointerEvents: "none", opacity: 0, transition: "opacity .25s" }} />}
        </Tag>
    )
}

const DEFAULTS: Omit<Props, "style"> = {
    group: "Essentials", flagShape: "waving", ...Object.fromEntries(GROUPS.map((g) => [keyOf(g), inGroup(g)[0]])), flags: "ca",
    material: { style: "original", color: "#1F4BFF", color2: "#5C8BFF", color3: "#CFE2FF", clear: 0, rainbow: 1, shadow: 1 },
    jelly: { softness: 0.6, bounce: 0.7, stretch: 1 },
    motion: { tilt: 1, float: false, flow: true },
    label: "", link: "", newTab: false, sound: false, volume: 0.5,
}
const amount = (title: string, defaultValue: number, max = 1) => ({ type: ControlType.Number, title, defaultValue, min: 0, max, step: 0.05 })
addPropertyControls(JellyObject, {
    group: { type: ControlType.Enum, title: "Group", options: GROUPS, defaultValue: "Essentials" },
    ...Object.fromEntries(GROUPS.map((g) => [keyOf(g), { type: ControlType.Enum, title: g === "Flags" ? "Country" : "Object", options: inGroup(g), optionTitles: inGroup(g).map(titleOf), defaultValue: g === "Flags" ? "ca" : inGroup(g)[0], hidden: (p: any) => p.group !== g }])),
    flagShape: { type: ControlType.Enum, title: "Flag Shape", options: FLAG_SHAPES, optionTitles: ["Waving", "Round", "Heart", "Block"], defaultValue: "waving", hidden: (p: any) => p.group !== "Flags" },
    material: { type: ControlType.Object, title: "Material", controls: {
        style: { type: ControlType.Enum, title: "Style", options: ["original", "one", ...ARTWORK], optionTitles: ["Original Colors", "One Color", "Beam", "Contour", "Marble", "Prism", "Smoke"], defaultValue: "original" },
        color: { type: ControlType.Color, title: "Color", defaultValue: "#1F4BFF", hidden: (p: any) => p.style === "original" },
        color2: { type: ControlType.Color, title: "Color 2", defaultValue: "#5C8BFF", hidden: (p: any) => !ARTWORK.includes(p.style) },
        color3: { type: ControlType.Color, title: "Light", defaultValue: "#CFE2FF", hidden: (p: any) => !ARTWORK.includes(p.style) },
        clear: amount("Clearness", 0), rainbow: amount("Rainbow Edge", 1, 3), shadow: amount("Shadow", 1, 2),
    } },
    jelly: { type: ControlType.Object, title: "Jelly", controls: { softness: amount("Softness", 0.6), bounce: amount("Bounce", 0.7), stretch: amount("Stretch", 1, 1.6) } },
    motion: { type: ControlType.Object, title: "Motion", controls: { tilt: amount("Hover Tilt", 1, 2), float: { type: ControlType.Boolean, title: "Float", defaultValue: false }, flow: { type: ControlType.Boolean, title: "Moving Art", defaultValue: true } } },
    label: { type: ControlType.String, title: "Label", placeholder: "For screen readers" },
    link: { type: ControlType.Link, title: "Link" },
    newTab: { type: ControlType.Boolean, title: "New Tab", defaultValue: false },
    sound: { type: ControlType.Boolean, title: "Sound", defaultValue: false },
    volume: { type: ControlType.Number, title: "Volume", defaultValue: 0.5, min: 0, max: 1, step: 0.05, hidden: (p: any) => !p.sound },
    onTap: { type: ControlType.EventHandler, title: "On Tap" },
} as any)
