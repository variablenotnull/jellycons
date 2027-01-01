// Builds the npm package into dist/ and the website into public/
// Everything that depends on the name comes from site/brand.json
import fs from "fs"; import zlib from "zlib"; import crypto from "crypto"; import { build } from "esbuild"
const rd = (f) => fs.readFileSync(f, "utf8"), clean = (d) => { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }) }
const B = JSON.parse(rd("site/brand.json"))

// ---------- package ----------
clean("dist")
const core = ["engine", "physics", "kit", "shapes", "shapes2", "flags", "studio", "element"].map((f) => rd(`src/${f}.ts`)).join("\n")
const api = "groups: GROUPS, list: inGroup, title: titleOf, looks: LOOKS, shapes: FLAG_SHAPES, find, picture, pick: (seed: string, from?: string) => pickFor(seed, from || null)"
const make = (flags, out, file, format, extra = {}) => build({ stdin: { contents: core.replace("//@@FLAGS@@", () => flags).replace("//@@EXPORT@@", () => out), loader: "ts", resolveDir: "src" }, bundle: true, minify: true, format, target: "es2021", outfile: file, logLevel: "error", banner: { js: `/* ${B.name} ${B.version}. Flag pictures: flag-icons, MIT licence. */` }, ...extra })
// for a plain script tag: flags.webp sits next to the script
await make('const HOME = (document.currentScript as HTMLScriptElement | null)?.src || location.href\nconst flagSheet = async () => new URL("flags.webp", HOME).href', `;(window as any).Jelly = { ${api} }`, "dist/jelly.js", "iife")
// for npm: flags are their own file that only loads when a flag is shown
await make('const flagSheet = async (): Promise<string> => (await import("./flags.js" as any)).default', `const api = { ${api} }\nexport { find, picture }\nexport const { groups, list, title, looks, shapes, pick } = api`, "dist/index.js", "esm", { external: ["./flags.js"] })
fs.writeFileSync("dist/flags.js", 'export default "data:image/webp;base64,' + fs.readFileSync("src/flags.webp").toString("base64") + '"\n')
for (const f of ["react.js", "react.d.ts", "index.d.ts", "flags.webp", "flag-icons-LICENSE.txt"]) fs.copyFileSync("src/" + f, "dist/" + f)

// ---------- words that are filled in ----------
const lib = await import("../dist/index.js?" + Date.now()), total = lib.groups.flatMap(lib.list).length
const site = B.domain ? `https://${B.domain.replace(/^https?:\/\/|\/+$/g, "")}/` : ""
Object.assign(B, { count: String(total), kb: String(Math.round(zlib.gzipSync(fs.readFileSync("dist/jelly.js")).length / 1024)), site: site || "https://YOUR-DOMAIN/", groupnames: lib.groups.map((g) => `- ${g} (${lib.list(g).length})`).join("\n") })
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;"), fill = (s) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (B[k] == null) throw Error("Nothing to fill in for " + k); return B[k] })
const llms = fill(rd("site/llms.txt"))
B.llms = esc(llms)
const full = llms + "\n## Every object name\n" + lib.groups.map((g) => `\n### ${g}\n\n${lib.list(g).map((n) => lib.title(n) + (g === "Flags" ? ` (${n})` : "")).join(", ")}\n`).join("")
const pkg = JSON.parse(rd("package.json"))
Object.assign(pkg, { name: B.npm, version: B.version, description: `${total} soft 3D jelly icons, emojis and flags that squash, stretch and wobble. One HTML tag, no dependencies.`, homepage: site || undefined, repository: { type: "git", url: `git+${B.github}.git` }, bugs: B.github + "/issues", author: B.maker })
fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n")
fs.writeFileSync("README.md", fill(rd("site/README.md")))

