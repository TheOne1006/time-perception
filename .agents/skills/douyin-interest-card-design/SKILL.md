---
name: douyin-interest-card-design
description: 用于兴趣卡 / Feed 卡 / OpenCard 及其落地页的首版设计、改版与视觉复查，默认按 CardRenderMode=1 全屏沉浸式作品（TemplateType=5）设计，存量兼容 CardRenderMode=0/缺省的普通动态卡。确定首版视觉方向、排版层级与主体素材，产出 DESIGN.md 供实现 skill 落地。仅用于含 .dycard/project.json 的抖音兴趣卡工程。
---

# Design Skill

确定作品的视觉方向、整屏构图、素材和交互反馈。首版不交 emoji 主体占位稿。实现代码、资源映射接入、数据接入、Taro/Lynx 能力和运行验证由实现 skill 负责。

每个工程只维护一份 `DESIGN.md`，已有稿原位更新。

- 平台兴趣卡及其配套落地页写 `/workspace/project/card-app/DESIGN.md`。
- 平台独立落地页写 `/workspace/project/microapp/DESIGN.md`。
- 本地 CLI 工程写到含 `.dycard/project.json` 的工程根目录。

局部改版先看现有设计，只改受影响的内容并复查相邻状态。仅评审沉浸式效果时，读[作品规则](references/immersive/rules.md)、[画布](references/immersive/canvas.md)和[视觉复查](references/immersive/visual-review.md)，根据实图说明问题、影响和修正建议，无需重写设计稿。

## 路由与阅读顺序

1. **确认 Surface 与渲染形态**：
   - Surface：`OpenCard` / `MicroApp` / `both`（完整兴趣卡生产默认 `both`）。
   - 渲染形态：`TemplateType` 统一为 `5`，由 `CardRenderMode` 区分——**新建默认 `CardRenderMode=1`（长图文全屏沉浸式作品，`cardType=post`）**；仅存量已有 `feed/feed-card.json` 且 `CardRenderMode` 为 `0` 或缺省时走普通动态卡。
2. **先读共用视觉与素材规则**：
   - 读 [system.md](references/shared/system.md)（共享 token、面板材质、字体角色、落地页视觉）。
   - 完整读 [visual-assets.md](references/shared/visual-assets.md)。先确定视觉方向。沉浸式作品先构思整屏画面，明确主体与环境的空间关系、信息层级和交互位置，再确定素材计划、生成方式与布局结构。其他形态先确定素材计划，再选布局。
   - 按下方对应指南确定构图与操作位置后再生图，代表素材通过后才成套生产。
3. **按形态进入独立指南（只读命中的一条，不混读另一形态）**：
   - **沉浸式作品（`CardRenderMode=1`，新建默认）**：读 [immersive/guide.md](references/immersive/guide.md) → [immersive/rules.md](references/immersive/rules.md)，按[画布](references/immersive/canvas.md)预留操作位置，新建或整体改版时读[整屏构图](references/immersive/composition.md)。按需选读[玩法结构](references/immersive/layout.md)或[局部组件](references/immersive/component.md)，不套旧卡壳层。将[视觉复查](references/immersive/visual-review.md)的检查条件交给实现方。
   - **存量普通动态卡（`CardRenderMode=0` 或缺省）**：读 [classic/guide.md](references/classic/guide.md) → [classic/widget.md](references/classic/widget.md)，按需从 [classic/layout.md](references/classic/layout.md) 或 [classic/component.md](references/classic/component.md) 选参考。
   - **仅落地页（`Surface=MicroApp`）**：独立页面不读卡片目录，按 [handoff.md](references/shared/handoff.md) 输出 `DESIGN.md`。仅修改兴趣卡配套页时更新原工程的设计稿，保留已有卡面契约与作品态导航限制。
   - **SAR 2D / 3D 游戏或卡内试玩**：另读 [sar-game.md](references/shared/sar-game.md)（宿主外壳与普通 UI 沿用本 Skill，游戏方案仍写游戏工程 `prototype.md`）。
4. **交付前强制校验**：
   - 按命中指南与 [handoff.md](references/shared/handoff.md) 写完 `DESIGN.md`（含唯一 `## 视觉交接契约` JSON 块）后，运行：
     `python3 <本 skill 实际目录>/scripts/check-design.py <DESIGN.md 实际路径>`
   - **必须修正到返回 `ok: true` 才进入业务 UI 实现**，并结合实际读图核对正文与素材一致，不把脚本通过当作美观或运行验收。

沉浸式示例位于 `assets/immersive/{component,layout}/`；普通卡沿用 `assets/component/`、`assets/layout/` 和 `assets/shared/widget-shell.css`。只读选中条目及其依赖，核对宿主单位基准和实际内框后适配。
