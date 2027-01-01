"use client"
import { createElement, forwardRef, useEffect, useRef, useImperativeHandle } from "react"
import "./index.js"

/** <Jelly name="Star" size={120} onPress={fn} /> */
export const Jelly = forwardRef(function Jelly({ onPress, className, children, ...props }, ref) {
    const el = useRef(null), press = useRef(onPress)
    press.current = onPress
    useImperativeHandle(ref, () => el.current)
    useEffect(() => {
        const node = el.current, run = (e) => press.current?.(e)
        node.addEventListener("jelly-press", run)
        return () => node.removeEventListener("jelly-press", run)
    }, [])
    // a switch that is off must not appear as an attribute at all
    const attrs = { ref: el, class: className }
    for (const k in props) { const v = props[k]; if (v === false || v == null) continue; attrs[k] = v === true ? "" : v }
    return createElement("jelly-object", attrs)
})
export default Jelly
