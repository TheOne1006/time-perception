# 时间感知 · 抖音兴趣卡

**界面设计**　构建卡面和落地页前，先看[白青机甲设计与交互说明](DESIGN.md)。以[赛璐璐机甲](docs/design/white-cyan/01-cel-mecha.png)为主，按[扁平机甲](docs/design/white-cyan/02-flat-mecha.png)简化小屏装饰。

**用 GitHub 调试**　从本仓库分支向 `main` 提 PR，后续提交自动测试和打包。查看[抖音沙箱扫码与故障处理](docs/douyin-preview.md)。正式发布仍由人从本地操作。

<a id="workflow"></a>
## 开发一个功能的完整流程

点击步骤查看对应的提示词和命令。第一次写代码前，先完成[环境与 Git 准备](#setup)。

| 步骤 | 使用的 Skill 或工具 | 作用 |
| --- | --- | --- |
| [① 需求沟通](#discuss) | `grill-with-docs` | 通过问答明确玩法和验收条件 |
| [② 原型验证（可选）](#prototype) | `prototype` | 试一遍核心交互，判断玩法是否好用 |
| [③ 编写需求](#spec) | `to-spec` | 把确认的需求写进 `spec.md` |
| [④ 拆分任务](#tickets) | `to-tickets` | 拆成能单独验收的任务，标明先后依赖 |
| [⑤ 测试驱动开发](#tdd) | `tdd` | 先写一个失败的测试，再实现对应行为 |
| [⑥ 自动开发](#implement) | `implement` / `implement-spec` | 自动完成一项任务或整份需求 |
| [⑦ 运行预览](#local-preview) | pnpm / 抖音 CLI | 在电脑上看落地页，用[真机](#sandbox)验证卡面和跳转 |
| [⑧ 代码审核](#review) | `code-review` | 对照需求和代码规范，查遗漏和风险 |
| [⑨ 构建验证](#build) | pnpm / Node.js | 跑测试、检查类型、编译并校验路由 |
| [⑩ 提交代码](#commit) | Git / `pr` | 保存本地版本，按需推送并起草合并请求 |

**⑤ 和 ⑥ 选一条路线即可。** 想先看效果再提交，选 ⑤。想让 Codex 自动完成任务，选 ⑥。自动开发已包含测试驱动开发，`implement` 默认先提交再审查。

**只想看当前版本？** 在已登录抖音 CLI 的工程根目录运行 `interest-card-cli open` 打开创作者中心。[本地预览](#local-preview)看电脑上的改动，[手机扫码](#sandbox)看已同步到抖音沙箱的版本。

下文的 `$mattpocock-skills:…` 发给 Codex，`bash` 代码块在项目根目录的终端运行。可在 Codex 输入 `$` 搜索技能。示例功能名 `time-challenge` 和任务名按实际生成的文件替换。

<a id="discuss"></a>
## ① 需求沟通

第一次做这个功能，可以把下面这句话发给 Codex。

```text
$mattpocock-skills:grill-with-docs 我想做一张“时间感知”兴趣卡。请一次问我一个问题，先弄清玩家做什么、怎样看到结果、卡面和落地页各负责什么，最后列出可验证的验收条件。先不写业务代码。
```

<a id="prototype"></a>
## ② 原型验证（可选）

如果已经确定交互方式，直接去[编写需求](#spec)。如果还有疑问，先挑一个最想验证的问题。

```text
$mattpocock-skills:prototype 做一个可丢弃的交互原型，只验证玩家第一次打开时能否看懂怎样开始和结束一轮。告诉我如何体验，先不改正式页面。
```

<a id="spec"></a>
## ③ 编写需求

```text
$mattpocock-skills:to-spec 把刚才确认的首版需求写到 .scratch/time-challenge/spec.md，包含验收条件、测试范围和本次不做的内容。
```

打开规格，确认玩法和验收条件都符合你的想法。细节不清时先回到[需求沟通](#discuss)。

<a id="tickets"></a>
## ④ 拆分任务

```text
$mattpocock-skills:to-tickets 读取 .scratch/time-challenge/spec.md，按能单独演示的行为拆分，列出依赖，等我确认后再写入。
```

确认后，任务会逐个写入 `.scratch/time-challenge/issues/`。让 Codex 推荐第一项任务，记下文件路径。

```text
列出这个功能里 ready-for-agent 且前置任务已完成的任务，推荐最先做的一项，告诉我文件路径和验收方法。
```

如果手头只有一句模糊的反馈，用 `$mattpocock-skills:triage` 评估任务并标注缺失信息。

<a id="setup"></a>
## 开发前准备 · 安装依赖与建立 Git 基线

本机验证使用 Node.js 24.12.0、pnpm 10.4.1 和 Python 3。项目指定的 pnpm 版本见 [package.json](package.json)。卡面有[独立锁文件](opencard/pnpm-lock.yaml)，需要单独安装。

```bash
node --version
pnpm --version
pnpm install --frozen-lockfile
pnpm --dir opencard install --ignore-workspace --frozen-lockfile
```

**首次提交前**先运行 `git status -sb`。看到 `No commits yet on main` 表示仓库已建好，可以直接暂存初始版本。仅在提示当前目录不属于 Git 仓库时执行 `git init -b main`。已有提交的项目跳到创建功能分支。初始提交让后面的审查能区分原始模板和功能变更。

```bash
git status -sb
git add -- .gitignore .editorconfig .npmrc AGENTS.md README.md docs/agents
git add -- package.json pnpm-lock.yaml pnpm-workspace.yaml patches scripts config types
git add -- babel.config.js eslint.config.mjs postcss.config.mjs tsconfig.json turbo.json
git add -- project.config.json project.tt.json feed src opencard server closed-domain-server
git diff --cached --stat
```

核对暂存区，确保没有凭据、环境变量文件、个人绑定信息或构建产物。上面只选工程文件和操作文档，功能规格和任务随对应功能提交。

如果还有 `?? .agents/`，这是抖音 CLI 安装的项目技能。希望整个团队共享同一份技能时，检查后用 `git add -- .agents/skills` 一起提交。仅供本机使用时，可在 `.git/info/exclude` 加一行 `/.agents/skills/`，避免代码审查把这些文件全部算进本次改动。

确认范围后保存初始版本。

```bash
git commit -m "chore: 保存时间感知初始模板和开发说明"
```

**每次开发新功能**，从干净的主分支创建功能分支。下文假定主分支名为 `main`。继续已有任务时切回原功能分支即可。

```bash
git status --short
git switch main
git switch -c feat/time-challenge
```

<a id="tdd"></a>
## ⑤ 测试驱动开发

推荐第一次先做一项任务，自己看过结果再提交。把示例路径换成上一步拿到的任务路径，再把下面这段话发给 Codex。

```text
$mattpocock-skills:tdd 读取 .scratch/time-challenge/spec.md 和 .scratch/time-challenge/issues/01-start.md。一次验证一个行为。使用 node:test 和 tsx，在 tests/ 下写 .test.ts 文件。先运行并解释失败，再写最少的代码让它通过。最后跑全部测试和两端类型检查。保留改动供我审查，先不提交、不推送。
```

比如需求约定“第二次点击结束计时”，就用可控制的时间输入模拟两次点击，断言结果与时间差一致。再覆盖重复点击、重新开始等已确认的边界。避免让测试真的等待几秒钟。

<a id="implement"></a>
## ⑥ 自动开发

| 想怎么推进 | 用哪个技能 | 提交行为 |
| --- | --- | --- |
| 自己先验收再提交 | `tdd` 完成后直接到[运行预览](#local-preview) | 你决定提交时机 |
| 自动完成一项任务 | `$mattpocock-skills:implement 实现 .scratch/time-challenge/issues/01-start.md` | 默认在当前分支提交，再审查本轮提交，修复会追加提交 |
| 自动完成整份规格 | `$mattpocock-skills:implement-spec 实现 .scratch/time-challenge/spec.md 及对应任务` | 需要已有 Git 基线和已提交的规格、任务。技能使用独立工作区，按依赖分派任务，合并到集成分支并审查 |

自动路线仍要核对实际测试、构建和真机结果。已提交的变更无需重复提交。实现前按抖音技能检查项目运行状态，卡面代码在 [opencard/src/](opencard/src/)，落地页在 [src/](src/)，作品信息在 [feed/feed-card.json](feed/feed-card.json)。

<a id="local-preview"></a>
## ⑦ 运行预览

```bash
pnpm run build:h5
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist-web
```

浏览器打开 [http://127.0.0.1:4173/](http://127.0.0.1:4173/)。初始模板会显示空白落地页提示。改代码后在另一个终端重新运行 `pnpm run build:h5` 并刷新。按 `Ctrl+C` 停止服务。端口已占用就换一个，同时改访问地址。

这个地址只展示落地页。完整卡面、跳转和宿主行为请用[抖音沙箱与真机预览](#sandbox)验证。根目录的 `pnpm run dev:h5` 会先强制结束占用 10086 端口的进程，日常查看可用上面的静态预览。

<a id="review"></a>
## ⑧ 代码审核

在功能分支上用这条指令发起审查。

```text
$mattpocock-skills:code-review 以 main 为基准，按 .scratch/time-challenge/spec.md 和本轮任务，分别检查代码规范与需求符合度。包含未跟踪文件。列出文件位置、影响、遗漏的测试和建议，先只报告问题。
```

只审查尚未提交的改动时，可把 `main` 换成 `HEAD`。如果任务已自动提交，使用 `main` 或开发前的提交号。修复问题后重新跑[测试和构建](#build)，再复查改动。

<a id="build"></a>
## ⑨ 构建验证

模板没有 `pnpm test` 脚本，也没有业务用例。在[测试驱动开发](#tdd)中创建测试后，用以下命令运行。第一行的文件名换成实际文件名，第二行运行 `tests/` 直属目录下的全部用例。

```bash
node --import tsx --test tests/time-challenge.test.ts
node --import tsx --test tests/*.test.ts
```

逐条执行下面的命令。发现失败就查看第一处报错，修复后复跑。类型检查、静态检查和构建分别验证不同问题。

```bash
# 检查两端类型
pnpm exec tsc --noEmit
pnpm --dir opencard exec tsc --noEmit

# 检查落地页、卡面和作品配置
pnpm run lint
pnpm --dir opencard run lint
pnpm run validate-feed-card

# 单独编译卡面和抖音落地页
pnpm --dir opencard run build
pnpm run build:tt

# 整包构建会生成路由检查需要的文件
pnpm run build
pnpm run check-routes
```

卡面产物在 `opencard/dist/`，抖音落地页在 `dist-tt/`，网页预览在 `dist-web/`。若提示缺少路由文件，先确认整包构建已成功。

### 初始模板实测结果（临时副本）

| 检查 | 结果与下一步 |
| --- | --- |
| 安装、两端类型、卡面 lint、三种前端构建、整包构建、构建后路由检查 | 通过。网页首页和直接引用的脚本、样式均返回 HTTP 200 |
| 根目录 `lint` | 未通过。落地页仍是空模板，完成 [首页](src/pages/index/index.tsx) 后复查 |
| `validate-feed-card` | 未通过。`ContentInfoList[0].PageURL` 为空。按真实落地页路由和平台规则配置后复查 |
| 业务测试、云端校验和真机 | 尚未验收。首个功能应补业务用例，并记录实际操作结果 |

<a id="commit"></a>
## ⑩ 提交代码

先看 `git status --short` 和 `git diff`。用 `git add -p` 选取已跟踪文件的变更，对新文件按实际路径单独添加。下面以首个功能为例。

```bash
git status --short
git diff
git add -p
git add -- .scratch/time-challenge tests/time-challenge.test.ts
# 如有新建的源码、术语或决策文件，也按实际路径 git add
git diff --cached --check
git diff --cached
```

确认暂存区完整且测试结果符合预期后，提交本轮改动并核对提交号。

```bash
git commit -m "feat: 实现时间感知首轮交互"
git log -1 --oneline
git status --short
```

如需团队评审，先用 `git remote -v` 确认已配置自己的远端。有 `origin` 且准备好共享代码时执行 `git push -u origin HEAD`。用 `$mattpocock-skills:pr` 起草变更摘要、验证证据和合并风险，再到仓库创建合并请求。只用本地 Git 可以跳过远端操作。

<a id="sandbox"></a>
## 同步到抖音沙箱，验证卡面与真机

本地 `git commit` 保存版本，`git push` 同步 Git 远端，`interest-card-cli push` 同步抖音沙箱。三者分别执行。只查看既有沙箱时跳过同步步骤。

**确认环境**。在含 `.dycard/project.json` 的已绑定工程执行。先检查 CLI 版本，有更新时执行 `interest-card-cli upgrade --json`。核对项目名、待同步文件和冲突，尤其留意本地文档与任务是否适合上传。

```bash
interest-card-cli upgrade --check --json
interest-card-cli status --runtime --json
interest-card-cli status --json
```

**准备同步时**，确认无冲突后再运行。若出现 `.remote` 文件，先比较并合并两份内容，处理完冲突再继续。同步后检查 `ok`、`data.committed` 和 `conflicts`，再进行完整校验。

```bash
interest-card-cli push --message "更新首轮交互" --json
interest-card-cli status --json
interest-card-cli verify --full --json
```

**查看抖音中的实际效果**。依次检查整张卡、卡面细节和落地页，打开命令回执中 `artifacts[].path` 对应的图片，确认文字、布局和按钮正常。独立打开落地页后，还要从卡面实际点击入口验证跳转。

```bash
interest-card-cli browser open --shot card
interest-card-cli browser shot --area face --name face
interest-card-cli browser open --page landing --shot landing
interest-card-cli browser read console --level error
interest-card-cli browser close
interest-card-cli preview --json
```

用抖音扫描 `data.qrImagePath` 指向的二维码，过期时间看 `data.expiresAtText`。服务异常先查 `interest-card-cli dev status --json`，必要时执行 `interest-card-cli dev restart --json`。

**验收收尾**。按规格实际走完一轮，复查重新开始、连续点击、切出再返回、卡面跳转和结果显示。把设备、提交号、通过项和未通过项记到任务的 `## Comments`，验收通过后标为 `Status: resolved`，将记录补入 Git。若有问题，回到[测试驱动开发](#tdd)补回归测试。预览完成后仍需单独决定是否送审发布。

## 维护初始化配置

入口是 [AGENTS.md](AGENTS.md)。日常直接修改[任务管理](docs/agents/issue-tracker.md)、[分诊标签](docs/agents/triage-labels.md)和[术语与决策](docs/agents/domain.md)。`.scratch/`、`GLOSSARY.md` 和 `docs/adr/` 在有实际内容时创建。仅在切换任务管理方式或重新初始化时运行 `$mattpocock-skills:setup-matt-pocock-skills`。

## 项目目录结构

```text
.
├── src/                      # 落地页源码（Taro + React，H5 / 抖音小程序）
│   ├── pages/                # 页面目录（落地页入口等）
│   ├── components/           # 落地页通用组件
│   ├── hooks/                # 自定义 React Hooks
│   ├── lib/                  # 业务工具与逻辑模块
│   ├── assets/               # 静态资源
│   └── app.ts / app.config.ts / network.ts  # 应用入口、路由配置与网络封装
│
├── opencard/                 # 兴趣卡卡面工程（独立依赖与构建）
│   ├── src/                  # 卡面业务源码
│   ├── card-data/            # 卡面本地模拟数据
│   ├── config/               # 卡面构建配置
│   ├── types/                # 卡面类型声明
│   └── project.card.json / package.json     # 卡面工程与依赖配置
│
├── feed/                     # 兴趣卡作品元数据
│   ├── feed-card.json        # 作品配置（标题、跳转路由等）
│   └── custom-card-schema.json # 自定义卡片 Schema
│
├── server/                   # 主后端服务（NestJS）
│   ├── src/                  # 服务端业务源码
│   └── scripts/ / Dockerfile / run.sh       # 构建、部署与启动脚本
│
├── closed-domain-server/     # 闭环域后端服务（NestJS）
│   ├── src/                  # 服务端业务源码
│   └── scripts/ / Dockerfile / run.sh       # 构建、部署与启动脚本
│
├── config/                   # 根目录构建与路由配置
│   ├── index.ts              # Taro 编译配置
│   └── card-routing.json     # 卡面与落地页路由映射
│
├── scripts/                  # 工程校验、开发与打包脚本
│   ├── check-routes.js       # 路由一致性校验
│   ├── validate-feed-card.js # feed-card.json 校验
│   └── dev_run.sh / lint.sh / pack.sh       # 启动、检查与打包脚本
│
├── types/                    # 全局 TypeScript 类型声明（宿主能力、组件等）
├── patches/                  # 第三方依赖补丁（pnpm patch）
│
├── docs/                     # 项目文档
│   └── agents/               # Agent 协作规范（任务管理、分诊标签、术语与决策）
├── .agents/                  # 抖音 CLI 安装的项目级 Skills
├── AGENTS.md                 # Agent 入口说明
└── package.json / tsconfig.json / turbo.json / project.tt.json  # 根目录工程与工具链配置
```
