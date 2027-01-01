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
    gl.texImage2D(gl.TEXTURE_2D, 0, GRID > 256 && gl.getExtension("OES_texture_float_linear") ? gl.RG32F : gl.RG16F, GRID, GRID, 0, gl.RG, gl.FLOAT, made.form)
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
function drawJelly(out: HTMLCanvasElement, key: string, make: () => Form, s: JellyState, time: number, turn: number[], look: Look, fine = 1) {
    const st = getStudio(), ctx = out.getContext("2d")
    if (!st || !ctx || !out.width) return false
    // fine: drawn larger and then reduced, which gives clean outlines
    const { gl, u, cv } = st, n = Math.round(out.width * fine), f = getForm(st, key, make)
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
    ctx.clearRect(0, 0, out.width, out.width); ctx.imageSmoothingQuality = "high"
    ctx.drawImage(cv, 0, cv.height - n, n, n, 0, 0, out.width, out.width)
    return true
}

/** Runs one drawing with a much finer shape map, then gives the memory back. */
function inDetail(key: string, draw: (key: string) => void) {
    const k = "fine:" + key
    GRID = 1024; PAINT = 2048
    try { draw(k) } finally {
        GRID = 256; PAINT = 512
        const f = forms.get(k)
        if (f && studio) { studio.gl.deleteTexture(f.form); studio.gl.deleteTexture(f.tint); forms.delete(k) }
    }
}
