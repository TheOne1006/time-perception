# 运行环境与识别

小程序、兴趣卡及其落地页统一区分沙盒、抖音云非线上、抖音云线上三类环境。当前 AI Coding 审核部署属于抖音云非线上；审核身份与 DEV / PROD 资源类型分别判断。涉及环境分流、数据库资源选择、预览或部署问题时先读取本文件。

## 服务端三类环境

本节进程变量与代码示例仅适用于 VeFaaS / Node 普通服务，不适用于中心化函数。中心化 Runtime 不提供 `process` / `process.env`，环境与凭证限制按 [中心化能力准入](managed-functions.md#能力准入) 执行，数据库通过 `ctx.database()` 使用宿主选择的环境。

读取当前服务进程的 `CLOUD_ENV` 和 `APP_ENV`，按表中顺序判断。`CLOUD_ENV` 是抖音云平台注入的系统变量：生产实例为 `PROD`，开发实例为 `DEV`，普通业务配置不能覆写。

| 条件 | 环境 | 数据库资源 |
| --- | --- | --- |
| `CLOUD_ENV === 'PROD'` | 抖音云线上 | PROD |
| `CLOUD_ENV === 'DEV'` | 抖音云非线上，含部署测试和当前 AI Coding 审核部署 | DEV |
| `CLOUD_ENV` 缺失或为空且 `APP_ENV === 'DEV'` | 沙盒 | DEV |
| 其他组合 | 无法确认环境 | 报配置错误并停止依赖环境的操作 |

```ts
function getRuntimeEnvironment(): 'sandbox' | 'cloud-dev' | 'cloud-prod' {
  const cloudEnv = process.env.CLOUD_ENV?.trim()
  if (cloudEnv === 'PROD') return 'cloud-prod'
  if (cloudEnv === 'DEV') return 'cloud-dev'
  if (!cloudEnv && process.env.APP_ENV === 'DEV') return 'sandbox'
  throw new Error('unknown runtime environment')
}
```

- 合法、非空的 `CLOUD_ENV` 优先；非法值不能回退成沙盒。不把值转成大写，也不为缺失值补 `PROD`。
- `APP_ENV` 在抖音云中可能是火山环境名称；`APP_ENV !== 'DEV'` 不能证明线上。`NODE_ENV=production`、内外场、PPE、是否真机或扫码也不能代替上述判断。
- 上例用于识别运行环境与数据库资源类型，不替换 SDK 已有调用链。OpenAPI 保持现有云 / 非云判断，不增加线上 / 非线上分流；Sandbox Ticket 按对应能力 reference 的规则处理。
- DEV / PROD 是资源类型，不能证明具体 AppID、EnvID、数据库是否已开通或权限是否满足。环境不明、绑定不一致或调用失败时停止，不跨 DEV / PROD 自动兜底。

## 入口、服务与版本

| 入口 | 运行端 | 服务环境 | 数据库资源 | 加载版本 |
| --- | --- | --- | --- | --- |
| B 端工作台开发预览 | Web／模拟器 | 沙盒 | DEV | 当前开发预览构建 |
| C 端开发真机预览 | 抖音客户端 | 沙盒 | DEV | 开发预览构建 |
| 部署测试 | 抖音客户端／测试预览宿主 | 抖音云非线上 | DEV | 所选版本的测试产物 |
| 当前 AI Coding 审核部署／对应审核预览 | 审核宿主 | 抖音云非线上 | DEV（审核目标应用） | 对应审核版本 |
| 正式发布 | 抖音客户端／正式宿主 | 抖音云线上 | PROD | 已发布版本 |

共用 DEV 类型不代表共用应用、服务、数据库或代码版本；DEV 与 PROD 数据不会随发布自动同步。`none` 模式下没有业务服务端，仍按实际客户端入口选择资源，不能因表中列出服务环境就新增业务服务端。中心化模式下没有独立 NestJS 业务服务进程，仍按入口判断环境与资源；函数内由宿主注入的 `ctx.database()` 访问对应环境的云数据库，不自行读取、拼接或跨环境复用 DEV / PROD 的 EnvID。中心化函数核对平台已初始化的 DEV / PROD EnvID，未就绪时等待对应环境，不把残留 ServiceID 或 `server_empty` 当作中心化路由配置；混合部署中普通服务与中心化函数分别核对各自入口与环境。

## 前端如何判断

- 前端无法直接读取服务端的 `CLOUD_ENV`；使用平台实际预览／发布入口及目标宿主提供的信息。CodingAgent 当前执行在沙盒，不代表生成代码发布后仍运行在沙盒，不能将当前值固化到所有产物。
- 上表用于核对入口预期的资源及实际请求。构建常量 `DOUYIN_CLOUD_DEV_ENV_ID` 和 `DOUYIN_CLOUD_ENV_ID` 分别提供项目 DEV、PROD 资源 ID，两者可能同时存在。预览通道不会改写调用方传入的 ID。

## 客户端环境选择实现

兴趣卡卡面和落地页统一调用 [getCloudDatabase](cloud-database.md#小程序客户端数据库入口)。SDK 按以下顺序选库，缺少目标环境 ID 时在登录前报错。普通小程序继续沿用原工程约定。

1. 开发模拟器（`platform === 'devtools'`）使用本项目 DEV 库，即使宿主返回 `envType=production` 也一样。
2. 真机开发预览（`envType === 'preview'` 且 `platform !== 'web-devtools'`）使用本项目 DEV 库。
3. 其他入口沿用 `callContainer` 的选库规则。部署测试（`envType === 'development'`）使用本项目 DEV 库，下节的 Web 审核入口使用审核目标应用的环境 ID，其余使用 PROD。仅凭 `web-devtools` 返回的 `preview` 不切换到本项目 DEV 库。

不要在兴趣卡业务层复制分支，或通过 URL、`envType`、平台渠道、当前沙盒变量自行选库。按 [客户端业务验收](cloud-database.md#客户端业务验收) 对照目标应用、实际请求与绑定环境，发现不符时记录为阻塞，不改用其他环境重试。

## 审核环境如何识别

- **服务端**：`CLOUD_ENV=DEV` 无法区分普通开发与审核。当前 AI Coding 审核查询将 `Audit` 映射到审核目标应用的开发环境；是否属于审核部署，以平台审核部署记录及返回的审核 AppID / EnvID / ServiceID、对应版本为准。不能仅凭 `DEV`、变量名包含 `AUDIT` 或请求方自报审核身份判定。
- **特定前端审核预览入口**：现有 SDK 结合 `getSystemInfoSync().platform === 'web-devtools'` 与 `getLaunchOptionsSync().refererInfo.extraData.version === 'audit'` 判断该审核预览入口。只在宿主实际提供这些信号时使用，不扩展为所有审核端的通用判定，也不作为服务端授权依据。
- **资源绑定**：审核是 DEV 类型，但审核目标应用的 EnvID 不保证等于原项目的 `dev_env_id`。审核客户端使用平台返回并绑定的目标 AppID / EnvID；不能把 `AUDIT_DOUYIN_CLOUD_ENV_ID` 加入原项目数据库的自动兜底候选。
- **能力边界**：现有通用服务端变量没有独立审核标识。业务若必须在运行时区分审核与普通开发，而无法获取可信部署信息，应报告标识缺口；不要自行使用未注入的 `APP_DEPLOY_STAGE` 等变量，也不要为数据库 DEV / PROD 选择新增审核分支。

## 验证与排障

- 证据对应同一入口、应用、服务、部署版本和时间点；记录实际 `CLOUD_ENV` / `APP_ENV`、目标资源类型及审核部署关联，不记录凭据。当前沙盒日志或进程时间不能证明测试、审核或线上实例已修复。
- 项目数据库工具的 `EnvType` 是本次查询目标，与 Agent 当前环境分开；当前在沙盒不代表可以省略 PROD 只读预检。按 [数据库预检](database-preflight.md) 执行。
- 工作台登录不等于模拟器访问者登录；B 端需要访问者身份时使用模拟器扫码登录。抖音登录态也不等于 OAuth、隐私或业务能力授权，不伪造身份或授权后数据。
