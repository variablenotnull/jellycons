const NAMES = Object.keys(SHAPES)
const GROUPS = [...new Set(NAMES.map((n) => SHAPES[n][0])), "Flags"]
const inGroup = (g: string) => (g === "Flags" ? Object.keys(FLAGS) : NAMES.filter((n) => SHAPES[n][0] === g))
const titleOf = (n: string) => FLAGS[n] || n.replace(/([a-z])([A-Z])/g, "$1 $2")
const ARTWORK = ["beam", "contour", "marble", "prism", "smoke"]
const LOOKS = ["original", "one", ...ARTWORK]
// "fire heart", "FireHeart", "fire-heart", "Canada" and "ca" all find the right object
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]/g, "")
const index = new Map<string, string>()
for (const c in FLAGS) index.set(plain(FLAGS[c]), c)
for (const c in FLAGS) index.set(c, c)
for (const n of NAMES) index.set(plain(n), n)
const find = (s: string | null) => index.get(plain(s || "")) || "Star"
function shadesOf(color: string, parts: Part[]) {
    const to = readColor(color, [0.18, 0.36, 1]), lum = (v: string) => { const c = readColor(v, [0.5, 0.5, 0.5]); return c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1 }
    const main = parts.filter((p) => p.m === "body").sort((a, b) => b.d.length - a.d.length)[0] || parts[0], base = lum(main.c)
    return (v: string) => { const f = lum(v) - base, k = Math.min(0.85, Math.abs(f) * 1.35); return "rgb(" + to.map((c) => Math.round(255 * (c + ((f > 0 ? 1 : 0.06) - c) * k))).join(",") + ")" }
}
// all flags come in one picture that sits next to this script
//@@FLAGS@@
let sheet: Promise<HTMLImageElement> | null = null
const pictures = new Map<string, HTMLCanvasElement>()
async function flagPicture(code: string) {
    const old = pictures.get(code)
    if (old) return old
    sheet = sheet || (async () => { const m = new Image(); m.crossOrigin = "anonymous"; m.src = await flagSheet(); await m.decode(); return m })()
    const m = await sheet.catch((e) => { sheet = null; throw e }), i = Object.keys(FLAGS).indexOf(code), c = document.createElement("canvas")
    c.width = 560; c.height = 420
    const x = c.getContext("2d")!
    x.imageSmoothingQuality = "high"
    x.drawImage(m, (i % 14) * 280 + 0.5, Math.floor(i / 14) * 210 + 0.5, 279, 209, 0, 0, 560, 420)
    pictures.set(code, c)
    return c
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

// reading a colour is slow, so each one is read once
const colors = new Map<string, RGB>()
const colorOf = (v: string, d: RGB) => { let c = colors.get(v); if (!c) { c = readColor(v, d); if (!v.startsWith("var(")) colors.set(v, c) } return c }
// the same text always gives the same object
function pickFor(seed: string, from: string | null) {
    const wanted = (from || "Animals,Fruits,Nature").split(",").map((g) => GROUPS.find((x) => plain(x) === plain(g))).filter(Boolean) as string[], list = (wanted.length ? wanted : ["Animals"]).flatMap(inGroup)
    let h = 2166136261
    for (const c of seed.trim().toLowerCase()) h = Math.imul(h ^ c.codePointAt(0)!, 16777619)
    h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13
    return list[(h >>> 0) % list.length]
}
let sheetCss: CSSStyleSheet | null = null
interface Setup { name: string; look: Look; flag: boolean; shape: string; one: boolean; color: string }
function setupOf(get: (k: string) => string | null): Setup {
    const num = (k: string, d: number) => { const v = parseFloat(get(k) ?? ""); return isNaN(v) ? d : v }
    const name = get("name") || !get("seed") ? find(get("name")) : pickFor(get("seed")!, get("from")), flag = !!FLAGS[name], look = LOOKS.includes(get("look") || "") ? get("look")! : "original", one = look === "one", color = get("color") || "#1F4BFF"
    return {
        name, flag, one, color, shape: FLAG_SHAPES.includes(get("shape") || "") ? get("shape")! : "waving",
        look: {
            art: ARTWORK.indexOf(look) + 1, c: [colorOf(color, [0.12, 0.3, 1]), colorOf(get("color2") || "#5C8BFF", [0.3, 0.5, 1]), colorOf(get("light") || "#CFE2FF", [0.8, 0.9, 1])],
            shadow: num("shadow", 1), split: num("rainbow", 1), clear: num("clear", 0), seed: (NAMES.indexOf(name) + 1) % 17, tilt: flag ? 0.26 : 0.34, exact: flag && !one,
        },
    }
}
const keyOf = (s: Setup) => s.name + (s.flag ? s.shape : s.one ? s.color : "")
const formOf = (s: Setup, img?: HTMLCanvasElement) => () => { if (s.flag) return flagForm(s.shape, img!); const parts = SHAPES[s.name][1](); return buildForm(parts, s.one ? shadesOf(s.color, parts) : undefined) }

// servers have no HTMLElement, so importing the package there stays harmless
const Base = (typeof HTMLElement === "undefined" ? class {} : HTMLElement) as typeof HTMLElement
class JellyElement extends Base {
    static observedAttributes = ["name", "seed", "from", "size", "look", "color", "color2", "light", "shadow", "rainbow", "clear", "shape", "label", "still"]
    private cv = document.createElement("canvas")
    private s = newState()
    private set!: Setup
    private img: HTMLCanvasElement | undefined
    private turn = { now: [0, 0], to: [0, 0] }
    private seen = false
    private ready = false
    private last = 0
    private drawn = 0
    private clock = 0
    private version = 0
    private rough = false
    private held: { x: number; y: number; lx: number; ly: number; moved: number } | null = null
    private io?: IntersectionObserver
    private ro?: ResizeObserver
    constructor() {
        super()
        const root = this.attachShadow({ mode: "open" }), css = ":host{display:inline-block;position:relative;width:120px;aspect-ratio:1;cursor:pointer;touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;vertical-align:middle}:host([hidden]){display:none}:host([still]){cursor:inherit;touch-action:auto}canvas{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:none;pointer-events:none;opacity:0;transition:opacity .25s}"
        this.cv.setAttribute("aria-hidden", "true")
        this.cv.width = this.cv.height = 0 // an empty canvas is 300px wide and would stretch narrow pages
        // works on sites with strict security rules, where style tags are blocked
        try { if (!sheetCss) { sheetCss = new CSSStyleSheet(); sheetCss.replaceSync(css) } root.adoptedStyleSheets = [sheetCss] } catch { const s = document.createElement("style"); s.textContent = css; root.append(s) }
        root.append(this.cv)
        this.addEventListener("pointerenter", (e) => { if (e.pointerType !== "mouse" || this.asleep) return; this.s.hoverT = 1; this.s.wobV[0] += 1.1; this.wake() })
        this.addEventListener("pointerleave", () => { if (this.held) return; this.s.hoverT = 0; this.s.dentT = 0; this.turn.to = [0, 0]; this.wake() })
        this.addEventListener("pointerdown", this.down); this.addEventListener("pointermove", this.move)
        this.addEventListener("pointerup", this.up); this.addEventListener("pointercancel", this.up)
        // a pull is not a click
        this.addEventListener("click", (e) => { if (this.pulled) { this.pulled = false; e.stopImmediatePropagation(); e.preventDefault() } }, true)
        this.addEventListener("keydown", (e) => { if (this.asleep || e.repeat || (e.key !== " " && e.key !== "Enter")) return; this.s.pressT = 0.46; this.noise(false); this.wake(); if (e.key === " ") e.preventDefault(); this.click() })
        this.addEventListener("keyup", () => { this.s.pressT = 0; this.wake() }); this.addEventListener("blur", () => { this.s.pressT = 0; this.wake() })
        this.addEventListener("dragstart", (e) => e.preventDefault())
    }
    private pulled = false
    private get asleep() { return this.hasAttribute("still") }
    private num(k: string, d: number) { const v = parseFloat(this.getAttribute(k) ?? ""); return isNaN(v) ? d : v }
    private noise(up: boolean) { if (this.hasAttribute("sound")) pop(up ? 0.24 : 0.35, 165 + (this.set.look.seed % 8) * 14, up) }
    connectedCallback() {
        this.read()
        this.io = new IntersectionObserver(([e]) => {
            this.seen = e.isIntersecting
            // far off screen it gives its memory back
            if (!this.seen) { if (this.ready) { this.ready = false; this.cv.style.opacity = "0"; this.cv.width = this.cv.height = 0 } return }
            if (this.dirty) { this.dirty = false; this.read(); this.ready = false }
            if (this.ready) this.wake(); else this.queue()
        }, { rootMargin: "300px" })
        this.io.observe(this)
        this.ro = new ResizeObserver(() => { if (this.ready && this.measure()) this.draw() })
        this.ro.observe(this)
    }
    disconnectedCallback() { this.io?.disconnect(); this.ro?.disconnect(); moving.delete(this.step); this.ready = this.seen = false; this.version++; this.cv.width = this.cv.height = 0 }
    private late = false
    private dirty = false
    attributeChangedCallback() {
        if (!this.isConnected || this.late || !this.io) return
        // several changes in a row count as one, and hidden objects wait until they are seen
        this.late = true
        queueMicrotask(() => { this.late = false; if (!this.isConnected) return; if (this.seen) { this.read(); this.ready = false; this.queue() } else this.dirty = true })
    }
    private read() {
        this.set = setupOf((k) => this.getAttribute(k)); this.img = undefined; this.version++
        if (!this.clock) this.clock = this.set.look.seed
        const size = this.getAttribute("size")
        if (size) this.style.width = /^\d+(\.\d+)?$/.test(size) ? size + "px" : size
        if (this.asleep) { this.removeAttribute("tabindex"); this.setAttribute("role", "img") } else { if (!this.hasAttribute("tabindex")) this.tabIndex = 0; this.setAttribute("role", "button") }
        this.setAttribute("aria-label", this.getAttribute("label") || titleOf(this.set.name))
    }
    private queue() {
        const v = this.version, first = () => { if (v !== this.version || !this.seen) return; this.measure(); this.draw(); this.ready = true; this.cv.style.opacity = "1"; this.wake() }
        const go = () => { if (v === this.version) { firsts.push(first); run() } }
        if (this.set.flag && !this.img) flagPicture(this.set.name).then((p) => { if (v === this.version) { this.img = p; go() } }).catch(() => this.words())
        else go()
    }
    private measure() {
        const size = Math.min(this.offsetWidth, this.offsetHeight), px = Math.min(1200, Math.round(size * ROOM * Math.min(3, Math.max(1.5, window.devicePixelRatio || 1)))), changed = this.cv.width !== px
        if (changed) this.cv.width = this.cv.height = px
        this.cv.style.width = this.cv.style.height = size * ROOM + "px"
        return changed
    }
    // no 3D on this device: show the name instead of nothing
    private words() { this.cv.replaceWith(document.createTextNode(this.getAttribute("label") || titleOf(this.set.name))) }
    private draw(fine = 2) { if (this.cv.width && !drawJelly(this.cv, keyOf(this.set), formOf(this.set, this.img), this.s, this.clock, this.turn.now, this.set.look, fine)) this.words() }
    private step = (now: number) => {
        if (!this.seen || !this.ready) return false
        const dt = Math.max(0.001, Math.min(0.05, (now - this.last) / 1000 || 0.016)), t = this.turn, s = this.s, calm = matchMedia("(prefers-reduced-motion: reduce)").matches, float = this.hasAttribute("float"), flow = this.set.look.art > 0 && !this.hasAttribute("quiet")
        this.last = now
        stepState(s, dt, 520 - 400 * this.num("softness", 0.6), 26 - 21 * this.num("bounce", 0.7))
        if (!calm) this.clock += dt
        const goal = float && !calm && s.hoverT === 0 ? [Math.sin(this.clock * 0.9) * 0.22, Math.sin(this.clock * 0.7 + 1) * 0.1] : t.to
        let off = 0
        for (let i = 0; i < 2; i++) { t.now[i] += (goal[i] - t.now[i]) * Math.min(1, dt * 7); off += Math.abs(goal[i] - t.now[i]) }
        const busy = isMoving(s) || off > 0.003
        const live = (float || flow) && !calm
        // lighter while it moves, one fine picture when it comes to rest
        if (busy || live) { if (busy || now - this.drawn > 32) { this.draw(1.3); this.drawn = now; this.rough = true } }
        else if (this.rough) { this.draw(); this.rough = false }
        return busy || live
    }
    private wake() { if (!this.ready || !this.seen) return; if (!moving.has(this.step)) { this.last = performance.now(); moving.add(this.step) } run() }
    /** Squash it from your own code. */
    press(strength = 0.46) { this.s.pressT = 0; this.s.pressV += strength * 26; this.s.wobV[0] += strength * 4; this.wake() }
    private at(e: PointerEvent) { const b = this.getBoundingClientRect(), q = 2 / Math.min(b.width, b.height); return { q, p: [(e.clientX - b.left - b.width / 2) * q, -(e.clientY - b.top - b.height / 2) * q] } }
    private lean(p: number[]) { const k = this.num("tilt", 1); this.turn.to = [Math.max(-1, Math.min(1, p[0])) * 0.34 * k, Math.max(-1, Math.min(1, p[1])) * 0.2 * k] }
    private down = (e: PointerEvent) => {
        if (e.button !== 0 || this.asleep) return
        const s = this.s, { p } = this.at(e)
        try { this.setPointerCapture(e.pointerId) } catch {}
        this.held = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: 0 }; this.pulled = false
        s.hoverT = 1; s.pressT = 0.46; s.dentT = 0.15; s.dent = p.slice(); s.grab = p.slice()
        this.lean(p); this.noise(false); this.wake()
    }
    private move = (e: PointerEvent) => {
        if (this.asleep) return
        const s = this.s, d = this.held, { q, p } = this.at(e)
        if (d) {
            d.moved = Math.max(d.moved, Math.hypot(e.clientX - d.x, e.clientY - d.y))
            if (!this.hasAttribute("carry")) {
                const dx = (e.clientX - d.x) * q, dy = -(e.clientY - d.y) * q, len = Math.hypot(dx, dy), max = 0.5 * this.num("stretch", 1), f = len > 0 ? (max * (1 - Math.exp(-len / Math.max(0.01, max)))) / len : 0
                s.pullT = [dx * f, dy * f]
            }
            if (d.moved > 6) { s.pressT = 0.12; s.dentT = 0.05 }
            const mx = (e.clientX - d.lx) * q, my = -(e.clientY - d.ly) * q
            if (Math.hypot(mx, my) > 0.12) {
                const c = (v: number) => Math.max(-0.6, Math.min(0.6, v * 1.8))
                s.stirI = (s.stirI + 1) % 4; s.stir[s.stirI] = [p[0], p[1], c(mx), c(my)]; d.lx = e.clientX; d.ly = e.clientY
                if (this.hasAttribute("carry")) { s.wobV[0] += c(mx) * 2; s.wobV[1] += c(my) * 2 }
            }
        } else if (e.pointerType === "mouse") { s.dent = p.slice(); s.dentT = 0.05; this.lean(p) }
        this.wake()
    }
    private up = (e: PointerEvent) => {
        const s = this.s, d = this.held
        if (!d) return
        this.pulled = d.moved > 6; this.held = null
        s.pressT = 0; s.dentT = 0; s.pullT = [0, 0]; s.wobV[0] += s.pull[0] * 8 + 0.5; s.wobV[1] += s.pull[1] * 6
        if (e.pointerType !== "mouse") { s.hoverT = 0; this.turn.to = [0, 0] }
        this.noise(true); this.wake()
        if (!this.pulled) this.dispatchEvent(new CustomEvent("jelly-press", { bubbles: true, detail: { name: this.set.name } }))
    }
}
/** Draws one object into a picture, for example to save it as a PNG. */
async function picture(name: string, options: Record<string, string> = {}, size = 1024) {
    const set = setupOf((k) => (k === "name" ? name : options[k] ?? null)), c = document.createElement("canvas")
    c.width = c.height = Math.min(2048, size)
    const flag = set.flag ? await flagPicture(set.name) : undefined
    inDetail(keyOf(set), (key) => drawJelly(c, key, formOf(set, flag), newState(), set.look.seed, [0, 0], set.look, 2))
    return c
}
if (typeof customElements !== "undefined" && !customElements.get("jelly-object")) customElements.define("jelly-object", JellyElement)
//@@EXPORT@@
