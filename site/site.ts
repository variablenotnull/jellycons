type El = HTMLElement & { press?: (n?: number) => void }
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as unknown as T
const J = (window as any).Jelly as { groups: string[]; list: (g: string) => string[]; title: (n: string) => string; looks: string[]; shapes: string[]; find: (s: string) => string; picture: (n: string, o: Record<string, string>, size?: number) => Promise<HTMLCanvasElement> }
const page = document.body.dataset.page, calm = matchMedia("(prefers-reduced-motion: reduce)").matches
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;")
// in a preview the address is not the real one yet
const preview = !/^https?:$/.test(location.protocol) || /claudeusercontent|claude\.ai|localhost|127\.0\.0\.1/.test(location.hostname)
const home = preview ? "https://your-site.com/" : new URL(".", location.href).href
const NPM = document.documentElement.dataset.npm || "jellybox"
const script = `<script src="${home}jelly.js" defer></script>`
const make = (name: string, attrs: Record<string, string> = {}) => { const e = document.createElement("jelly-object") as El; for (const [k, v] of Object.entries({ name, ...attrs })) e.setAttribute(k, v); return e }
const nice = (n: string) => (/^[a-z]{2}$/.test(n) ? J.title(n) : n)
const paint = (code: string) => esc(code).replace(/(&lt;\/?)([\w-]+)/g, '$1<span class="t">$2</span>').replace(/([\w-]+)=(&quot;.*?&quot;)/g, '<span class="a">$1</span>=<span class="v">$2</span>')
let gone = 0
function toast(t: string) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(gone); gone = window.setTimeout(() => e.classList.remove("on"), 1700) }
async function copy(text: string) {
    try { await navigator.clipboard.writeText(text) } catch {
        const a = document.createElement("textarea"); a.value = text; a.style.cssText = "position:fixed;opacity:0"; ($<HTMLDialogElement>("dialog[open]") || document.body).append(a); a.select()
        const ok = document.execCommand("copy"); a.remove()
        if (!ok) return toast("Copy is blocked here. Select the text instead.")
    }
    toast("Copied")
}
// ---------- theme ----------
// The mode is our own attribute. Whatever surrounds the page can't change it once the visitor has chosen.
const root = document.documentElement
const saved = () => { try { return localStorage.getItem("theme") } catch { return null } }
let chosen = !!saved()
const setMode = (m: string) => { root.dataset.mode = m; const b = $("#theme"); b.querySelector("jelly-object")!.setAttribute("name", m === "dark" ? "Moon" : "Sun"); b.setAttribute("aria-label", m === "dark" ? "Switch to light" : "Switch to dark") }
setMode(root.dataset.mode || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"))
$("#theme").addEventListener("click", () => { chosen = true; const m = root.dataset.mode === "dark" ? "light" : "dark"; setMode(m); try { localStorage.setItem("theme", m) } catch {} })
// until then, follow the device
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => { if (!chosen) setMode(e.matches ? "dark" : "light") })
new MutationObserver(() => { const t = root.dataset.theme; if (!chosen && (t === "dark" || t === "light") && t !== root.dataset.mode) setMode(t) }).observe(root, { attributes: true, attributeFilter: ["data-theme"] })

