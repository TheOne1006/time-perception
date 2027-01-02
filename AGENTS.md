## Git Flow 分支管理

本仓库采用 Git Flow。`main` 保存稳定版本，`develop` 集成下一版改动。开始前核对工作区和远端分支，继续已有任务时沿用原分支。

- 本仓库已安装并初始化 `git flow`（AVH Edition，`master=main`，`develop=develop`），分支操作统一使用 `git flow` 命令而非手动 `checkout`/`merge`：
  - 新功能：`git flow feature start <slug>` → 完成后 `GIT_MERGE_AUTOEDIT=no git flow feature finish <slug>`。
  - 常规修复：`git flow bugfix start <slug>` → 完成后 `GIT_MERGE_AUTOEDIT=no git flow bugfix finish <slug>`。
  - 正式发版：`git flow release start <version>` → 校验通过后 `GIT_MERGE_AUTOEDIT=no git flow release finish -m "Release <version>: ..." <version>`（自动合入 `main`、在合并提交打 `<version>` 标签并回合 `develop`）→ `git push origin main develop --tags`。
  - 紧急修复：`git flow hotfix start <version>` → 完成后 `GIT_MERGE_AUTOEDIT=no git flow hotfix finish -m "Hotfix <version>: ..." <version>` → `git push origin main develop --tags`。
  - 用户授权正式发布到抖音平台时，在项目根目录按 `douyin-interest-card-cli` 流程执行 `upgrade --check` → `push` → `verify` → `precheck` → `publish check` → `publish submit`。
- 当前预览工作流只监听目标为 `main` 的 PR。功能分支可向 `main` 开预览 PR，预览通过后仍按上述 `git flow` 流程集成。版本发布时核对发布分支最新提交的构建与沙箱结果。
- 仅请求「PR 发布」时停在测试预览。合并、打标签和正式上线分别按用户授权执行。

## PR 发布

在本项目中，用户说「PR 发布」或「发 PR 测试版」时，默认执行以下完整流程，目标是在抖音测试沙箱生成可扫码的真机预览。

1. 将本次改动提交并推送到本仓库的开发分支，创建或更新目标为 `main` 的 PR。已有对应 PR 时沿用原分支，草稿 PR 也可以触发构建。
2. 让 GitHub Actions 的 `PR build` 负责测试、编译和打包卡面与落地页。等待构建通过，再跟踪同一提交的 `Douyin preview`，确认沙箱同步、完整校验和预览码生成结果。默认不在本地重复打包或直接推送沙箱。
3. 返回 PR 链接、提交号和两次运行的链接，并在当前对话展示预览码（或提供 Actions 步骤日志与明文预览图 Artifact 入口）。分别报告构建、完整校验和出码状态，出码成功不代表校验通过或真机已验收。
4. 遇到失败时排查并在原 PR 修复、复跑。若工作流尚未启用、授权失效或沙箱有冲突，说明阻塞原因。不要强制覆盖沙箱，也不要在公开仓库或日志中暴露登录信息。

**PR 发布只到测试预览为止。** 不自动合并 PR，不送审、不上线。正式发布仍由用户在本地手动操作。具体步骤见 [抖音沙箱预览](docs/douyin-preview.md)。

## Agent skills

### Issue tracker

需求和任务保存在 `.scratch/`，详见 [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md)。

### Triage labels

使用五个默认标签，详见 [docs/agents/triage-labels.md](docs/agents/triage-labels.md)。

### Domain docs

卡面和落地页共用一套术语表、现行需求标准与决策记录：先读 [GLOSSARY.md](GLOSSARY.md)、[docs/requirements.md](docs/requirements.md) 与 [DESIGN.md](DESIGN.md)，再查阅 [docs/adr/](docs/adr/)，协作规则详见 [docs/agents/domain.md](docs/agents/domain.md)。

### 模式命名规范

本项目两个游戏模式的正式中文名称已定稿，玩家可见文案、设计文档、术语表、需求与任务中均需统一使用，不再沿用旧称或临时名称：

- **计时挑战**（左侧默认模式）：从零正向计时、凭感觉停止、比拼与目标时长偏差的玩法（不再使用「盲计时」「盲按挑战」等旧称）。
- **时间炸弹**（右侧模式）：多人轮流暂停交接、隐藏剩余时间、倒计时归零爆炸出局的玩法（不再使用「接力计时」「定时炸弹」等旧称）。

完整定义与避用词以 [GLOSSARY.md](GLOSSARY.md) 为准。

## 渲染性能原则（最高优先级）

本项目运行在抖音兴趣卡（OpenCard / Lynx）与小程序落地页，**降低渲染压力、减少无效重绘是所有设计与实现决策的最高原则**。任何新功能、动效或 UI 改版都必须服从以下约束：

1. **按变化区域 Diff 重绘，禁止无脑整板/整窗重绘**：数字读数更新必须按位 Diff（例如 `00.01 → 00.02` 仅重绘变化的末位，未变数位、小数点与「秒」字不重绘）；按钮按压、模式切换、状态区变更优先做局部脏区重绘，避免重复绘制静态外壳。
2. **高频刷新不穿透 React 根组件**：计时挑战前 3 秒等高频读数刷新不得在页面根组件持续 `setState` 触发整页与热区重建；应直接驱动局部渲染层，或严格隔离在独立叶子节点内。
3. **非必要零持续动画循环**：待机态、计时挑战隐藏期、时间炸弹全程均不运行周期重绘循环；状态提示优先静态或离散事件触发，不做无意义的持续闪烁。
4. **严格遵守抖音兴趣卡（OpenCard / Lynx）运行时边界**：不使用 OpenCard 白名单外的 SVG / HTML 标签，不依赖 OpenCard 2D Canvas 缺失的 `Path2D`、`Canvas.requestAnimationFrame`；不盲目依赖离屏 Canvas（官方明确提示兴趣卡模拟器里离屏画布可能极慢或卡住）；使用 Canvas 阴影后必须重置 `shadowColor`/`shadowBlur`；`useDidHide` 与卸载时必须立即清理全部定时器；**作品卡（`cardType=post`）严格遵守 `@open-dy/vibecoding-sdk-opencard` 的 `postCard/click-only` 规则，仅使用 `onClick`，禁止绑定任何 `onTouchStart`/`onTouchEnd`/`onTouchCancel`/`onTouchMove` 等触摸手势事件**（触控按压与横滑调秒仅在落地页 `src/` 启用）。

@RTK.md
