# 采用开源 DSEG7 子集字体独立叶子层渲染 LED 读数，并将确认弹窗迁出 Canvas

计时挑战前 3 秒需要频繁更新读数。数字窗由独立的 `LedScreenOverlay` 组件使用 DSEG7 Classic Bold（v0.46，SIL OFL 1.1）子集字体渲染，确认框由 `SwitchModeModal` 独立呈现。读数更新无需重画 Canvas。弹窗打开时，若落地页主键仍处于按下态，仅局部复位该键。

本决策替代 [ADR-0001](0001-canvas-bitmask-slot-diff-rendering.md) 中“Canvas 内部手绘七段位掩码与槽级重绘”的部分，继续保留外壳、模式拨片、中央区、主键的 Canvas 脏区重绘及“高频读数不穿透页面根组件”的核心约束。

## 关键设计

1. **字体与加载方式**：
   - 使用开源 `DSEG7Classic-Bold.ttf`（SIL OFL 1.1，可免费商用），通过 `fontTools` 裁剪为仅保留 `0123456789.- !` 的极简子集（约 **2.3 KB**），以 `data:font/ttf;base64,...` 内嵌于 `shared/time-perception/dseg7-font.css`。
   - 遵循 OpenCard / Lynx CSS 规范，不依赖 Android 不支持的 `.woff`/`.woff2`，不发起外网请求、不阻塞 FMP。
2. **灭屏与暗段底影（`LED_OFF`）**：
   - 常规布局的底层常驻一层 `#102443` 的 `88.88` 文本作为熄灭态数码管底影；前景层叠真实数字。
   - 灭屏（`digitsOpacity = 0`）或显示 `00.00` 时，暗段自然透出，无需额外占位 Hack。
3. **窄百位 `1` 与等宽对齐**：
   - `DSEG7Classic` 所有数字与 `-` 均为等宽（`advanceWidth = 816 / 1000`），小数点 `.` 零宽居中在字缝间。
   - 目标时长最高 120 秒。常规读数的百位 `1` 拆分为左侧独立窄槽（`led-hundreds-slot`），仅切换亮红 / 暗蓝颜色，确保 `99.00 ↔ 100.00 ↔ 120.00` 切换时后四位零位移。
   - 四个常规数位独立更新。字体内的 `!` 是等宽空位，用来承托零宽小数点。普通末位变化不会更新小数点、其他数位、底影或单位。
   - 目标上限不约束实际用时。四舍五入后达到 200.00 秒时，用完整整数及等长暗段替代窄百位与两位整数，以常规小数点为右边界缩放。小数点、小数、单位的坐标保持不变。
4. **隐藏横线与最后 305ms 过渡（衔接 [ADR-0003](0003-static-led-dash-and-breath-fadeout.md)）**：
   - 因字体无法单独控制单字笔画，在底影层与前景数字层之间增加独立的 `--.--` 横线层。
   - 最后 305ms 通过前景数字层淡出（`alpha → 0`）与 `--.--` 层淡入（`0 → DASH_LED_ALPHA`）做平滑交叉过渡；隐藏期仅保留静态 `--.--` 层并停止定时器。
5. **高频隔离与弹窗层级**：
   - `LedScreenOverlay` 通过 `forwardRef` + `useImperativeHandle` 接收 `onLiveReadout`，3 秒实时刷新仅触发该叶子组件自身更新，页面根组件与热区 0 重渲染，Canvas 0 重绘。
   - 切模式确认弹窗迁出 Canvas 至 `SwitchModeModal`（`z-index: 20`），位于 LED 数字层（`z-index: 2`）之上、透明点击热区（`z-index: 30`）之下，彻底避免弹窗被 `<Text>` 穿模遮挡，同时开关弹窗不再触发 Canvas 整帧重绘。确认框独立维护组件和样式，与热区复用布局。开窗时停止周期样本，保留隐藏或爆炸截止时间。取消时按实际经过时间恢复。

## Consequences

- **必须双端真机验收**：OpenCard（Lynx）文档将 `@font-face` 标为 `⚠️ partial`，发布前需在 **iOS 与 Android 抖音沙箱真机** 确认 `DSEG7Classic` base64 `.ttf` 正常加载、无回退为系统等宽字体，并核对小卡（343×300）与大卡（370×442）中数字窗与 Canvas 黑底板的视觉对齐。
- 若后续真机实测发现某端（如旧版 Android Lynx）不识别 `@font-face` data URI，可直接按 git 历史或 ADR-0001 方案回退数字窗层，不影响玩法核心与状态机。
