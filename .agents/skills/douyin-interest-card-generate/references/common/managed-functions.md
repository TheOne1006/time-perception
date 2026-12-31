# 中心化函数与混合部署

## 排障入口

无服务端项目是合法实现，不因处于测试泳道或存在 `managed-func/` 目录就要求升级 v2。开发与构建只为 v2 且 `server.artifacts.centralized=true` 的项目编译中心化函数；未声明中心化业务时，空目录或 `functions:{}` 不触发编译。已声明中心化函数、路由或部署模式但配置不匹配时，按实际业务完整迁移配置与 Manifest，不能只修改 version 或隐藏业务函数来通过。

已有接口失败、预览数据异常、错误降级或怀疑函数未执行时，先加载同级 `microapp-debug-pipeline`；若其中有 `references/managed-runtime-debug.md` 则读取详细流程，旧 Debug 未包含该文件时按以下步骤继续，不依赖未发布文档：

1. 固定项目、页面动作、时间和实际 `path + method`，只关联本轮请求；普通路由沿用原 Debug 流程。
2. 读取路由、Manifest、`build-state.json` 与 `current.json`，核对 ready、BuildID 和摘要；静态一致不代表 Runtime 已执行。
3. 用当前工具可见的浏览器请求、原始响应、RequestID 与脱敏日志核实执行和数据库/OpenAPI 参数、业务码；优先按下节读取沙盒中心化 req/resp。日志缺失记 unknown，不虚构平台工具。
4. 对照函数 catch、外层包装、`data` 解析和最终 `views` 状态确定最早可见失败；HTTP 200 和 `success:true` 不代替业务成功。
5. 只修已确认且在权限范围内的问题，重走原动作验证实际数据与 UI；响应不明的写入先查询对账，不重复提交。无权修复的平台问题保留具体证据与缺口。

中心化 GET Feed 的 Verify HTTP 探测被跳过，只表示该检查未验证执行；沙盒页面预览会走中心化执行链路。两域 Empty、缺普通服务端端口、HTTP 200 或浏览器日志为空均不能证明函数未执行。缺证据保留 unknown/blocked；不要重建已存在集合、改资源环境或回退 VeFaaS 来掩盖错误。

## 中心化接口调用日志

中心化函数在远端 Runtime 执行，CodingAgent 从当前项目沙盒的 `/workspace/tmp/microapp-logs/dev.log` 感知调用。平台在调用前后分别记录脱敏 req/resp，并与 Runtime 返回的业务日志一起异步追加到该文件；业务函数没有 `console` 打印时仍有 req/resp，RPC 失败或无响应也会记录。此链路适用于经过平台的中心化沙盒预览，不代表审核、抖音云 DEV 或线上日志已写入沙盒。

在当前沙盒先读取有界窗口，不修改日志文件：

```bash
tail -n 300 /workspace/tmp/microapp-logs/dev.log | rg -F '[centralized]'
```

在已绑定项目的本地工作区，可沿用现有 CLI 入口；未绑定时显式提供实际 `--project`：

```bash
interest-card-cli logs --all --service server --grep centralized --lines 200 --json
```

`--all` 允许跨开发运行查找，仍受日志保留和扫描窗口限制；不能将上一运行的记录当作本轮证据。示意格式如下，字段和 ID 以实际日志为准：

```text
[2026-12-23 19:18:33][centralized] [server] [stdout] request_id="..." build_id="build-..." method="GET" path="/api/dy_card/data" log="req={...}"
[2026-12-23 19:18:33][centralized] [server] [stdout] request_id="..." build_id="build-..." method="GET" path="/api/dy_card/data" log="resp={...}"
```

