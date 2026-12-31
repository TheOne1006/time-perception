Status: ready-for-human
Type: prototype

# 第一版机甲能否用代码适配不同卡槽？

无前置任务。在卡面和落地页检查模式拨片、七段数字、刻度、五档预设、开始键。原型只演示布局、选中态和目标读数，不启动计时。

## Comments

原型保留在 `prototype/cel-mecha-layout` 分支。在项目根目录用 Node 24 执行 `node scripts/preview-mecha.mjs`，打开输出的 HTML。左右键切换原图对照、紧凑布局和默认状态。两端共用 `opencard/src/pages/index/prototype-mecha.ts`，按容器高度分配每行空间，不加载设计稿。

本地对照页中，343 × 436、343 × 300 和 370 × 442 都能容纳主键、五档预设和读数。暂选 Canvas 2D。真机仍需确认字重、笔画间隔、落地页位置和实际首屏速度。项目是个人页作品，卡面预览只响应点按，刻度和开始键只展示外观。
