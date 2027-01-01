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
// size of the shape map and of the colour picture. Saved pictures use larger ones
let GRID = 256, PAINT = 512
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
        const S = D.slice(); soften(S, N, Math.round(((p.m === "body" ? 5 : 2) * N) / 256), 2)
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
    const tint = document.createElement("canvas"), T = PAINT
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
