// node scripts/preview-mecha.mjs — 生成离线对照页，无需安装应用依赖或启动服务。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const source = readFileSync(new URL('opencard/src/pages/index/prototype-mecha.ts', root), 'utf8')
const preview = new URL('.tmp/mecha.html', root)
mkdirSync(new URL('.tmp/', root), { recursive: true })
writeFileSync(preview, `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>时间感知 · 赛璐璐机甲布局预览</title>
<style>
* { box-sizing:border-box }
body { margin:0; min-height:100svh; display:grid; align-content:center; padding:24px 12px 92px;
  background:#030e25; color:white; font:16px system-ui,sans-serif }
main {display:flex; flex-wrap:wrap; align-items:start; justify-content:center; gap:30px}
section {width:min(var(--w), 100%)}
h2 {margin:0 0 14px 8px; font-size:23px; font-weight:900; display:flex; align-items:baseline; gap:12px}
small {font-size:13px; color:#95abc8; font-weight:500}
.panel {position:relative; width:100%; aspect-ratio:var(--ratio)}
canvas {display:block; width:100%; height:100%}
button {cursor:pointer; color:inherit; border:0; background:none; font:inherit; touch-action:manipulation}
.panel button { position:absolute; padding:0 }
.panel button:active {background:#ffffff30}
button:focus-visible {outline:2px solid cyan}
nav {position:fixed; left:50%; transform:translateX(-50%); bottom:16px; white-space:nowrap; display:flex;
  align-items:center; gap:8px; border:1px solid #30435f; background:#12203a; border-radius:32px;
  font-size:14px; font-weight:600; padding:3px}
nav button {font-size:21px; height:40px; width:42px; color:#00f2f5}
output {min-width:10em; text-align:center}
</style>
<main></main>
<nav><button aria-label="上一组">←</button><output></output><button aria-label="下一组">→</button></nav>
<script type="module">
${stripTypeScriptTypes(source)}
const samples = [
  ['A', '原图对照', 343, 436],
  ['B', '小卡对照', 343, 300],
  ['C', '默认状态', 370, 442],
]
const url = new URL(location.href)
let index = Math.max(0, samples.findIndex(([id]) => id === url.searchParams.get('variant')))
const main = document.querySelector('main')
function render() {
  const [id, name, w, h] = samples[index]
  document.querySelector('output').textContent = id + ' · ' + name + '   ' + w + '×' + h
  main.replaceChildren()
  for (const landing of [false, true]) {
    let state = id === 'C' ? initialPanel : {bomb: landing, seconds: landing ? 120 : 90}
    const section = document.createElement('section')
    section.style.setProperty('--w', w + 'px')
    section.style.setProperty('--ratio', w + '/' + h)
    section.innerHTML = '<h2>' + (landing ? '落地页' : '兴趣卡') + '<small></small></h2><div class="panel"><canvas></canvas></div>'
    main.append(section)
    const panel = section.querySelector('.panel')
    const canvas = panel.querySelector('canvas')
    const box = layout(w, h)
    canvas.width = w * 3
    canvas.height = h * 3
    const ctx = canvas.getContext('2d')
    ctx.scale(canvas.width / 750, canvas.height / box.h)
    function draw() {
      section.querySelector('small').textContent = (state.bomb ? '时间炸弹' : '计时挑战') + ' · ' + state.seconds + ' 秒'
      drawMecha(ctx, box, state)
    }
    for (const key of panelKeys(box)) {
      const button = document.createElement('button')
      button.setAttribute('aria-label', key.label)
      Object.assign(button.style, key.style)
      if (key.value === null) {
        button.title = '仅预览布局，暂不计时'
      } else {
        button.onclick = () => {
          state = selectKey(state, key.value, landing ? 120 : 90)
          draw()
        }
      }
      panel.append(button)
    }
    draw()
  }
}
function step(delta) {
  index = (index + delta + samples.length) % samples.length
  url.searchParams.set('variant', samples[index][0])
  history.replaceState(null, '', url)
  render()
}
document.querySelector('nav button:first-child').onclick = () => step(-1)
document.querySelector('nav button:last-child').onclick = () => step(1)
addEventListener('keydown', e => {
  if (e.target.matches('input,textarea,[contenteditable]')) return
  if (e.key === 'ArrowLeft') step(-1)
  if (e.key === 'ArrowRight') step(1)
})
render()
</script></html>`)
console.log(fileURLToPath(preview))
