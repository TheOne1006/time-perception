# 普通卡主动升级为沉浸式（`CardRenderMode=1`）

仅在用户**明确要求**“升级为沉浸式”“改成沉浸式卡片”时执行。存量续改默认沿用工程内 `feed/feed-card.json` 的 `CardRenderMode`，不得因默认生产策略自行升级。

## 前置检查

1. 读取 `config/card-routing.json`，沉浸式仅支持 `cardType=post`，保留 `cardData.serviceDomain`（`open` / `closed`）及原有部署方式。若 `cardType=interest` 或缺省，不直接修改 `cardType` 或 Feed 配置。
   若不是作品，先确认用户同意升级为个人页作品，按 `upgrade-to-post.md` 完成迁移并确认 `cardType=post` 后再继续；未确认则停止。
2. 读取 `feed/feed-card.json` 与项目实际 Schema：
   - `TemplateType=5` 且 `CardRenderMode` 为 `0` 或缺省：普通卡，可升级。
   - `CardRenderMode=1`：已是沉浸式，不重复升级；按 `immersive-card.md` 续改。
   - `TemplateType` 缺失或形态值非法：先报告并修复形态判定，不猜测升级。
3. 确认 `opencard/` 已存在；缺 `opencard/` 时先按 `legacy-project-compatibility.md` 处理，升级不触发重新初始化，也不覆盖已有业务代码。
4. **工具链与 SDK**：分别检查根工程和 `opencard/` 实际使用的 `@open-dy/vibecoding-cli`：根工程须支持沉浸式 Feed Schema，`opencard/` 的 lint 须识别 `CardRenderMode=1`。按需核对 SDK 的安全区兜底及跳转按钮支持。能力缺失时，按 [依赖更新](fullstack.md#依赖更新) 对齐各自模板中所需的依赖，安装后重启开发服务并确认新版本生效。不得简化校验或切回普通卡绕过。

## 升级步骤

1. **切换 Schema**：把项目实际使用的 `custom-card-schema.json` 替换为同名 `immersive-card-schema.json`（`scripts/schemas/` 或 `feed/` 中实际生效的位置）。以 `${SKILL_DIR}/templates/taro/feed/immersive-card-schema.json` 为准；不要在同一目录保留两份形态 Schema 混用。
2. **重写 `feed/feed-card.json`**：
   - 保留 `TemplateType=5`，保留 `TemplateStyleType=6`、`DataFetchMode="dynamic"`。
   - 删除 `CardBackgroundUrl`、`RecommendReasonPrefix`、`RecommendReasonSuffix`。
   - 写入 `CardRenderMode: 1`（不支持平台主按钮，按需自绘落地页入口，允许纯卡面；有入口时将旧 API 跳转合并为安全区内唯一的 `<Button openType="navigateToMiniProgram">`）。`Button` 保留为 2～6 字协议字段；`PrimaryColor` 按落地页主题填写 `#RRGGBB`（不走背景图算色）。
   - 保留 `AppID`、`CardAppID`、`PlanName`、`BgMusicUrl`、`ContentInfoList`；`PageIndex` / `AppID` 变化时重新生成 `PageURL`。
   - 不写 Schema 未声明的字段（当前沉浸式 Schema 无 `BgmConfig`）。
3. **卡面全屏适配**：按 `immersive-card.md` 把 `opencard/src/` 从固定 widget 中部区域改为全屏竖屏卡面；主视觉铺满，按布局方式避让上下安全区；确保主要交互按钮不被右侧宿主操作列遮挡。视觉处理以设计 Skill 为准。旧模板若有 `card-presentation.ts`，移除该开关及引用，页面直接调用 `useImmersiveSafeArea()`。保留原业务数据流、`resolveCardData()` 与 CardData 接口，不因换形态重写业务。
4. **交互收敛**：移除拖拽、滑动、长按、滚动和接管宿主手势的实现；卡内只保留点击/双击与一次关键操作，复杂交互继续由落地页承接。
5. **作品规范**：安全区复用 `immersive-card.md` 的 `useImmersiveSafeArea`（底层 SDK `useCardSafeArea`）；如需跳转，按 `immersive-card.md` 在安全区使用唯一的 `<Button openType="navigateToMiniProgram">`（禁用跳转 API）。其余作品规则（禁底部 TabBar、禁 `openSchema` / `ChannelVideo` / `navigateToVideoView`、`BgMusicUrl` 必填、封面流程）继续保留。
6. **音频与动画生命周期**：首帧先出可辨内容；进落地页、切页、隐藏或卸载时停止卡内音频与逐帧动画，返回时幂等恢复。
7. **校验**：执行 `pnpm validate-feed-card`，确认按 `CardRenderMode=1` 校验通过；`pnpm verify` 走同一校验器。

## 验收要点

- `CardRenderMode=1`、`TemplateStyleType=6`、`DataFetchMode="dynamic"`；无普通卡专属字段残留。
- 已确认 `cardType=post`，`serviceDomain` 与升级前一致。
- 全屏无黑边/白边，安全区内关键内容与按钮完整，右侧宿主操作列可读且未被遮挡。
- 有落地页入口时，唯一的自绘入口在安全区内且点击有效；纯卡面无需入口。
- 首帧可辨；切页/进落地页后卡内音频与动画停止，返回后恢复且不叠加。
- 升级失败或 Schema 不支持时如实报告并停止，不降级、不静默回退。