// ---------- home ----------
if (page === "index") {
    const star = $("#star"), picks = ["Star", "HeartEyes", "Donut", "Rocket", "Cactus", "Panda", "Gamepad", "Strawberry", "Ghost", "Car", "Flower", "Basketball"]
    let at = 0, rest = 0
    const next = () => { at = (at + 1) % picks.length; star.setAttribute("name", picks[at]); (star as El).press?.(0.5); clearTimeout(rest); if (!calm) rest = window.setTimeout(next, 3600) }
    if (!calm) rest = window.setTimeout(next, 3600)
    star.addEventListener("jelly-press", next)
const npm = $(".npm")
    npm.onclick = () => copy(npm.querySelector("code")!.textContent!)
    walk()
    pile()
}
// a jelly chick hops along the top of the button and turns around at each end
function walk() {
    const w = $("#walker") as El, join = $(".join")
    let x = 30, dir = 1, rest = 0
    const at = (px: number, y: number, flip = dir) => `translate(${px}px,${y}px) scaleX(${flip})`
    const end = () => join.offsetWidth - 62
    w.style.transform = at(x, 0)
    const hop = (far = 15, high = 11) => {
        if (calm) return
        if (document.hidden) { rest = window.setTimeout(hop, 600); return }
        if (x + far * dir > end() || x + far * dir < 14) { dir = -dir; w.press?.(0.2) }
        const to = Math.max(14, Math.min(end(), x + far * dir)), a = w.animate([{ transform: at(x, 0) }, { transform: at((x + to) / 2, -high), easing: "ease-in" }, { transform: at(to, 0) }], { duration: 300 + high * 5, easing: "ease-out" })
        x = to; w.style.transform = at(x, 0)
        a.onfinish = () => { w.press?.(high > 20 ? 0.5 : 0.2); rest = window.setTimeout(hop, Math.random() < 0.14 ? 1500 : 190) }
    }
    if (!calm) rest = window.setTimeout(hop, 900)
    w.addEventListener("jelly-press", () => { clearTimeout(rest); w.getAnimations().forEach((a) => { a.onfinish = null; a.cancel() }); hop(46, 46) })
}
function pile() {
    const box = $("#pile"), names = ["Smile", "PuffyHeart", "Star", "Melon", "SoccerBall", "Panda", "Cactus", "Mail", "Cool", "Donut", "Rocket", "Fox", "Camera", "Cherry", "ca", "Flower", "Gamepad", "Skull", "Car", "Kiwi", "FireHeart", "Cloud", "in", "Basketball", "Frog", "Diamond", "Burger", "Robot", "jp", "Headphones", "Strawberry", "Bell", "Octopus", "br", "Sunflower", "Pumpkin", "HeartEyes", "EightBall", "Butterfly"].filter((n) => J.find(n) !== "Star" || n === "Star")
    interface Body { e: El; x: number; y: number; vx: number; vy: number; a: number; w: number; r: number; size: number; sq: number; sv: number; dir: number; held: boolean }
    let W = innerWidth, H = box.clientHeight, all: Body[] = [], raf = 0, last = 0, quiet = 0
    const count = () => Math.round(Math.max(24, Math.min(names.length, W / 38))), unit = () => Math.max(76, Math.min(122, W * 0.082))
    const build = () => {
        box.textContent = ""; all = []
        const n = count(), base = unit()
        for (let i = 0; i < n; i++) {
            const size = base * (0.78 + ((i * 37) % 10) / 22), e = make(J.find(names[i]), { size: String(Math.round(size)), shadow: "0", carry: "", shape: "round", sound: "", tabindex: "-1" }), r = size * 0.425
            const b: Body = { e, x: ((i * 0.618034) % 1) * (W - 2 * r) + r, y: calm ? H - r : -r - ((i * 53) % n) * base * 0.55, vx: ((i * 29) % 9 - 4) * 16, vy: 0, a: ((i * 71) % 100) / 100 - 0.5, w: 0, r, size, sq: 0, sv: 0, dir: 0, held: false }
            box.append(e); all.push(b); grab(b)
        }
        if (calm) for (let i = 0; i < 400; i++) step(1 / 60)
        place(); wake()
    }
    const grab = (b: Body) => {
        let px = 0, py = 0, t = 0, ox = 0, oy = 0
        b.e.addEventListener("pointerdown", (e) => { if (e.button) return; b.held = true; ox = b.x - e.clientX; oy = b.y - e.clientY; px = e.clientX; py = e.clientY; t = e.timeStamp; b.vx = b.vy = 0; b.e.style.zIndex = "3"; wake() })
        b.e.addEventListener("pointermove", (e) => {
            if (!b.held) return
            const dt = Math.max(8, e.timeStamp - t) / 1000, k = 0.5
            b.vx += ((e.clientX - px) / dt - b.vx) * k; b.vy += ((e.clientY - py) / dt - b.vy) * k
            px = e.clientX; py = e.clientY; t = e.timeStamp; b.x = Math.max(b.r, Math.min(W - b.r, e.clientX + ox)); b.y = Math.min(H - b.r, e.clientY + oy); wake()
        })
        const drop = (e: PointerEvent) => { if (!b.held) return; b.held = false; b.e.style.zIndex = ""; if (e.timeStamp - t > 90) b.vx = b.vy = 0; const s = Math.hypot(b.vx, b.vy), m = 2200; if (s > m) { b.vx *= m / s; b.vy *= m / s } wake() }
        b.e.addEventListener("pointerup", drop); b.e.addEventListener("pointercancel", drop)
        b.e.addEventListener("jelly-press", () => { b.vy -= 520; b.vx += (Math.random() - 0.5) * 260; wake() })
    }
    const hit = (b: Body, v: number, dir: number) => { if (v > 70) { b.sv += Math.min(6, v / 110); b.dir = dir } }
    const step = (dt: number) => {
        for (const b of all) {
            if (b.held) { b.w = b.vx * 0.0008; continue }
            b.vy += 2300 * dt; b.vx *= 1 - 0.5 * dt; b.x += b.vx * dt; b.y += b.vy * dt
            b.w += (b.vx / b.r - b.w) * Math.min(1, dt * (b.y > H - b.r - 3 ? 9 : 1.2)); b.a += b.w * dt
        }
        for (let round = 0; round < 5; round++) {
            for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
                const a = all[i], b = all[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, over = a.r + b.r - d
                if (over <= 0) continue
                const nx = dx / d, ny = dy / d, ma = a.held ? 0 : 1 / (a.r * a.r), mb = b.held ? 0 : 1 / (b.r * b.r), m = ma + mb
                if (!m) continue
                const fix = (over * 0.62) / m
                a.x -= nx * fix * ma; a.y -= ny * fix * ma; b.x += nx * fix * mb; b.y += ny * fix * mb
                const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
                if (v < 0) { const p = (-(1 + (v < -90 ? 0.28 : 0)) * v) / m; a.vx -= p * nx * ma; a.vy -= p * ny * ma; b.vx += p * nx * mb; b.vy += p * ny * mb; if (!round) { hit(a, -v, Math.atan2(ny, nx)); hit(b, -v, Math.atan2(ny, nx)) } }
            }
            for (const b of all) {
                if (b.held) continue
                if (b.y > H - b.r) { if (b.vy > 0) { if (!round) hit(b, b.vy, Math.PI / 2); b.vy *= b.vy > 120 ? -0.34 : 0 } b.y = H - b.r; b.vx *= 0.985 }
                if (b.x < b.r) { b.x = b.r; if (b.vx < 0) b.vx *= -0.4 } else if (b.x > W - b.r) { b.x = W - b.r; if (b.vx > 0) b.vx *= -0.4 }
            }
        }
    }
    const place = () => { for (const b of all) { const q = Math.max(-0.16, Math.min(0.24, b.sq)), k = b.dir - b.a; b.e.style.transform = `translate(${(b.x - b.size / 2).toFixed(1)}px,${(b.y - b.size / 2).toFixed(1)}px) rotate(${b.a.toFixed(3)}rad) rotate(${k.toFixed(3)}rad) scale(${(1 - q).toFixed(3)},${(1 + q * 0.7).toFixed(3)}) rotate(${(-k).toFixed(3)}rad)` } }
    const frame = (now: number) => {
        raf = 0
        const dt = Math.max(0.001, Math.min(0.033, (now - last) / 1000 || 0.016)); last = now
        step(dt / 2); step(dt / 2)
        let move = 0
        for (const b of all) { b.sv += (-b.sq * 420 - b.sv * 11) * dt; b.sq += b.sv * dt; if (!b.held && Math.hypot(b.vx, b.vy) < 9) { b.vx *= 0.8 } move = Math.max(move, Math.abs(b.vx), b.held ? 99 : 0, Math.abs(b.sv) * 20, b.y < H - b.r - 1 ? Math.abs(b.vy) * 0.35 : 0) }
        place()
        quiet = move < 16 ? quiet + 1 : 0
        if (quiet < 40) raf = requestAnimationFrame(frame)
    }
    const wake = () => { quiet = 0; if (!raf && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame) } }
    // a passing cursor nudges the pile
    addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse" || calm || e.buttons) return
        for (const b of all) { const d = Math.hypot(b.x - e.clientX, b.y - e.clientY); if (d < b.r * 1.1) { b.vx += Math.max(-26, Math.min(26, e.movementX)) * 1.3; b.vy += Math.max(-26, Math.min(8, e.movementY)) * 1.3; wake() } }
    })
    let wait = 0
    new ResizeObserver(() => { const w = innerWidth, h = box.clientHeight; if (w === W && h === H) return; clearTimeout(wait); wait = window.setTimeout(() => { const was = count(); W = w; H = h; if (count() !== was) build(); else wake() }, 180) }).observe(box)
    document.addEventListener("visibilitychange", wake)
    build()
    ;(window as any).__pile = (skip = 0) => { for (let i = 0; i < skip * 120; i++) step(1 / 120); if (skip) place(); return all.map((b) => [b.x, b.y, b.r]) }
}

