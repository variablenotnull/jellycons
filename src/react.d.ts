import type { ForwardRefExoticComponent, HTMLAttributes, RefAttributes } from "react"
import type { JellyElement, JellyOptions } from "./index.js"
export interface JellyProps extends JellyOptions, Omit<HTMLAttributes<HTMLElement>, "color"> { onPress?: (event: CustomEvent<{ name: string }>) => void }
export declare const Jelly: ForwardRefExoticComponent<JellyProps & RefAttributes<JellyElement>>
export default Jelly