1. 固定本轮页面动作、时间、实际方法与业务路径，核对 `build-state.json/current.json` 的 ready BuildID；再关联日志中的 `request_id + build_id + method + path`。同路径不同方法、其他项目、旧 BuildID 的日志不能混用。
2. `log` 中的 `req=` 是平台实际准备发送给 Runtime 的请求字段投影，包含 path、method、app/env/build 标识、header、query 和 JSON body。它证明调用已进入请求阶段，不能单独证明完成；不要求业务额外新增日志接口或先执行列表查询。
3. `resp=` 中的 `response.status/header/body` 是 Runtime 返回内容，`base_resp.status_code/status_message` 与 `error` 用于核对执行错误；`response:null` 表示没有下游响应。有响应也须继续检查业务码、外层包装、`data` 解析及最终 UI；HTTP 200 或 `success:true` 不替代业务成功。
4. `response.logs_count=0` 只表示 Runtime 没有返回业务打印，不表示接口未调用。JSON 数字保持原文；正文可能被脱敏、非 JSON 省略或以 `[TRUNCATED]` 标记截断，不猜测缺失字段，也不要求输出身份、Ticket、Token 或 Bundle 源码。
5. 注入是异步且尽力写入，文件暂时无记录不证明接口未调用或失败。先核对项目、时间窗口、BuildID、路由和实际 HTTP 响应，再检查日志保留与平台部署版本；旧版本可能只在业务日志非空时注入。平台日志可见时，用同一 RequestID 查 `Sandbox log append completed/failed/skipped`：completed 证明写入接口成功，failed/skipped 是日志注入异常，均不能单独替代业务结果。不可见时保留 unknown，不虚构工具或宣称注入成功。

有待确认结果的新增、更新、删除，不为获取 req/resp 再次提交；先按真实 ID 和可信归属查询对账。修复后重走获准的原页面动作，分别确认接口结果、日志记录与 UI。对用户继续使用本 Skill 的说明边界，不披露内部承载机制。

## HTTP 访问与实际执行

中心化函数仍可通过 HTTP 业务接口访问并执行，不必等正式发布。前端使用项目 `Network.request` 请求声明的业务路径和方法，例如 `GET /api/dy_card/data` 或实际注册的 `/api/functions/<name>`；中心化路由标记与平台预览代理将请求送到 Runtime，按 Manifest 执行函数，再通过 HTTP 返回结果。沙盒预览使用本轮 ready 快照，具体链路是“页面 HTTP 请求 → 平台预览入口 → Runtime 函数 → HTTP 响应”。

“中心化不监听独立 HTTP 端口”只说明函数不在普通 Node 服务进程中运行，不能据此说“预览环境不能执行服务端接口”。纯前端 dev 服务的端口不是 Runtime 入口，直接请求该端口得到 `Cannot GET` / 404 时，先核对请求是否经过项目网络层和平台代理、实际 path + method、中心化路由标记以及当前快照注册；单次 404 不证明函数不会运行。

Verify 跳过 HTTP 探测只表示没有验证本轮执行，不能据此把必要的可信服务端写入搬到前端，或认定新增接口只在发布后生效。前端直连数据库是否适用仍按服务端必要性与云数据库规则判断，不因探测跳过而否定已满足要求的直连方案。应从页面重走原 HTTP 请求，核实执行证据和真实业务结果。函数接受 HTTP 请求与函数内部不能任意调用外部 HTTP 是两个不同的约束。

以下编写与验收规则不代替该排障流程。