// ---------- contents list that follows the scroll ----------
function contents(items: [string, string, string?][]) {
    const box = $("#toc"), links = new Map<string, HTMLAnchorElement>(), groups = new Map<string, HTMLElement>()
    box.textContent = ""
    for (const [id, t, g] of items) {
        const a = document.createElement("a"); a.href = "#" + id; a.textContent = t; links.set(id, a)
        if (!g) { box.append(a); continue }
        if (!groups.has(g)) { const d = document.createElement("details"), m = document.createElement("summary"); d.open = true; m.textContent = g; d.append(m); box.append(d); groups.set(g, d) }
        groups.get(g)!.append(a)
    }
    const mark = () => { let on = items[0]?.[0]; for (const [id] of items) { const e = document.getElementById(id); if (e && !e.hidden && e.getBoundingClientRect().top < 180) on = id } if (innerHeight + scrollY > document.documentElement.scrollHeight - 4) on = items[items.length - 1][0]; links.forEach((a, id) => a.classList.toggle("on", id === on)) }
    addEventListener("scroll", mark, { passive: true }); mark()
}
const SETS = [["#1F4BFF", "#5C8BFF", "#CFE2FF"], ["#E5263C", "#FF7A4D", "#FFE0B8"], ["#12935A", "#4FD08A", "#DDFFE0"], ["#6B3BFF", "#FF6FB5", "#FFE1F2"], ["#F08A00", "#FFC93C", "#FFF3C4"], ["#23283A", "#6F7C99", "#E6ECF7"]]
const LOOK: Record<string, string> = { original: "Original", one: "One color", beam: "Beam", contour: "Contour", marble: "Marble", prism: "Prism", smoke: "Smoke" }

