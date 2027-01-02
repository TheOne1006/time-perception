// 先运行 pnpm --dir opencard run dev:tt，再在项目根目录执行此脚本。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'

const page = new URL('../opencard/dist-tt/pages/index/index.js', import.meta.url)
const registered = []
const taro = {
  memo: component => component,
  forwardRef: component => component,
  taroWindowProvider: {},
  createReactApp() {},
  createCardConfig: (_, path) => path,
}
const host = createContext({
  require: () => taro,
  Card: path => registered.push(path),
})
// 模拟预览宿主已经声明 frames，直接执行未压缩的页面脚本，避免模块包装掩盖冲突。
runInContext('var frames;', host)
runInContext(readFileSync(page, 'utf8'), host, { filename: 'pages/index/index.js' })
assert.deepEqual(registered, ['pages/index/index'])
console.log('OpenCard 首页注册成功')