// ---------- website ----------
const issue = (t) => `${B.github}/issues/new?title=${encodeURIComponent(t)}`, mail = (t) => B.links.email ? `mailto:${B.links.email}?subject=${encodeURIComponent(t)}` : issue(t)
// without an email address, questions go to GitHub. The coffee button only appears once its link is filled in
const linkOf = { github: B.github, coffee: B.links.coffee, sponsor: B.links.sponsor || mail(`Sponsor a ${B.name} group`), email: mail(`Question about ${B.name}`) }
const linked = (h, preview) => h.replace(/<a([^>]*) data-link="(\w+)">([^<]*)<\/a>/g, (_, a, k, t) => { const u = linkOf[k]; return u ? `<a${a} href="${esc(u)}"${/^http/.test(u) ? ' target="_blank" rel="noopener"' : ""}>${t}</a>` : preview ? `<span${a} data-soon>${t} (needs your link)</span>` : "" })
const PAGES = [
  ["index", "{{name}}: 3D jelly icons for any website", "{{count}} soft 3D jelly icons, emojis and flags that squash, stretch and wobble. One HTML tag, any website."],
  ["library", "Library | {{name}}", "Browse, recolor and copy {{count}} jelly icons, emoji faces, animals, food, tech, hearts and country flags."],
  ["docs", "Docs | {{name}}", "Add jelly objects to plain HTML, React, Vue, Next.js or Framer."],
  ["sponsor", "Sponsor | {{name}}", "Buy a coffee, sponsor a group or order your own jelly objects."],
  ["404", "Page not found | {{name}}", "This page does not exist."],
]
async function website(dir, preview) {
  clean(dir); fs.mkdirSync(dir + "/fonts")
  await build({ entryPoints: ["site/site.ts"], bundle: true, minify: true, format: "iife", target: "es2021", outfile: dir + "/site.js", logLevel: "error", define: { PREVIEW: String(preview), SITE: JSON.stringify(site) } })
  await build({ entryPoints: ["site/site.css"], bundle: true, minify: true, outfile: dir + "/site.css", logLevel: "error", external: ["fonts/*"] })
  fs.copyFileSync("dist/jelly.js", dir + "/jelly.js"); fs.copyFileSync("src/flags.webp", dir + "/flags.webp")
  for (const f of ["og.jpg", "icon.png"]) fs.copyFileSync("site/" + f, `${dir}/${f}`)
  for (const f of fs.readdirSync("site/fonts")) fs.copyFileSync("site/fonts/" + f, `${dir}/fonts/${f}`)
  fs.writeFileSync(dir + "/framer.js", "window.FRAMER=" + JSON.stringify(rd("site/JellyObject.tsx")) + "\n")
  fs.writeFileSync(dir + "/llms.txt", llms); fs.writeFileSync(dir + "/llms-full.txt", full)
  // a changed file gets a new address, so browsers never keep an old one
  const v = (f) => preview ? f : `${f}?v=${crypto.createHash("sha1").update(fs.readFileSync(`${dir}/${f}`)).digest("hex").slice(0, 8)}`
  const shell = rd("site/shell.html")
  for (const [file, title, desc] of PAGES) {
    if (preview && file === "404") continue
    const body = rd(`site/pages/${file}.html`), nav = shell.replace(`href="${file}.html"`, `href="${file}.html" aria-current="page"`)
    const inner = fill(linked(nav.replace("<!--PAGE-->", () => body).replaceAll("{{page}}", file === "404" ? "lost" : file), preview)), T = fill(title), D = fill(desc), url = site + (file === "index" ? "" : file)
    const early = `<script>{const h=document.documentElement;h.dataset.npm=${JSON.stringify(B.npm)};let t;try{t=localStorage.getItem('theme')}catch{}t=t||h.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');h.dataset.mode=t==='dark'?'dark':'light'}</script>`
    const css = `<link rel="stylesheet" href="${v("site.css")}">`, js = `<script src="${v("jelly.js")}"></script>\n<script src="${v("site.js")}"></script>`
    if (preview && file === "index") {
      fs.writeFileSync(dir + "/preview.html", `<title>${B.name} jelly icons</title>\n<meta name="claude:search" content="Website for a library of soft 3D jelly icons, emoji faces, animals, food, hearts and country flags. Home page with a pile of jelly objects to grab and throw, a library to browse, recolor and copy, docs with live examples and a sponsor page.">\n<meta name="claude:viewport-fit-sides" content="cover">\n${early}\n${css}\n<script>document.body.dataset.page='index'</script>\n${inner}\n${js}`)
      continue
    }
    const share = file === "404" ? '<meta name="robots" content="noindex">\n<base href="/">' : `${site ? `<link rel="canonical" href="${url}">\n<meta property="og:url" content="${url}">\n` : ""}<meta property="og:type" content="website"><meta property="og:site_name" content="${B.name}"><meta property="og:title" content="${T}"><meta property="og:description" content="${D}"><meta property="og:image" content="${site}og.jpg"><meta property="og:image:width" content="2400"><meta property="og:image:height" content="1260"><meta name="twitter:card" content="summary_large_image">`
    fs.writeFileSync(`${dir}/${file}.html`, `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<title>${T}</title>\n<meta name="description" content="${D}">\n${share}\n<meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#101114">\n<link rel="icon" href="icon.png"><link rel="apple-touch-icon" href="icon.png">\n<link rel="preload" href="fonts/gabarito.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="fonts/figtree.woff2" as="font" type="font/woff2" crossorigin>\n${early}\n${css}\n</head>\n<body data-page="${file}">\n${inner}\n${js}\n</body>\n</html>\n`)
  }
  if (preview) return
  const open = ["/jelly.js", "/flags.webp"]
  fs.writeFileSync(dir + "/_headers", `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n${open.map((f) => `${f}\n  Access-Control-Allow-Origin: *\n  Cache-Control: public, max-age=3600\n`).join("")}/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n/*.txt\n  Content-Type: text/plain; charset=utf-8\n`)
  fs.writeFileSync(dir + "/vercel.json", JSON.stringify({ headers: open.map((source) => ({ source, headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] })) }, null, 2))
  fs.writeFileSync(dir + "/robots.txt", `User-agent: *\nAllow: /\n${site ? `Sitemap: ${site}sitemap.xml\n` : ""}`)
  if (site) fs.writeFileSync(dir + "/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["", "library", "docs", "sponsor"].map((p) => `<url><loc>${site}${p}</loc></url>`).join("\n")}\n</urlset>\n`)
}
await website("public", false)
if (process.env.PREVIEW) await website(process.env.PREVIEW, true)
console.log(`${B.name}: ${total} objects, script ${B.kb} KB zipped${site ? "" : ". No domain set yet, so share pictures and the sitemap wait for site/brand.json"}`)
