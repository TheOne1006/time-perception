# 时间感知 · 渲染性能基线报告

2027-01-01 · 适用范围：卡面（OpenCard / Lynx）与落地页（Taro 小程序 / H5）

## 现行渲染架构

按 [ADR-0004](docs/adr/0004-dseg7-font-led-overlay-and-dom-modal.md) 与 [AGENTS.md](AGENTS.md) 渲染性能原则，两端共享 `shared/time-perception/` 的三层分治渲染链路：

1. **单张 Canvas 2D 低频脏区渲染（`renderer.ts`）**：
   - 静态机甲外壳与黑色数字窗底框仅在创建渲染器时绘制。时间炸弹归零后，独立图层闪红 5 次，期间不触发 Canvas 重画。
   - 模式拨片（`mode`）、中央状态/刻度预设区（`center`）、底部主键（`primary`）独立比对状态快照，仅重绘发生变化的脏区；两端主键按压只画键帽所在区域。单次卡面反馈最多 7 帧，160 ms 结束，落地页按住不循环。
   - 零外部图片贴图、零离屏 Canvas、零 `Path2D` / SVG。
2. **DSEG7 独立数字叶子层（`LedScreenOverlay.tsx` + `dseg7-font.css`）**：
   - 内嵌约 `2.3 KB` 的 `DSEG7Classic-Bold.ttf` 极简子集（`0123456789.- !`，base64 TTF data URI），避免冷启动网络字体闪烁。
   - 常规读数（`< 200.00` 秒）左侧常驻窄百位 `1`，四个常规数位由 `memo(Glyph)` 独立承载，`00.01 → 00.02` 仅提交末位 `<Text>` 节点，底影 `88.88`、小数点与单位「秒」零重绘。
   - 计时挑战前 3 秒实时样本通过 `ref` 直达 `LedScreenOverlay`，页面根组件与透明热区层重渲染次数为 `0`，Canvas 重绘次数为 `0`。
   - 超时结算达到 `200.00` 秒及以上时，仅整数区切换为自适应字号的 `LongResult`，重置后恢复常规布局。
3. **独立 DOM 确认遮罩（`SwitchModeModal.tsx`）**：
   - 局内切模式确认遮罩独立挂载在数字层之上、热区层之下，开关弹窗不触发 Canvas 全板重绘；开窗期间停止前 3 秒实时采样，仅保留隐藏或爆炸截止定时器。

## 单局刷新频次基线

| 场景 | 前 3 秒实时样本（`LedScreenOverlay`） | 页面根组件额外重渲染 | Canvas 周期重绘 | 隐藏期 / 待机 / 暂停周期定时器 |
| --- | --- | --- | --- | --- |
| 计时挑战（目标 `≤ 6` 秒） | `0` 次（开局即静态 `--.--`） | `0` 次 | `0` 次 | `0` 个 |
| 计时挑战（目标 `> 6` 秒） | 最多约 `90` 次（`33ms` 步进，含 [ADR-0003](docs/adr/0003-static-led-dash-and-breath-fadeout.md) 两次轻闪与末段 `305ms` 交叉渐变） | `0` 次（仅满 `3.00s` 提交一次隐藏态） | `0` 次 | 满 `3.00s` 后 `0` 个 |
| 时间炸弹（运行 / 暂停交接 / 归零） | `0` 次（运行与暂停全程静态 `--.--`） | `0` 次 | `0` 次（状态切换与主键反馈按需更新） | 运行中仅保留归零定时器。归零后图层逐次安排亮灭，最多一个待执行定时器 |

## 验证覆盖与真机边界

- **本地自动化验证**：[overlay.test.ts](tests/time-perception/overlay.test.ts)、[controller.test.ts](tests/time-perception/controller.test.ts)、[renderer.test.ts](tests/time-perception/renderer.test.ts)、[game.test.ts](tests/time-perception/game.test.ts) 与 [safe-area.test.ts](tests/time-perception/safe-area.test.ts) 使用模拟时钟、模拟画布与 Taro 测试渲染器核对了末位按位提交、同值零重画、根组件零周期刷新、弹窗遮挡停刷与跨 3 秒恢复、切后台清理及动态安全区稳定门槛。
- **真机指标说明**：本地测试不替代手机 GPU 绘制调用、帧回调间隔 P95、宿主内存与冷启动耗时采集；发布前须在抖音沙箱及 iOS / Android 真机复核 `343 × 300` 与 `370 × 442` 两档卡槽下的字体呈现与触控响应。