// ---------- library ----------
if (page === "library") {
    const style = { look: "original", set: 0, shape: "waving" }
    const attrs = () => { const c = SETS[style.set], o: Record<string, string> = {}; if (style.look !== "original") { o.look = style.look; o.color = c[0]; if (style.look !== "one") { o.color2 = c[1]; o.light = c[2] } } return o }
    const dress = (e: HTMLElement, flag: boolean) => { const o = attrs(); for (const k of ["look", "color", "color2", "light"]) o[k] ? e.setAttribute(k, o[k]) : e.removeAttribute(k); if (flag) e.setAttribute("shape", style.shape) }
    const items: { n: string; li: HTMLElement; e: HTMLElement; flag: boolean }[] = [], box = $("#groups")
    box.textContent = ""; $("#ngroups").textContent = String(J.groups.length)
    for (const g of J.groups) {
        const s = document.createElement("section"), ul = document.createElement("ul"), list = J.list(g)
        s.id = g.toLowerCase(); s.innerHTML = `<h2>${g} <small>${list.length}</small></h2>`
        for (const n of list) {
            const li = document.createElement("li"), e = make(n, { sound: "", quiet: "" }), b = document.createElement("button")
            b.className = "name"; b.type = "button"; b.textContent = J.title(n); b.title = "Get the code"; b.onclick = () => open(n)
            li.append(e, b); ul.append(li); items.push({ n, li, e, flag: g === "Flags" })
        }
        s.append(ul); box.append(s)
    }
    contents(J.groups.map((g) => [g.toLowerCase(), g]))
    const find = $<HTMLInputElement>("#find")
    find.oninput = () => {
        const q = find.value.trim().toLowerCase()
        for (const i of items) i.li.hidden = !J.title(i.n).toLowerCase().includes(q)
        let any = false
        box.querySelectorAll("section").forEach((s) => { const left = s.querySelectorAll("li:not([hidden])").length; s.hidden = !left; s.querySelector("small")!.textContent = String(left); any = any || !!left })
        $("#none").hidden = any; $("#none").textContent = `Nothing matches "${find.value}". Try a simpler word, like "heart" or "car".`
    }
    const looks = $("#looks"), sets = $("#sets"), cuts = $("#cuts")
    const button = (to: HTMLElement, t: string, pick: () => void) => { const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-label", t); b.onclick = () => { pick(); update() }; to.append(b); return b }
    const lb = J.looks.map((l) => { const b = button(looks, LOOK[l], () => (style.look = l)); b.append(make("PuffyHeart", { size: "34", still: "", quiet: "", shadow: "0.3", look: l, color: l === "one" ? "#1F4BFF" : "#1F4BFF" }), LOOK[l]); return [l, b] as const })
    const sb = SETS.map((c, i) => { const b = button(sets, "Color set " + (i + 1), () => (style.set = i)), d = document.createElement("i"); d.style.background = `linear-gradient(135deg,${c[0]} 50%,${c[1]} 50%)`; b.append(d); return b })
    const cb = J.shapes.map((s) => { const t = s[0].toUpperCase() + s.slice(1), b = button(cuts, t + " flags", () => (style.shape = s)); b.append(t); return [s, b] as const })
    const update = () => {
        lb.forEach(([l, b]) => b.setAttribute("aria-pressed", String(l === style.look))); sb.forEach((b, i) => b.setAttribute("aria-pressed", String(i === style.set))); cb.forEach(([s, b]) => b.setAttribute("aria-pressed", String(s === style.shape)))
        sets.hidden = style.look === "original"; items.forEach((i) => dress(i.e, i.flag))
    }
    update()
    // flag shapes only matter when flags are on screen
    new IntersectionObserver(([e]) => { cuts.hidden = !e.isIntersecting }, { rootMargin: "-30% 0px" }).observe(document.getElementById("flags")!)
    $("#dice").onclick = () => { ($("#dice jelly-object") as El).press?.(0.6); const was = style.look + style.set; do { style.look = J.looks[1 + Math.floor(Math.random() * 6)]; style.set = Math.floor(Math.random() * SETS.length) } while (was === style.look + style.set); update() }
    // the sheet with code
    const sheet = $<HTMLDialogElement>("#sheet"), big = $("#big"), tabs = $("#tabs")
    let now = "Star", tab = "HTML"
    const tagOf = () => { const o: Record<string, string> = { name: nice(now), size: "120", ...attrs() }; if (/^[a-z]{2}$/.test(now) && style.shape !== "waving") o.shape = style.shape; return `<jelly-object ${Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(" ")}></jelly-object>` }
    const CODE: Record<string, [() => string, string]> = {
        HTML: [() => `${script}\n\n${tagOf()}`, "Add the script once per page, then use the tag anywhere."],
        React: [() => `npm i ${NPM}\n\nimport { Jelly } from "${NPM}/react"\n\n${tagOf().replace("jelly-object", "Jelly").replace("></jelly-object>", " />")}`, "Works in React 18 and newer, including Next.js."],
        Framer: [() => `1. Get the file: ${home}JellyObject.tsx\n2. In Framer, create a code file and paste it in\n3. Choose the group and then "${J.title(now)}"`, "You can change the style, colors and softness in Framer's side panel."],
        Prompt: [() => `Add a soft 3D jelly "${J.title(now)}" icon to my page. Load ${home}jelly.js once with a script tag, then place ${tagOf()} where the icon should go. Keep it at 64px or larger. Full options: ${home}llms.txt`, "Paste this into your AI builder."],
    }
    const show = () => { $("#scode").innerHTML = paint(CODE[tab][0]()); $("#snote").textContent = CODE[tab][1]; tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.textContent === tab))) }
    for (const t in CODE) { const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "tab"); b.textContent = t; b.onclick = () => { tab = t; show() }; tabs.append(b) }
    function open(n: string) { now = n; big.setAttribute("name", n); dress(big, true); $("#sname").textContent = J.title(n); $("#sgroup").textContent = J.groups.find((g) => J.list(g).includes(n)) || ""; show(); if (!sheet.open) sheet.showModal() }
    sheet.onclick = (e) => { if (e.target === sheet) sheet.close() }
    $("#scopy").onclick = () => copy(CODE[tab][0]())
    const png = async () => { const o = attrs(); if (/^[a-z]{2}$/.test(now)) o.shape = style.shape; const c = await J.picture(now, o, 1200); return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no()), "image/png")) }
    $("#png").hidden = /claudeusercontent|claude\.ai/.test(location.hostname) // previews block downloads
    $("#png").onclick = async () => { const a = document.createElement("a"), u = URL.createObjectURL(await png()); a.href = u; a.download = J.title(now).replace(/\W+/g, "-").toLowerCase() + ".png"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast("PNG saved") }
    $("#img").onclick = async () => { try { await navigator.clipboard.write([new ClipboardItem({ "image/png": png() })]); toast("Image copied") } catch { toast("This browser can't copy images") } }
}

