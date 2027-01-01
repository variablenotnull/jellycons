# Jellycons

561 soft 3D icons, emojis and country flags that tilt, squash, stretch and wobble. One HTML tag, no dependencies, about 44 KB zipped.

![Jellycons](og.jpg)

**Website:** https://jellycons.dev/

## Install

```
npm i jellycons
```

**React** (18 and newer, types included)

```jsx
import { Jelly } from "jellycons/react"

<Jelly name="Rocket" size={120} onPress={() => console.log("squish")} />
```

**Vue, Svelte, Astro or plain JavaScript**

```html
<script type="module">import "jellycons"</script>

<jelly-object name="Rocket" size="120"></jelly-object>
```

**No npm:** put `dist/jelly.js` and `dist/flags.webp` in one folder and load `jelly.js` with a script tag.

## Options

| Option | Values |
|---|---|
| `name` | any object, country name or two letter country code |
| `seed`, `from` | any text, and the groups to pick from. The same text always gives the same object |
| `size` | pixels |
| `look` | `original` `one` `beam` `contour` `marble` `prism` `smoke` |
| `color`, `color2`, `light` | any color, for every look except `original` |
| `shape` | flags only: `waving` `round` `heart` `block` |
| `softness`, `bounce`, `stretch`, `tilt`, `shadow` | numbers that change how it feels |
| `float`, `still`, `sound` | on or off |
| `label` | name for screen readers |

Press event: `jelly-press`, with `event.detail.name`.

## Work on it

```
npm install
npm run build
```

This builds the package into `dist/` and the website into `public/`.

- `src/` the jelly engine, all drawings and the React component
- `site/` the website. Name, domain, payment links and contact email are in `site/brand.json`

## License

MIT. Free for personal and paid projects. Keep the copyright notice from `LICENSE`.

Flag pictures come from [flag-icons](https://github.com/lipis/flag-icons) (MIT). See `src/flag-icons-LICENSE.txt`.
