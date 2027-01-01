// Builds the npm package into dist/ and the website into public/
import fs from "fs"; import zlib from "zlib"; import { build } from "esbuild"
const rd=f=>fs.readFileSync(f,'utf8'), clean=d=>{fs.rmSync(d,{recursive:true,force:true});fs.mkdirSync(d)}
clean('dist'); clean('public')
const core=['engine','physics','kit','shapes','shapes2','flags','studio','element'].map(f=>rd(`src/${f}.ts`)).join('\n')
const api='groups: GROUPS, list: inGroup, title: titleOf, looks: LOOKS, shapes: FLAG_SHAPES, find, picture, pick: (seed: string, from?: string) => pickFor(seed, from || null)'
const make=(flags,out,file,format,extra={})=>build({stdin:{contents:core.replace('//@@FLAGS@@',()=>flags).replace('//@@EXPORT@@',()=>out),loader:'ts',resolveDir:'src'},bundle:true,minify:true,format,target:'es2021',outfile:file,logLevel:'error',banner:{js:'/* Jellybox. Flag pictures: flag-icons, MIT licence. */'},...extra})
// for a plain script tag: flags.webp sits next to the script
await make('const HOME = (document.currentScript as HTMLScriptElement | null)?.src || location.href\nconst flagSheet = async () => new URL("flags.webp", HOME).href',`;(window as any).Jelly = { ${api} }`,'dist/jelly.js','iife')
// for npm: flags are their own file that only loads when a flag is shown
await make('const flagSheet = async (): Promise<string> => (await import("./flags.js" as any)).default',`const api = { ${api} }\nexport { find, picture }\nexport const { groups, list, title, looks, shapes, pick } = api`,'dist/index.js','esm',{external:['./flags.js']})
fs.writeFileSync('dist/flags.js','export default "data:image/webp;base64,'+fs.readFileSync('src/flags.webp').toString('base64')+'"\n')
for(const f of ['react.js','react.d.ts','index.d.ts','flags.webp','flag-icons-LICENSE.txt']) fs.copyFileSync('src/'+f,'dist/'+f)
await build({entryPoints:['site/site.ts'],bundle:true,minify:true,format:'iife',target:'es2021',outfile:'public/site.js',logLevel:'error'})
fs.copyFileSync('dist/jelly.js','public/jelly.js'); fs.copyFileSync('src/flags.webp','public/flags.webp')
for(const f of ['JellyObject.tsx','site.css','og.png','icon.png']) fs.copyFileSync('site/'+f,'public/'+f)
// a payment button only becomes a link once its address is filled in
const linkOf=k=>{const l=B.links;if(k==='github')return B.github;if(k==='coffee')return l.coffee;if(k==='sponsor'&&l.sponsor)return l.sponsor;return l.email?`mailto:${l.email}?subject=${encodeURIComponent(k==='sponsor'?'Sponsor a '+B.name+' group':B.name)}`:''}
const B={...JSON.parse(rd('site/brand.json')),kb:String(Math.round(zlib.gzipSync(fs.readFileSync('dist/jelly.js')).length/1024))}, esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;'), fill=s=>s.replace(/\{\{(\w+)\}\}/g,(_,k)=>B[k])
const linked=h=>h.replace(/<a([^>]*) data-link="(\w+)">([^<]*)<\/a>/g,(_,a,k,t)=>{const u=linkOf(k);return u?`<a${a} href="${u}"${/^http/.test(u)?' target="_blank" rel="noopener"':''}>${t}</a>`:`<span${a} data-soon title="Link coming soon">${t} (soon)</span>`})
const shell=rd('site/shell.html')
for(const [file,title,desc] of [['index','{{name}}: 3D jelly icons for any website','{{count}} soft 3D jelly icons, emojis and flags that squash, stretch and wobble. One script, any website.'],['library','Library: {{count}} jelly objects | {{name}}','Browse, recolor and copy {{count}} jelly icons, emoji faces, animals, food, tech, hearts and country flags.'],['docs','Docs | {{name}}','Add jelly objects to plain HTML, React, Vue or Framer.'],['sponsor','Support {{name}}','Buy a coffee, sponsor a group or order your own jelly objects.']]){
  const body=rd(`site/pages/${file}.html`), nav=shell.replace(`href="${file}.html"`,`href="${file}.html" aria-current="page"`)
  const inner=fill(linked(nav.replace('<!--PAGE-->',()=>body).replaceAll('{{page}}',()=>file))), T=fill(title), D=fill(desc)
  const head=`<title>${T}</title>\n<meta name="description" content="${D}">`, early=`<script>{const h=document.documentElement;let t;try{t=localStorage.getItem('theme')}catch{}t=t||h.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');h.dataset.mode=t==='dark'?'dark':'light'}</script>`
  const fonts='<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap">'
  const full=`<!doctype html>\n<html lang="en" data-npm="${B.npm}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n${head}\n<meta property="og:title" content="${T}"><meta property="og:description" content="${D}"><meta property="og:image" content="og.png">\n<link rel="icon" href="icon.png">\n${early}\n${fonts}\n<link rel="stylesheet" href="site.css">\n</head>\n<body data-page="${file}">\n${inner}\n<script src="jelly.js"></script>\n<script src="site.js"></script>\n</body>\n</html>\n`
  fs.writeFileSync(`public/${file}.html`,full)
  if(file==='index'&&process.env.PREVIEW) fs.writeFileSync(process.env.PREVIEW,`<title>${B.name} jelly library</title>\n<meta name="claude:search" content="A showcase website for a library of soft 3D jelly icons, emoji faces, animals, food, hearts and country flags. The home page has a pile of jelly objects to grab and throw, with a library to browse, recolor and copy, and docs with live examples. An icon library landing page.">\n<meta name="claude:viewport-fit-sides" content="cover">\n${early}\n${fonts}\n<link rel="stylesheet" href="site.css">\n<script>document.body.dataset.page='index'</script>\n${inner}\n<script src="jelly.js"></script>\n<script src="site.js"></script>`)
}
fs.writeFileSync('public/_headers','/jelly.js\n  Access-Control-Allow-Origin: *\n  Cache-Control: public, max-age=3600\n/flags.webp\n  Access-Control-Allow-Origin: *\n')
fs.writeFileSync('public/vercel.json',JSON.stringify({headers:['/jelly.js','/flags.webp'].map(source=>({source,headers:[{key:'Access-Control-Allow-Origin',value:'*'}]}))},null,2))
fs.writeFileSync('public/llms.txt',fill(rd('site/llms.txt')))
for(const d of ['dist','public']) console.log(d+':',fs.readdirSync(d).map(f=>f+' '+(fs.statSync(d+'/'+f).size/1024).toFixed(0)+'KB').join(', '))
