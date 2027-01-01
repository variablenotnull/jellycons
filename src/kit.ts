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