// ---------- docs ----------
if (page === "docs") {
    const tag = (a: string) => `<jelly-object ${a}></jelly-object>`
    const CODE: Record<string, string> = {
        script, usage: `${script}\n\n${tag('name="Rocket" size="150"')}`, size: tag('name="Donut" size="96"'),
        look: tag('name="Heart" look="marble"'), color: tag('name="Heart" look="beam"\n  color="#6B3BFF" color2="#FF6FB5" light="#FFE1F2"'), shape: tag('name="Canada" shape="heart"'),
        motion: tag('name="Balloon" float'), still: tag('name="Star" still'), sound: tag('name="Bell" sound'),
        event: `${tag('id="bell" name="Bell"')}\n\n<script>\n  bell.addEventListener("jelly-press", (e) => {\n    console.log(e.detail.name)\n  })\n</script>`, press: `document.querySelector("jelly-object").press(0.6)`,
        seed: tag('seed="Maria Mitchell" from="Animals"'),
        reactions: `<button id="like">${tag('name="Heart" size="38" still')} 12</button>\n\n<script>\n  like.onclick = () => like.querySelector("jelly-object").press(0.6)\n</script>`,
        npm: `npm i ${NPM}`, react: `import { Jelly } from "${NPM}/react"\n\nexport function LikeButton({ onLike }) {\n  return <Jelly name="Like" size={96} onPress={onLike} />\n}`,
        vue: `import "${NPM}"\n\n<jelly-object name="Like" size="96"></jelly-object>`,
        csp: `script-src 'self' ${new URL(home).origin};\nimg-src 'self' ${new URL(home).origin};`,
        picture: `import { picture } from "${NPM}"\n\nconst canvas = await picture("Rocket", { look: "beam" }, 1024)\ncanvas.toBlob((png) => save(png))`,
        names: `import { groups, list, pick } from "${NPM}"\n\ngroups            // ["Essentials", "Tech", "Actions", ...]\nlist("Animals")   // ["Butterfly", "Bird", "Cat", ...]\npick("Maria")     // always the same object for Maria`,
    }
    document.querySelectorAll<HTMLElement>("[data-code]").forEach((c) => (c.innerHTML = paint(CODE[c.dataset.code!])))
    const cap = (to: string, e: HTMLElement, t: string) => { const d = document.createElement("div"), s = document.createElement("span"); d.className = "cap"; s.textContent = t; d.append(e, s); $(to).append(d) }
    // shelf: one object per group, and a field to try any name
    const shelf: [string, string][] = [["Essentials", "Star"], ["Tech", "Gamepad"], ["Nature", "Flower"], ["Animals", "Frog"], ["Fruits", "Strawberry"], ["Food", "Donut"], ["Travel", "Rocket"], ["Faces", "HeartEyes"], ["Sports", "Basketball"], ["Hearts", "FireHeart"], ["Flags", "Canada"]]
    const field = $<HTMLInputElement>("#tryname"), demo = $("#trydemo") as El, all = new Set(J.groups.flatMap(J.list).map((n) => J.title(n).toLowerCase())), buttons: HTMLButtonElement[] = []
    const tryIt = (v: string) => { const known = all.has(v.toLowerCase()) || J.find(v) !== "Star"; if (known) demo.setAttribute("name", v); $("#trycode").innerHTML = paint(tag(`name="${v || "Star"}" size="150"`)); $("#trynote").textContent = !v || known ? "" : "No object has that name yet. Keep typing, or pick one from the list."; buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(shelf[i][1].toLowerCase() === v.toLowerCase()))) }
    for (const [g, n] of shelf) { const b = document.createElement("button"), s = document.createElement("span"); b.type = "button"; b.setAttribute("aria-label", `${g}: ${J.title(J.find(n))}`); s.textContent = g; b.append(make(n, { still: "", shadow: "0.3" }), s); b.onclick = () => { field.value = J.title(J.find(n)); tryIt(field.value); demo.press?.(0.5); (b.firstChild as El).press?.(0.5) }; $("#shelf").append(b); buttons.push(b) }
    $("#names").innerHTML = J.groups.flatMap(J.list).map((n) => `<option value="${esc(J.title(n))}">`).join("")
    field.oninput = () => tryIt(field.value.trim()); tryIt("Rocket")
    // options
    for (const s of [32, 48, 72, 96, 130]) cap("#sizedemo", make("Donut", { size: String(s) }), String(s))
    J.looks.forEach((l) => cap("#lookdemo", make("PuffyHeart", { look: l, size: "84", color: "#E5263C", color2: "#FF7A4D", light: "#FFE0B8" }), l))
    SETS.forEach((c) => cap("#colordemo", make("PuffyHeart", { look: "beam", size: "84", color: c[0], color2: c[1], light: c[2] }), c[0]))
    J.shapes.forEach((s, i) => cap("#shapedemo", make(["ca", "jp", "in", "br"][i], { shape: s, size: "96" }), s))
    const ids = ["softness", "bounce", "stretch", "tilt"], feel = () => { const a = ids.map((i) => [i, $<HTMLInputElement>("#" + i).value]); a.forEach(([k, v]) => $("#feeldemo").setAttribute(k, v)); $("#feelcode").innerHTML = paint(tag(`name="Donut" ${a.map(([k, v]) => `${k}="${v}"`).join(" ")}`)) }
    ids.forEach((i) => { const r = $("#" + i); r.oninput = feel; r.onchange = () => ($("#feeldemo") as El).press?.(0.6) }); feel()
    // interactions
    cap("#motiondemo", make("Butterfly", { size: "96" }), "touch it"); cap("#motiondemo", make("Balloon", { size: "96", float: "" }), "float"); cap("#motiondemo", make("Star", { size: "96", still: "" }), "still"); cap("#motiondemo", make("Bell", { size: "96", sound: "" }), "sound")
    let rings = 0
    $("#eventdemo").addEventListener("jelly-press", () => { rings++; $("#eventout").textContent = rings === 1 ? "Pressed once" : `Pressed ${rings} times` })
    // avatars from a name
    const team: [string, string][] = [["Ada Chen", "Owner"], ["Sam Rivera", "Editor"], ["Mia Park", "Editor"]]
    let from = "Animals"
    const people = () => { const ul = $("#people"); ul.textContent = ""; for (const [n, role] of team) { const li = document.createElement("li"), b = document.createElement("span"), r = document.createElement("small"); b.textContent = n; r.textContent = role; li.append(make("", { seed: n, from, label: n + "'s avatar" }), b, r); li.querySelector("jelly-object")!.removeAttribute("name"); ul.append(li) } document.querySelectorAll("#from button").forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === from))); $("#seedcode").innerHTML = paint(tag(`seed="${team[team.length - 1][0]}" from="${from}"`)) }
    for (const g of ["Animals", "Fruits", "Faces", "Food"]) { const b = document.createElement("button"); b.type = "button"; b.textContent = g; b.onclick = () => { from = g; people() }; $("#from").append(b) }
    $("#addform").onsubmit = (e) => { e.preventDefault(); const i = $<HTMLInputElement>("#addname"), v = i.value.trim().slice(0, 40); if (!v) return i.focus(); team.push([v, "Guest"]); if (team.length > 6) team.splice(3, 1); i.value = ""; people() }
    people()
    // reactions
    for (const [n, c] of [["Like", 12], ["Heart", 48], ["TearsOfJoy", 9], ["Flame", 21], ["Popper", 5]] as [string, number][]) {
        const b = document.createElement("button"), t = document.createElement("span"), o = make(n, { still: "", shadow: "0.4" }); let on = false
        b.type = "button"; b.setAttribute("aria-label", J.title(n)); b.setAttribute("aria-pressed", "false"); t.textContent = String(c); b.append(o, t)
        b.onclick = () => { on = !on; t.textContent = String(c + (on ? 1 : 0)); b.setAttribute("aria-pressed", String(on)); o.press?.(0.6) }
        $("#reactions").append(b)
    }
    $("#opts").innerHTML = ([["name", "any object, country or code", "Which object to show"], ["seed, from", "any text, group names", "Picks an object from a text, always the same one"], ["size", "pixels", "Width and height. You can also use CSS"], ["look", "original, one, beam, contour, marble, prism, smoke", "The material"], ["color, color2, light", "any color", "Colors for every look except original"], ["shape", "waving, round, heart, block", "Shape of a flag"], ["softness, bounce", "0 to 1", "How easily it squashes and how long it wobbles"], ["stretch", "0 to 1.6", "How far it pulls"], ["tilt", "0 to 2", "How much it turns on hover"], ["shadow", "0 to 2", "Strength of the colored shadow"], ["float", "on or off", "Drifts gently when nobody touches it"], ["still", "on or off", "Turns off all interaction"], ["sound", "on or off", "A soft pop when pressed"], ["label", "text", "Name for screen readers"]] as string[][]).map(([a, b, c]) => `<tr><td>${a.split(", ").map((x) => `<code>${x}</code>`).join(" ")}</td><td>${b}</td><td>${c}</td></tr>`).join("")
    document.querySelectorAll<HTMLElement>("[data-icon]").forEach((e) => e.append(make(e.dataset.icon!, { still: "", shadow: "0.3" })))
    document.querySelectorAll<HTMLElement>(".code button").forEach((b) => (b.onclick = () => copy(b.parentElement!.querySelector("code")!.textContent || "")))
    // asking an AI only works once the site has a real address
    const ask = $<HTMLAnchorElement>("#ask")
    if (preview) ask.parentElement!.hidden = true
    else ask.href = "https://chatgpt.com/?q=" + encodeURIComponent(`Read ${home}llms.txt and tell me which jelly objects fit my website and how to add them.`)
    contents([...document.querySelectorAll<HTMLElement>(".body > h2")].map((h) => [h.id, h.textContent || "", h.dataset.group]))
}

// ---------- sponsor ----------
if (page === "sponsor") {
    const lines = ["Warm.", "One more.", "That's a strong one.", "Fully awake now.", "Okay, that's enough coffee."]
    let sips = 0
    $("#cup").addEventListener("jelly-press", () => { $("#sips").textContent = lines[Math.min(sips++, lines.length - 1)] })
    let group = "Hearts"
    const show = () => {
        const l = J.list(group), box = $("#mitems")
        $("#mname").textContent = group; $("#mcount").textContent = l.length + " objects"; box.textContent = ""
        for (let i = 0; i < 4; i++) box.append(make(l[Math.floor((i * l.length) / 4)], { shadow: "0.5" }))
        document.querySelectorAll("#sgroups button").forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === group)))
    }
    for (const g of J.groups) { const b = document.createElement("button"); b.type = "button"; b.textContent = g; b.onclick = () => { group = g; show() }; $("#sgroups").append(b) }
    const brand = $<HTMLInputElement>("#brand")
    brand.oninput = () => ($("#mbrand").textContent = brand.value.trim() || "Your brand")
    show()
}
