export interface JellyOptions {
    /** Any object name, country name or two letter country code */
    name?: string
    /** Any text. The same text always gives the same object */
    seed?: string
    /** Groups to pick from when using seed, for example "Animals,Fruits" */
    from?: string
    size?: number | string
    look?: "original" | "one" | "beam" | "contour" | "marble" | "prism" | "smoke"
    color?: string; color2?: string; light?: string
    shape?: "waving" | "round" | "heart" | "block"
    softness?: number; bounce?: number; stretch?: number; tilt?: number; shadow?: number
    float?: boolean; still?: boolean; sound?: boolean
    label?: string
}
export interface JellyElement extends HTMLElement { press(strength?: number): void }
export declare const groups: string[]
export declare const looks: string[]
export declare function list(group: string): string[]
export declare function title(name: string): string
export declare function pick(seed: string, from?: string): string
export declare function picture(name: string, options?: Record<string, string>, size?: number): Promise<HTMLCanvasElement>
declare global { interface HTMLElementTagNameMap { "jelly-object": JellyElement } }
