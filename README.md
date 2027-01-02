# 测测你的时间直觉（时间感知挑战）· 抖音兴趣卡

围绕**目标时长**的双模式时间感知小游戏：**计时挑战**（单人正向盲估）与**时间炸弹**（多人轮流隐藏倒计时）。卡面（OpenCard / Lynx）与落地页（Taro 小程序 / H5）共用核心逻辑与视觉设计，两端独立可玩。

## 核心文档

- [现行需求与验收标准](docs/requirements.md) — 完整业务规则、双端差异与验收基线
- [术语表](GLOSSARY.md) — 统一领域词汇与避用词
- [赛璐璐机甲设计规范](DESIGN.md)（[参考原图](docs/design/cel-mecha.png)） — 视觉风格、配色、主键动效与卡槽尺寸预算
- [架构决策记录](docs/adr/) — 局内切模式确认（0002）、隐藏期静态横线（0003）、分层渲染与 DSEG7 数字层（0004）
- [渲染性能基线报告](docs/performance-report.md) — 三层分治渲染链路与单局刷新频次基线
- [抖音沙箱扫码与故障处理](docs/douyin-preview.md) — PR 构建与测试沙箱出码流程
- [Agent 入口规则](AGENTS.md) — Git Flow 分支规范、PR 发布与最高优先级渲染性能原则

## 环境与依赖安装

本地验证环境：Node.js `24.12.0`、pnpm `10.4.1`、Python 3。卡面拥有独立锁文件，需分别安装：

```bash
pnpm install --frozen-lockfile
pnpm --dir opencard install --ignore-workspace --frozen-lockfile
```

## 本地预览与抖音沙箱调试

**H5 落地页静态预览**（仅展示落地页；完整卡面与跳转需用抖音沙箱真机验证）：

```bash
pnpm run build:h5
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist-web
```

浏览器访问 `http://127.0.0.1:4173/`（按 `Ctrl+C` 停止）。

**抖音沙箱预览**：本仓库采用 Git Flow（`main` 稳定、`develop` 集成），向 `main` 提 PR 会自动触发 `PR build` 与 `Douyin preview` 出码，详见 [docs/douyin-preview.md](docs/douyin-preview.md)。本地同步与扫码速查：

```bash
interest-card-cli upgrade --check --json
interest-card-cli status --json
interest-card-cli push --message "<改动摘要>" --json
interest-card-cli verify --full --json
interest-card-cli preview --json
```

## 测试与构建验证

```bash
# 沙箱同步保护测试与双端单元测试
python3 -B .github/test_preview.py
node --import tsx --test tests/*.test.ts

# 类型检查、代码规范与作品配置校验
pnpm exec tsc --noEmit
pnpm --dir opencard exec tsc --noEmit
pnpm run lint
pnpm --dir opencard run lint
pnpm run validate-feed-card

# 编译卡面、落地页并校验路由
pnpm --dir opencard run build
pnpm run build
pnpm run build:tt
pnpm run check-routes
```

产物位置：卡面 `opencard/dist/`、抖音落地页 `dist-tt/`、网页预览 `dist-web/`。

## 项目目录结构

```text
.
├── shared/                   # 双端共享核心（状态机、布局、Canvas 渲染、DSEG7 数字层、主键动效与确认遮罩）
├── src/                      # 落地页源码（Taro + React，H5 / 抖音小程序）
├── opencard/                 # 兴趣卡卡面工程（独立依赖与构建，含宿主安全区避让）
├── tests/                    # 状态机、控制器、渲染、数字层与安全区单元测试
├── feed/                     # 兴趣卡作品元数据（feed-card.json、custom-card-schema.json）
├── config/                   # 构建与路由配置（index.ts、card-routing.json）
├── scripts/                  # 工程校验、开发与打包脚本
├── server/                   # 主后端服务模板（纯前端 none 模式）
├── closed-domain-server/     # 闭环域后端服务模板
├── types/                    # 全局 TypeScript 类型声明
├── patches/                  # 第三方依赖补丁
├── docs/
│   ├── requirements.md       # 现行需求与验收标准
│   ├── performance-report.md # 渲染性能基线报告
│   ├── douyin-preview.md     # PR 构建与抖音测试沙箱预览说明
│   ├── adr/                  # 架构决策记录（0002–0004）
│   ├── design/cel-mecha.png  # 赛璐璐机甲设计参考图
│   └── agents/               # Agent 协作规范
├── DESIGN.md                 # 赛璐璐机甲设计规范
├── GLOSSARY.md               # 统一业务术语表
├── AGENTS.md                 # Agent 入口规则与渲染性能原则
└── package.json / tsconfig.json / turbo.json / project.tt.json
```
