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