先实际读取 `INTEREST_CARD_DEPLOY_MODE`，再按 [服务端必要性](server-requirements.md#实现优先级) 判断。已确认需要云数据库时，优先前端 + 云数据库；平台允许 `centralized` / `hybrid` 不等于必须生成函数。仅在记录了前端方案的具体能力、权限或可信执行缺口，且确需服务端时进入本文实现流程。平台 `centralized` 允许实际 `none` 或中心化；`hybrid` 允许实际 `none` 或按路由组合；`none` 和 `vefaas` 不新增中心化函数。存量项目保留身份与数据，按当前平台模式验收；必要业务不满足准入时先迁移或明确降级，不能以存量或 Verify/Compress 成功作为模式豁免。

初始化脚本会读取 `INTEREST_CARD_DEPLOY_MODE`（或 `init.sh` / `install-opencard.sh` 的 `--deploy-mode`）：只有已确认需要中心化业务时，才生成 v2 `server.routes`、`managed-func/manifest.json` 与 `managed-func/functions/card-data.js` starter，并跳过向 `server/` / `closed-domain-server/` 注入业务模块；默认空值沿用旧工程 `vefaas` 行为。前端 + 云数据库已满足全项目需求时走前端初始化分支，不先生成函数再包一层数据库 CRUD。后续按实际业务替换 starter 的 `{__noServer:true}` 默认结果并扩展函数，starter 不代表业务完成。`hybrid` 项目只有确需中心化路由时才生成对应骨架，增加 VeFaaS 路由时再显式调整 `server_deploy_mode`、`server.artifacts` 与实际服务产物。

| 所选实际实现 | 抖音云资源核对 |
| --- | --- |
| none | ENV 与云数据库独立判断；不申请业务 ServiceID。 |
| centralized | 核对平台已初始化的 DEV/PROD EnvID；未就绪等待对应环境，禁止把 `server_empty` 或残留 ServiceID 当作中心化路由信息。 |
| vefaas / hybrid 含 VeFaaS | 只验证声明含业务的域是否有真实 ServiceID 和 EnvID；初始化中等待，失败按平台流程处理，不能修改 Empty 去绕过。中心化路由不使用该 ServiceID。 |

## 配置与产物

中心化代码使用 esbuild 合并并输出带缩进、换行的格式化代码，关闭 minify，不缩短变量名或压缩为空白极少的单行代码；模块合并遇到作用域命名冲突时仍可能做必要的重命名。去除所有注释（包括 license / legal 注释及构建工具生成的模块标记）；按语法树定位注释范围后移除，保留换行和 token 间隔，不删除字符串、模板或正则字面量中的相似内容。源码注释可以保留，交付的 `bundle.js` 和 ZIP 内同版 bundle 不携带注释。体积上限按最终格式化 bundle 的 UTF-8 实际字节计算。

保留 `config/card-routing.json` 的既有字段，用到中心化时升级到 v2。显式声明 `server.required` 和 `server.artifacts.openDomain / closedDomain / centralized` 四个 JSON 布尔值；`required` 等于三个业务标记的逻辑或。`server_deploy_mode` 由实际产物推导；两个旧 Empty 分别取反 `openDomain` / `closedDomain`，保留用于二期兼容。`centralized_vefaas` 只读兼容，新写统一 `hybrid`。

```json
{
  "version": 2,
  "server_deploy_mode": "hybrid",
  "cardData": {"path": "/api/dy_card/data", "serviceDomain": "open"},
  "serverArtifacts": {"serverFileEmpty": false, "closedDomainServerFileEmpty": true},
  "server": {
    "required": true,
    "artifacts": {"openDomain": true, "closedDomain": false, "centralized": true},
    "routes": [{
      "path": "/api/functions/greeting", "method": "post", "runtime": "centralized",
      "functionName": "greeting", "entry": "managed-func/functions/greeting.js", "isClosedDomain": false
    }, {
      "path": "/api/dy_card/data", "method": "get", "runtime": "vefaas"
    }, {
      "path": "/api/dy_card/data", "method": "post", "runtime": "vefaas"
    }]
  }
}
```

示例只说明中心化配置，不覆盖整个配置文件。`cardData.serviceDomain` 始终为 `open` 或 `closed`；没有数据接口时仍按前端能力和数据流保留服务域，使用空 `cardData.routes`，不能写 `none`。整个项目无服务端由 `server.required=false`、三个业务标记为 `false`、两组路由为空及 `server_deploy_mode=none` 表达；中心化项目即使两域 Empty 都为 `true` 也不是无服务端。普通路由 runtime=vefaas，数据接口域由 serviceDomain 派生，其他路由显式声明 isClosedDomain。path + 小写 method 唯一；同路径不同方法可以共存，同一方法不能在两个 Runtime 重复注册。

此例保留模板的普通开放域 `/api/dy_card/data`，同时声明 GET 和 POST，响应必须为 `{success:true,data:JSON.stringify(CardData)}`，CardData 遵循 card-data-model.md 的 contractVersion/views 契约。POST 问候仅用于独立冒烟，不能替代 CardData。模板已有其它普通路由时应继续保留并按实际方法声明。

纯中心化卡片把 `server_deploy_mode` 改为 `centralized`，两域业务标记改为 `false`、两域 Empty 为 `true`，把数据 GET 和 POST 路由都改为 `centralized` 并指向各自函数入口，复用同一取数逻辑。清理重复注册的普通数据路由。开放域无业务时 v2 不交付工程业务 ZIP，ChatServer 在 Compress 补固定的开放域发布骨架。业务域必须交付对应真实 ZIP、Dockerfile 和 run.sh；中心化必须交付同版 bundle.js、manifest.json、bundle.zip。所有中心化函数与静态依赖合并后的未压缩 bundle.js 最大 1MB（1,048,576 字节），等于上限允许，超出 1 字节也拒绝；按 UTF-8 实际字节计数，不按字符数、单个函数或 ZIP 压缩大小计算。

## 能力准入

**中心化代码不要使用环境变量，也读取不到环境变量。** 当前 Runtime 不是 Node 服务，不提供 `process` 或 `process.env`；Agent 沙盒、构建进程、`.env` / `.bashrc` 或 VeFaaS 服务中的变量不会因此成为函数可读配置。此限制覆盖函数、本地导入模块及全部静态依赖，包括 `process.env.KEY`、`process['env'][key]`、封装的环境读取 helper 和依赖顶层的环境判断。不得通过 `typeof process` 检测后返回空串、伪造 `process` / `ctx.env` 或打包时替换来掩盖能力缺口。AppID 使用 `ctx.AppId`；Runtime 不向函数暴露 AppSecret，禁止读取 `APP_ID_SECRET`、臆造 `ctx.AppSecret`，或从请求、源码常量补齐应用密钥。普通服务的环境变量示例不适用于中心化函数。

中心化暂不支持需要用户授权的 OpenAPI，按 [用户授权 OpenAPI](#用户授权-openapi) 在生成业务代码前检查；Bridge 有用户 token 参数不代表该能力已开放。

中心化仅适用于请求内可完整 await 的业务。使用纯 JavaScript 且全部静态打入 bundle 的依赖；核对依赖链与顶层代码。任意外部 HTTP/HTTPS（已支持的抖音 OpenAPI Bridge 除外）、定时调度、Redis、WebSocket/长连接、Node 内置模块、原生扩展、运行时动态加载、后台任务继续使用 veFaaS。静态图片或文件先上传 TOS，函数仅引用链接；不能运行时读写文件。模块顶层只留函数和小型只读常量，不保存请求、ctx 或用户状态。

## 函数、Manifest 与 Host API

入口为 `managed-func/functions/<文件名>.js`；文件名与导出方法名分开配置。Manifest 的 `functions` key 必须是入口默认导出的具名 JS 方法名，匹配 `^[a-zA-Z_$][a-zA-Z0-9_$]*$`；入口使用 `export default async function 方法名(input, ctx)`，不使用匿名默认导出。`server.routes[].functionName` 与 Manifest key、默认导出的方法名三者一致，`server.routes[].entry` 单独指定真实入口文件，文件名只包含字母、数字、`_`、`-`。先维护配置路由与真实模块，再生成 Manifest；Manifest 不写 entry、Path key 或缺省 method，也不按文件名推导 key。

```json
{"functions":{"greeting":{"http":{"path":"/api/functions/greeting","method":"post"},"is_closed_domain":false}}}
```

http.path 原样保留大小写和尾部斜杠，不写 Query 或通配符；method 只支持小写 get/post/put/patch/delete/head/options，不支持 any、all、* 或方法数组。多个方法必须逐条声明，运行时按 path + method 精确匹配。is_closed_domain 是显式布尔值，数据接口从 serviceDomain 派生，其他路由从 isClosedDomain 派生。无明确执行预算则省略 limits.timeoutMs；确有预算使用正整数且不超过宿主 5000ms。注册表固定为 `globalThis.__functions[path][method]`，不得覆盖宿主 __invoke。

```js
export default async function greeting(input, ctx) {
  const body = input.body ?? {}
  if (typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid body')
  return {
    Body: { message: '本次函数已执行', requestId: ctx.RequestID },
    Header: { 'Content-Type': 'application/json; charset=utf-8' },
  }
}
```

输入 JSON body 已解析；文本或表单可能是字符串。查询和 Header 分别使用 `input.Query`、`input.Header`，不合并输入来源。身份使用可信的 `ctx.AppId / OpenID / RequestID`；本人数据先校验 OpenID，再按真实 schema 的所有者字段过滤，不能信任请求自报身份。HTTP 上下文是 `ctx.Path / HttpMethod / ContentType`。

### Context 字段与输入边界

产物函数签名为 `async function handler(input, ctx)`。当前 Runtime 的公开字段如下，名称大小写必须一致：

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `ctx.AppId` | string | 应用 ID，不能写成 `ctx.AppID` |
| `ctx.OpenID` | string | 可信用户 OpenID，未提供时为空 |
| `ctx.DelegateToken` | string | 当前请求的委托令牌，未提供时为空；不得打印、返回前端或持久化 |
| `ctx.Path` | string | 本次业务请求路径 |
| `ctx.HttpMethod` | string | HTTP 请求方法，不能写成 `ctx.HTTPMethod` |
| `ctx.ContentType` | string | 请求体类型 |
| `ctx.RequestID` | string | 本次请求 LogID |
| `ctx.database` | function | 通过 `ctx.database()` 获取云数据库 Bridge |
| `ctx.openapi` | object | 通过 `ctx.openapi.callOpenAPI(params, options)` 调用 OpenAPI Bridge |

`ctx.database()` 支持 collection、查询、增删改、count、aggregate，以及 command/serverDate；具体调用、返回值和封闭域只读限制按 [云数据库](cloud-database.md) 实现。

`EnvID`、`IsClosedDomain`、`ContextTicket`、`PPEEnv`、`BundleID` 与集群配置不直接暴露在 `ctx` 中。Go Bridge 内部使用环境与票据信息，函数不得自行构造、从 input 补齐或向 Bridge 传递这些字段。Query、Header、Body 分别位于 `input.Query`、`input.Header`、`input.body`，不在 `ctx` 中；`console` 是全局对象，不是 `ctx.console`。

```js
export default async function handler(input, ctx) {
  console.log('request', ctx.RequestID, ctx.Path)
  return await ctx.database().collection('records').limit(10).get()
}
```

示例只展示调用形式。真实业务仍需按 schema、权限与用户归属添加查询条件；不要打印整个 `ctx` 或请求 Header，以免泄露委托令牌。

纯中心化 Feed 取数必须同时支持 GET 和 POST：页面网络兜底使用 GET，真机扫码预览宿主会发送 POST。两个方法都执行同一取数逻辑，不产生 mutation。`server.routes` 和 Manifest 必须各声明两条，服务域保持一致。以下为开放域示例；封闭域时将 `serviceDomain` 改为 `closed`，两条路由的 `isClosedDomain` 及两个函数的 `is_closed_domain` 都改为 `true`。

`server.routes`：

```json
[
  {"path":"/api/dy_card/data","method":"get","runtime":"centralized","functionName":"cardData","entry":"managed-func/functions/card-data.js","isClosedDomain":false},
  {"path":"/api/dy_card/data","method":"post","runtime":"centralized","functionName":"cardDataPost","entry":"managed-func/functions/card-data-post.js","isClosedDomain":false}
]
```

`managed-func/manifest.json`：

```json
{
  "functions": {
    "cardData": {"http":{"path":"/api/dy_card/data","method":"get"},"is_closed_domain":false},
    "cardDataPost": {"http":{"path":"/api/dy_card/data","method":"post"},"is_closed_domain":false}
  }
}
```

`cardData` / `cardDataPost` 是方法名，`card-data.js` / `card-data-post.js` 是入口文件名，两者通过 `server.routes` 显式关联。构建按真实 entry 导入默认导出，并检查方法名一致性。保留 `card-data.js` 的 `cardData` 取数实现，`card-data-post.js` 用具名默认导出的 `cardDataPost` 静态转交同一实现：

```js
import cardData from './card-data.js'

export default async function cardDataPost(input, ctx) {
  return cardData(input, ctx)
}
```

旧工程未声明 `server.routes[].functionName` 时，构建兼容原有“Manifest key 等于入口文件名去掉 `.js`”规则。新建或迁移到方法名配置时，必须同时更新 Manifest key、路由 `functionName` 与具名默认导出，保留真实 entry、HTTP 路径和方法；只修改 Manifest key 会校验失败。

新增 POST 后重新构建同版 bundle、Manifest 和配置；已有项目保留 GET。分别验收页面 GET 和真机扫码 POST，确认 HTTP 200、`success=true`、`data` 是符合 CardData 契约的 JSON 字符串。Verify 跳过 HTTP 探测不能替代这两项运行时验收。`card-data.js` 的响应层保持原 Feed 协议：

```js
export default async function cardData(input, ctx) {
  const data = { contractVersion: '1', displayMode: 'initial', views: { initial: { title: '兴趣卡示例' } } }
  return {
    Body: { success: true, data: JSON.stringify(data) },
    Header: { 'Content-Type': 'application/json; charset=utf-8' },
  }
}
```

静态标题只演示返回结构。业务使用真实视图数据与 `opencard/card-data/types.ts`；若发布端还用其他方法读取，按实际调用补齐 Manifest 声明。

数据库条件查询使用 `await ctx.database().collection(集合).where(条件).field(投影).limit(上限).get()`，结果读取 `result.list`；先核对真实 schema、字段、权限和业务上限。按 ID 定位时必须读取 [文档 ID 与归属查询](cloud-database.md#文档-id-与归属查询)，处理 ObjectId 与字符串主键差异，并在查询和写入中保留可信用户归属；不要直接用字符串 `_id` 的 `where` 查询 ObjectId，也不要把 `doc(id)` 当作完整授权校验。写入 `add({data})`、`update({data,merge:true,multi:false,upsert:false})`、`remove({multi:false})`，精确定位、白名单字段，时间用 db.serverDate()；封闭域禁止写入。写操作与 count 的返回字段、错误及回读规则必须按 [Bridge 返回值与写入确认](cloud-database.md#bridge-返回值与写入确认) 实现，不猜测新增主键。Query 构造返回新对象，重复 where 替换条件，aggregate 不继承 Query 条件。集合管理、SQL、事务不属于该 Bridge，初始化沿用云数据库工具。

OpenAPI 固定 `await ctx.openapi.callOpenAPI(params, options)`，只调用无需用户授权且平台已支持的接口。先核对指定 SDK 的目标方法、参数位置、编码、分页和后处理，再将网络调用替换为 Bridge。params 使用原始 path、GET/POST、domain、queryParams 和 body；业务 HTTP 路由与下游 OpenAPI 分开。返回 `{err_no,err_msg,data}`，不调用 response.json()。int64 ID 保留字符串。需要委托凭证时从公开字段 `ctx.DelegateToken` 读取，并显式传入 `options.delegateToken`；委托凭证不能替代用户 access token，不读取隐藏的环境或票据字段。

### 用户授权 OpenAPI

**中心化暂不支持调用需要用户授权的 OpenAPI。** 生成或迁移接口前读取原子能力的授权类型；标记“需要用户授权”、凭证类型为 `user_access_token` 或要求 `requiresUserAuth=true` 的接口均不进入中心化函数，包括 `getFriendList`（`GET /friend/list/`，scope 为 `friend.list`）。此限制同时适用于卡片和落地页的中心化路由；已有有效用户 token 或 Bridge 支持 `accessToken` 参数也不能作为放行条件。

不为这些接口生成中心化 OpenAPI 调用、OAuth code 换 token、token 刷新或应用密钥读取代码，也不生成无法完成下游功能的授权入口。不得把授权 ticket、登录 `cut.*` token 或 `ctx.DelegateToken` 当作用户 access token，不硬编码 AppSecret，不用成功空列表冒充功能完成。

该临时限制不改变原子能力在普通服务中的支持情况，也不影响平台已支持的免用户授权 OpenAPI 及封闭域委托凭证调用。平台允许 VeFaaS / Node 且该功能确有必要时，按原子详情及普通服务授权流程实现并声明实际路由；平台只允许中心化时，停止受限部分并继续独立功能，按 `server-requirements.md` 的既有口径向用户说明，不承诺开放时间。

**OpenAPI 域名、能力 key 与业务服务域必须分开**：

| 字段 | 含义与取值来源 |
| --- | --- |
| `params.domain` | 目标 OpenAPI 的原始主机名，按指定 SDK 方法的实际调用构造，例如 `open.douyin.com`；不带协议、路径或 Query |
| `capacity_key` | 原子能力说明中的能力标识，例如 `dy.open.aweme.dy.hot_list`，只用于平台 `custom_component` 的能力展示登记，不传给 `callOpenAPI` |
| `cardData.serviceDomain`、`server.routes[].isClosedDomain`、Manifest 的 `is_closed_domain` | 业务接口的开放域／封闭域声明，不能作为 OpenAPI 请求域名 |

首次构造 Bridge 参数时，逐项对照 SDK 的 `domain/path/method/queryParams/body`。禁止把能力 key、scope、`open`／`closed` 或业务接口路径填入 `params.domain`；封闭域 OpenAPI 也可能使用 `open.douyin.com`，不能按业务服务域猜域名。不要自行改成抖音云代理域名；环境映射由平台处理。SDK 方法或原始域名无法确认时，停止该调用并补齐证据，不以能力 key 兜底。

例如 `getHotList` 的 Bridge 参数如下；分页与榜单类型按实际业务补入 `body`，不能从页面 GET 请求推导下游方法：

```js
const result = await ctx.openapi.callOpenAPI({
  domain: 'open.douyin.com',
  path: '/dy_open_api/hot_list/',
  method: 'POST',
  body: { count: 10 },
})
```

封闭域 OpenAPI 先按实际路由的 Runtime 选择凭证链路：

| Runtime | 调用与凭证 |
| --- | --- |
| VeFaaS | 在 `closed-domain-server/` 从可信平台入口读取 `x-dy-delegatetoken`，通过 SDK `CallOptions.delegateToken` 传入。 |
| centralized | 从 `ctx.DelegateToken` 读取当前请求的可信令牌，通过 `ctx.openapi.callOpenAPI(params, {delegateToken})` 显式透传。 |

中心化函数不得从 `input.Header['x-dy-delegatetoken']`、body、Query 或 Authorization 读取或兜底委托令牌，也不要求网关补写业务请求头。`ctx.DelegateToken` 是公开凭证字段，但不会自动填入 OpenAPI options，业务必须显式传递。令牌为空时返回明确的业务失败并保留 RequestID 供排障，不自行生成、换取、缓存或刷新，也不要求用户登录绕过。令牌只在本次调用链传递，不记录、不返回前端、不持久化。

```js
// getUserInterest：业务为封闭域，OpenAPI 原始域名仍是 open.douyin.com。
if (!ctx.OpenID) throw new Error('缺少可信用户身份')
const params = {
  domain: 'open.douyin.com',
  path: '/dy_open_api/ai_platform/data/query_user_interest/',
  method: 'POST',
  body: { uid: ctx.OpenID },
}
const delegateToken = typeof ctx.DelegateToken === 'string' ? ctx.DelegateToken.trim() : ''
if (!delegateToken) throw new Error('当前请求缺少可信委托令牌')
const result = await ctx.openapi.callOpenAPI(params, { delegateToken })
```

此片段用于实际封闭域函数的 handler 内部，`params` 由目标 OpenAPI 的真实方法和入参构造。实际宿主未提供 `ctx.DelegateToken` 时保留接入阻塞，不将静态检查通过当作调用成功。云数据库使用 Bridge 内部环境与 ContextTicket，不能把数据库失败归因于委托令牌；按真实数据库响应独立排障。

每个 Host API 调用都 await；禁止返回后异步工作。记录 RequestID 和脱敏错误，不输出凭证或完整用户数据；不把失败变为成功空列表，写操作不默认重试。

## 自动构建、显式构建与双链路验收

前端统一使用模板 `Network.request`，传项目相对路径和实际方法。SDK 构建从 `config/card-routing.json` 的 v2 `server.routes` 注入中心化路由列表；命中 `runtime=centralized` 的 path + method 时自动合并 `x-tt-centralized: 1`，保留其他业务、渠道、身份和服务域请求头。Query 不影响匹配，同路径的 VeFaaS 方法和外部绝对地址不自动加该标记；不要按平台模式给所有请求加头。修改路由声明后重新启动前端构建 / dev，确保前端路由列表和中心化快照一致。

Verify 入口先读取可信平台环境（进程与 `.bashrc`），立即核对 `INTEREST_CARD_DEPLOY_MODE` 和实际 `server_deploy_mode`；项目 `.env.dev` 不得覆盖平台预期。不兼容时强拦截，先于缺失服务包、依赖等待、构建、端口及接口探测；所有 Verify 模式和两个前端目标使用相同入口。继续保留纯前端与平台 `hybrid` 的兼容规则；没有平台模式时沿用既有 `vefaas` 兼容行为。声明通过后仍检查真实源码、SQL、Manifest 与路由，不能只改声明绕过。

`pnpm dev` 首次构建中心化函数并保持 watcher，同时运行前端及实际需要的普通服务。watcher 使用 esbuild context/watch，监听函数、本地导入、Manifest、路由和依赖配置，排除 dist、锁文件及临时输出；首次构建失败也继续监听。本轮修改后仍执行 `pnpm build:managed-func` 做确定性验收，与 watcher 共用构建锁。也可用 `node managed-func/build.mjs --watch`。中心化不监听 HTTP 端口，不重启远端 Runtime。普通服务有改动时分别验证两类接口，前端调用原业务 path + method。

构建将 manifest.json、bundle.js、metadata.json 写入不可变 `dist/builds/<build_id>/`，成功后原子切换 current.json。`dist/build-state.json` 明确 pending/building/failed/ready；只有 ready 的 BuildID、源码摘要与 current 一致才允许预览。失败保留旧文件用于恢复，但不能把旧响应当成本轮验收。构建期间再次修改会追加构建，过期结果不标记 ready。全部移除中心化路由也生成 `functions={}` 空快照，生产按 centralized=false 不输出中心化产物。

发布前运行根工程完整 `pnpm verify`，检查预期/实际模式、声明、业务域路由、依赖和构建。中心化 GET Feed 不依赖额外的预览地址环境变量；Verify 跳过其 HTTP 探测并提示执行结果尚未验证，不探测普通端口，也不因此阻断 Verify。实际执行和本轮 BuildID 通过页面的 FaaS 沙盒预览单独验收，Verify 通过不代表中心化业务执行已通过。混合项目同时验证普通路由和域限制；hybrid 仅显式 VeFaaS 路由可走普通代理，中心化失败不回退。同路由不同方法、路由移除、错误与数据隔离均需验收。审核、云端 DEV、线上不能读取沙盒可变快照。

构建、Verify、Pack 与沙盒预览均强制检查 bundle.js 的 1MB 上限。完整 Verify 在重建后校验当前快照；`--ports-only` 等部分校验也必须检查已有快照，不能绕过大小限制。超限构建失败并保留上一成功快照；本轮不得交付或将旧响应当作成功。预览对超限下载或缓存返回 413，不回退 VeFaaS。缩减实际静态依赖或改用平台允许的承载方式，不能改 Empty、Manifest 或大小声明来放行。

Verify 对禁止的实际业务强拦截：`none` 下任意 O/C/F 非空组合（7 种）、`centralized` 下 O+F/C+F/O+C+F（3 种）、`vefaas` 下 O+F/C+F/O+C+F（3 种）均返回非零；O/C/F 分别表示开放域 VeFaaS、封闭域 VeFaaS、中心化函数。模式声明与真实服务源码、初始化 SQL、函数源码/Manifest 和路由共同核对；只改 Empty、删除 Manifest 或使用 `--ports-only` 等部分校验不能放行。前端、卡面和 Feed 仍请求无可交付服务的接口时同样阻断；动态 URL/方法须能证明匹配保留路由。默认空 CardData 与健康检查骨架可以保留；未识别的服务端实现不能直接判空。必要业务无法迁移时保留现场并报告阻塞，不把被 Compress 忽略解释为功能已完成。

Pack/Compress 按平台模式过滤：none 跳过全部服务端；centralized 忽略 VeFaaS；vefaas 忽略中心化；hybrid 保留三类。禁用包不构建、不读取、不上传，保留包缺失仍报错；交付 Feed 路由不能指向被忽略产物。过滤不删除源码，也不能代替 Verify 的准入和功能完整性检查。
