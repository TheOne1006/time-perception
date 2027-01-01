# 采用开源 DSEG7 子集字体独立叶子层渲染 LED 读数，并将确认弹窗迁出 Canvas

为进一步降低 Canvas 2D 的高频绘制成本（使计时挑战前 3 秒的实时读数刷新与切模式弹窗开关均实现 **0 Canvas 重绘**），我们在不引入 Hack 的前提下，将 LED 数字读数从 `shared/time-perception/renderer.ts` 的手绘七段多边形迁移至独立叶子组件 `LedScreenOverlay`，使用开源 **DSEG7 Classic Bold（v0.46，SIL OFL 1.1）** 裁剪子集字体渲染，并将切模式确认弹窗同步迁出 Canvas 至 `SwitchModeModal` 覆盖层。

本决策替代 [ADR-0001](0001-canvas-bitmask-slot-diff-rendering.md) 中“Canvas 内部手绘七段位掩码与槽级重绘”的部分，继续保留外壳、模式拨片、中央区、主键的 Canvas 脏区重绘及“高频读数不穿透页面根组件”的核心约束。

## 关键设计与无 Hack 约束

1. **字体与加载方式**：
   - 使用开源 `DSEG7Classic-Bold.ttf`（SIL OFL 1.1，可免费商用），通过 `fontTools` 裁剪为仅保留 `0123456789.- !` 的极简子集（约 **2.3 KB**），以 `data:font/ttf;base64,...` 内嵌于 `shared/time-perception/dseg7-font.css`。
   - 遵循 OpenCard / Lynx CSS 规范，不依赖 Android 不支持的 `.woff`/`.woff2`，不发起外网请求、不阻塞 FMP。
2. **灭屏与暗段底影（`LED_OFF`）**：
   - 底层固定常驻一层 `#102443` 的 `88.88` 文本作为熄灭态数码管底影；前景层叠真实数字。
   - 灭屏（`digitsOpacity = 0`）或显示 `00.00` 时，暗段自然透出，无需额外占位 Hack。
3. **窄百位 `1` 与等宽对齐**：
   - `DSEG7Classic` 所有数字与 `-` 均为等宽（`advanceWidth = 816 / 1000`），小数点 `.` 零宽居中在字缝间。
   - 最高 120 秒的百位 `1` 拆分为左侧独立窄槽（`led-hundreds-slot`），仅切换亮红 / 暗蓝颜色，确保 `99.00 ↔ 100.00 ↔ 120.00` 切换时后四位零位移。
4. **隐藏横线与最后 305ms 过渡（衔接 [ADR-0003](0003-static-led-dash-and-breath-fadeout.md)）**：
   - 因字体无法单独控制单字笔画，在底影层与前景数字层之间增加独立的 `--.--` 横线层。
   - 最后 305ms 通过前景数字层淡出（`alpha → 0`）与 `--.--` 层淡入（`0 → DASH_LED_ALPHA`）做平滑交叉过渡；隐藏期仅保留静态 `--.--` 层并停止定时器。
5. **高频隔离与弹窗层级**：
   - `LedScreenOverlay` 通过 `forwardRef` + `useImperativeHandle` 接收 `onLiveReadout`，3 秒实时刷新仅触发该叶子组件自身更新，页面根组件与热区 0 重渲染，Canvas 0 重绘。
   - 切模式确认弹窗迁出 Canvas 至 `SwitchModeModal`（`z-index: 20`），位于 LED 数字层（`z-index: 2`）之上、透明点击热区（`z-index: 30`）之下，彻底避免弹窗被 `<Text>` 穿模遮挡，同时开关弹窗不再触发 Canvas 整帧重绘。

## Consequences

- **必须双端真机验收**：OpenCard（Lynx）文档将 `@font-face` 标为 `⚠️ partial`，发布前需在 **iOS 与 Android 抖音沙箱真机** 确认 `DSEG7Classic` base64 `.ttf` 正常加载、无回退为系统等宽字体，并核对小卡（343×300）与大卡（370×442）中数字窗与 Canvas 黑底板的视觉对齐。
- 若后续真机实测发现某端（如旧版 Android Lynx）不识别 `@font-face` data URI，可直接按 git 历史或 ADR-0001 方案回退数字窗层，不影响玩法核心与状态机。
