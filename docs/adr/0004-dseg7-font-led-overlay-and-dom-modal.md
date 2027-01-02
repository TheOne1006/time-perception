# 单画布三脏区渲染、DSEG7 独立数字叶子层与 DOM 确认遮罩分层架构

本项目同时运行在抖音兴趣卡（OpenCard / Lynx）与小程序落地页。我们采用三层分治渲染架构：**单张 Canvas 2D 仅负责静态机甲外壳与三块低频脏区（模式拨片、中央区、底部主键）的局部重绘**；高频更新的七段数码管读数由独立的 `LedScreenOverlay` 叶子组件使用内嵌 `DSEG7Classic-Bold.ttf` 子集字体按位渲染；局内切模式确认框由独立的 `SwitchModeModal` 组件挂载。计时挑战前 3 秒实时样本通过 `ref` 直达 `LedScreenOverlay`，页面根组件 0 次重渲染，Canvas 0 次重绘。

## 关键设计

1. **Canvas 静态外壳与三脏区局部重绘**：
   - 静态外壳（含切角底板、侧灯与黑色数字窗底框）仅在初始化时绘制。时间炸弹改为连续五次闪光后，若反复切换外壳配色会引起整板重画，因此改用独立图层切换透明度，热区保留在上方。
   - 模式拨片、中央状态/预设区、底部主键各自维护状态快照，仅在对应区域变化（含两端主键按压回弹）时局部重画该区，兼容 OpenCard 受限 Canvas 2D 子集（无 `Path2D`、无 `Canvas.requestAnimationFrame`、无 SVG）。
2. **内嵌 DSEG7 TTF 字体子集**：
   - 选用开源 `DSEG7Classic-Bold.ttf`（v0.46，SIL OFL 1.1），经 `fontTools` 裁剪为仅含 `0123456789.- !` 的极简子集（约 **2.3 KB**），以 `data:font/ttf;base64,...` 内嵌于 `shared/time-perception/dseg7-font.css`。
   - 兼容 OpenCard Android 对 `.ttf` 的要求（不依赖受限的 `.woff`/`.woff2`），无外网请求、无冷启动 FOUT 闪烁。
3. **暗段底影、常驻窄百位 `1` 与按位更新**：
   - 底层常驻 `#102443` 的 `88.88` 作为熄灭态数码管底影，前景叠加真实数位。
   - `DSEG7Classic` 数位与 `-` 严格等宽（`advanceWidth = 816 / 1000`），小数点 `.` 零宽居中在字缝间（配合等宽空白符 `!` 承托独立小数点）。
   - 常规读数（`< 200.00` 秒）左侧常驻独立窄百位槽（`led-hundreds-slot`），仅切换亮红 `#FF100D` / 暗蓝 `#102443`，确保 `99.00 ↔ 100.00 ↔ 120.00` 切换时后四位零位移；四个常规数位由 `memo(Glyph)` 独立挂载，`00.01 → 00.02` 仅末位节点更新。
   - 超时结算达到 `200.00` 秒及以上时，切换为 `LongResult` 完整整数区及等长暗段底影，以常规小数点为右锚自适应字号，小数点、小数位与「秒」字坐标保持不变。
4. **隐藏横线与最后 305ms 交叉过渡（衔接 [ADR-0003](0003-static-led-dash-and-breath-fadeout.md)）**：
   - 在底影层与前景数字层之间独立放置 `--.--` 横线层；最后 `305ms` 前景数字层淡出、横线层淡入，满 `3.00` 秒仅保留静态 `--.--` 并停止定时器。
5. **高频隔离与确认框层级（衔接 [ADR-0002](0002-in-game-mode-switch-confirm.md)）**：
   - `LedScreenOverlay` 通过 `forwardRef` + `useImperativeHandle` 接收 `onLiveReadout`，高频读数严格封闭在该叶子节点内。
   - `SwitchModeModal`（`z-index: 20`）位于 LED 数字层（`z-index: 2`）之上、透明点击热区（`z-index: 30`）之下，彻底避免 Lynx 原生 `<Text>` 穿模遮挡弹窗，且开关弹窗不触发 Canvas 整板重绘（按压或回弹时仅局部复位主键）。

## Considered Options

- **Canvas 内部手绘 7 段位掩码与槽级重绘 + Canvas 内绘弹窗（早期方案，已弃用）**：手绘多边形在小屏缩放下字形精致度不及标准数码管字体，亮度渐变阶段需整窗重画 4 位与单位，且弹窗与叠加层混排易产生层级穿模或整板重绘。
- **整板每帧重绘 + 页面根组件 `setState`（已淘汰）**：每 33ms 触发整页热区节点 diff 与全画布重画，渲染压力过高。
- **离屏 Canvas 精灵图集缓存（已拒绝）**：抖音兴趣卡官方规范明确提示离屏画布在模拟器中可能极慢甚至卡住。
- **外链异步字体（WOFF2）或 SVG 数码管（已拒绝）**：OpenCard 不支持通用 SVG 标签，外链 `.woff2` 在 Android Lynx 兼容性受限且存在首帧闪烁风险。

## Consequences

- **双端真机核验**：OpenCard（Lynx）文档将 `@font-face` 标为 `⚠️ partial`，每次调整字体或卡槽布局后需在 **iOS 与 Android 抖音沙箱真机** 核对 `DSEG7Classic` base64 `.ttf` 加载效果及 `343 × 300`、`370 × 442` 两档卡槽下的数字窗对齐。
- 玩法核心（`game.ts` / `use-game-controller.ts`）与数字窗视图完全解耦；极端情况下若某宿主版本调整 `@font-face` 行为，仅需替换 `LedScreenOverlay` 内部实现即可，不影响状态机与其余 Canvas 区域。
