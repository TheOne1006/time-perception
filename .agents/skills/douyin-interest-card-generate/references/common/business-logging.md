# 业务日志（OpenCard / Taro）

关键业务异常与核心终点通过**官方基础库 `getBusinessLogManager()`** 直接走官方日志上报通道进入平台日志服务。接入前按下方四个模块顺序决策：**先判能不能接 → 再判报什么与预算上限 → 对照正反例写码 → 查 API 契约**。

## 1. 适用边界（先做二元判断）

- **能接**：开放域前端代码——普通小程序 / 兴趣卡落地页前端（`src/`）、兴趣卡与个人页作品（`cardType=post`）前端（`opencard/src/`）。
- **禁接**：
  - **服务端代码**：仅适用于前端代码，不适用于 `server/` / `closed-domain-server/`（服务端走容器日志），且**禁止在业务服务端为前端日志新增写接口**；
  - **封闭域项目**：封闭域项目（`serviceDomain=closed` / `IS_CARD_CLOSED_DOMAIN`）当前**禁止**接入或调用 `getBusinessLogManager` 上报业务日志（防高敏数据误序列化外泄，且查询侧不支持封闭域日志；封闭域排障走既有服务端容器日志与平台指标）；
  - **无业务动作的场景**：静态展示页、纯样式/文案修改、无副作用的本地 UI 交互。
- **直接调用基础库 API**：不引入额外日志依赖，不自行封装 `init`/`send`/队列/`dispose`，也不自建业务后端日志接口；队列、组批、重试、熔断和生命周期全部由基础库负责。

## 2. 上报决策矩阵与量化预算

核心原则：**异常优先、成功从简、单条自包含、严格控量**。

| 分类 | 决策 | 适用场景 | 等级与事件命名约定 |
| --- | --- | --- | --- |
| 首屏与数据异常 | **必报** | 首屏核心数据拉取失败（如 `/api/dy_card/data`）、HTTP 200 但业务字段为空或格式异常降级 | `error` / `warn`，独立事件如 `card.data.load_failed`、`card.data.degraded` |
| 核心操作失败与跨端失败 | **必报** | 提交、支付、AI 生成、核心写入抛异常或返回非 0 业务码；卡片跳转落地页（`navigateToMiniProgram`）失败；降级进入与恢复 | `error` / `warn`，**成功与失败/异常/降级必须拆分独立 `event` 名**（如 `submit.failed`、`card.navigate.failed`、`fallback.enter` / `fallback.recovered`） |
| 核心业务终点 | **克制报** | 真正改变业务状态或完成核心转化的终点操作（核心写入/转化终点，如提交、支付、核销、生成） | `info`，仅记 1 条结果事件（如 `submit.succeeded`、`card.submit.succeeded`）；**默认不双打 `*.begin`**，`*.begin` 仅用于长耗时、跨端或存在卡死/无返回风险的核心异步链路；高流量路径优先只记异常/降级 |
| 只读查询与同类异常 | **节制报** | 纯只读拉取/拉题/查询接口的正常成功态默认**不打 `info`**（仅核心写入/转化终点记 1 条），只记失败与降级；多页工程中同类异常**优先复用同一 `event` 名**，在 `message` 用 `stage`/`page` 区分，不堆砌大量独立事件名 | 成功态 0 条；异常/降级按需 `warn`/`error`，`message` 携带 `stage`/`page` 短字段 |
| 曝光与生命周期 | **严禁报** | 页面/卡片曝光、`onLoad`/`onShow`/`useLoad`/`useDidShow`/`useEffect(..., [])` 挂载正常态、`render`，**以及这些生命周期 hook 间接调用的刷新/初始化函数**（如 `useDidShow(() => refreshData())` 中的 `refreshData`）的正常成功态 | 0 条（PV 由平台指标统计，勿重复上报冲刷首屏窗口）；生命周期 hook 及其间接调用的刷新/初始化函数**仅允许在失败或空态降级分支打 `warn`/`error`**，正常成功态一律不打 `info` |
| 高频与无副作用 UI | **严禁报** | 普通 UI 点击（Tab 切换/筛选/展开收起/动画）、逐题/逐项中间态、`onInput`/`onChange`/`onScroll`/拖拽、`onTimeUpdate`、游戏连点/帧循环（`requestAnimationFrame`）、定时器轮询（`setInterval`） | 0 条 |
| 循环与重复刷屏 | **严禁报** | `for`/`while`/`.map`/`.forEach`/批量任务/重试循环内每次迭代逐条打点，以及同一失败态反复刷屏 | 批量/重试仅在循环结束后汇总 1 条（如 `{ total, failedCount }`） |
| 敏感数据与调试噪音 | **严禁报** | 线上调用 `debug`（基础库线上默认全量上报，不会按等级丢弃 `debug`）；`message` 传入凭据、`token`、`cookie`、`authorization`、`password`、手机号、邮箱、用户完整原文、原始请求体或长堆栈（`error.stack`） | **线上默认不要打 `debug`**，正常路径克制使用 `info`，重点记 `warn`/`error` 与精简脱敏短 JSON |

**量化预算上限**（硬锚点，宁缺毋滥）：

| 维度 | 上限 | 说明 |
| --- | --- | --- |
| 单张兴趣卡（`opencard/`） | 独立 `event` **≤ 3～5 个**，单次正常交互闭环 **≤ 1～2 条 `info`** | 非表单卡正常首屏加载应为 **0 条**日志，仅异常/降级/跳转失败上报 |
| 单个落地页 / 小程序页（`src/`） | 独立 `event` **≤ 5 个**，单次正常交互闭环 **≤ 2 条 `info`** | 优先把预算留给失败、降级与核心转化终点 |
| 单条 `message` 字节预算 | 精简短 JSON **≤ 500 B** | 单条日志总预算 **1024 B**（含上下文字段与预留，留给 `message` 约 500～700 B，超长截断可能破坏 JSON 结构）；记录错误 `reason` **禁止直接 `String(error)`**（小程序/Card 回调常抛 `{ errMsg, errNo }` 普通对象，会打出 `[object Object]`），也**严禁对未知 `error` 整包 `JSON.stringify(error)`**（防泄露原始响应/请求头/凭据）；应按白名单字段提取 `errMsg` / `message` 与错误码（`errNo` / `errCode` / `errorCode` / `code`）后在 `JSON.stringify` 之前对单个字段值做 `.slice(0, 160)`～`.slice(0, 200)` 截断，**严禁对 `JSON.stringify(...)` 后的整串做 `.slice(...)` 再拼接 `...`**（会破坏合法 JSON 结构） |

## 3. 正面例子 vs 反面例子

> 普通小程序页面（`src/pages/**/*.tsx`）禁止直接 `import { Button } from '@tarojs/components'`，按钮请使用 `@open-dy/vibecoding-sdk-taro/ui/button`。
> 普通小程序通过 `DouyinMiniProgramRuntime` 声明 `ttRuntime` 直接调用 `ttRuntime?.getBusinessLogManager?.()`；OpenCard 侧必须通过 `useCardTaro` 注入的 `taro`（或 `taroRef.current`）调用 `taro.getBusinessLogManager?.()`，严禁全局 `tt` 或 root `Taro.getBusinessLogManager()`。

### 对照 1：核心异步提交（普通小程序 + OpenCard）

**正例 A（普通小程序 / 落地页：独立 helper + 按业务码判失败 + 独立事件名 + 异常不吞 + 不默认双打 `begin`）**

```ts
// ✅ 正例：src/lib/business-log.ts
const ttRuntime: DouyinMiniProgramRuntime | undefined =
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore
  typeof tt !== 'undefined' ? tt : undefined

export function formatLogError(error: unknown, maxLen = 160): string {
  if (typeof error === 'string') return error.trim().slice(0, maxLen) || 'unknown_error'
  if (typeof error === 'object' && error !== null) {
    const record = error as Record<string, unknown>
    const msg = ['errMsg', 'message', 'msg', 'errorMsg', 'errorMessage']
      .map((key) => record[key])
      .find((value): value is string => typeof value === 'string' && value.trim().length > 0)
      ?.trim() ?? ''
    const rawCode = ['errNo', 'errCode', 'errorCode', 'code']
      .map((key) => record[key])
      .find((value): value is string | number => (typeof value === 'number' && Number.isFinite(value)) || (typeof value === 'string' && value.trim().length > 0))
    const code = rawCode === undefined ? '' : String(rawCode).trim()
    const fallback = error instanceof Error ? (error.name || 'Error') : 'unknown_object_error'
    const combined = code && msg ? `[${code}] ${msg}` : msg || (code ? `code:${code}` : fallback)
    return combined.slice(0, maxLen)
  }
  if ((typeof error === 'number' && Number.isFinite(error)) || typeof error === 'boolean') return String(error).slice(0, maxLen)
  return 'unknown_error'
}

export function reportBusinessLog(
  level: 'info' | 'warn' | 'error',
  event: string,
  message?: unknown,
) {
  try {
    const manager = ttRuntime?.getBusinessLogManager?.()
    if (!manager) return
    manager[level]({
      event,
      ...(message === undefined
        ? {}
        : { message: typeof message === 'string' ? message : JSON.stringify(message) }),
    })
  } catch {
    // 日志失败静默跳过，不做业务提示，也不打断业务或自我上报
  }
}
```

```tsx
// ✅ 正例：src/pages/submit/index.tsx（核心提交按业务码区分成功/失败事件，不吞异常）
import { Button } from '@open-dy/vibecoding-sdk-taro/ui/button'
import { formatLogError, reportBusinessLog } from '@/lib/business-log'

export async function submitOrder(
  skuId: string,
  doSubmit: () => Promise<{ code: number }>,
) {
  const startedAt = Date.now()
  try {
    const result = await doSubmit()
    const durationMs = Date.now() - startedAt
    if (result.code !== 0) {
      reportBusinessLog('warn', 'submit.failed', { skuId, code: result.code, durationMs })
      return result
    }
    reportBusinessLog('info', 'submit.succeeded', { skuId, code: result.code, durationMs })
    return result
  } catch (error) {
    reportBusinessLog('error', 'submit.failed', {
      skuId,
      reason: formatLogError(error, 160),
      durationMs: Date.now() - startedAt,
    })
    throw error // 日志记录后继续抛出，绝不吞掉真实业务异常
  }
}

export function SubmitButton({
  skuId,
  doSubmit,
  onSubmitError,
}: {
  skuId: string
  doSubmit: () => Promise<{ code: number }>
  onSubmitError: (error: unknown) => void
}) {
  return (
    <Button
      onClick={async () => {
        try {
          await submitOrder(skuId, doSubmit)
        } catch (error) {
          onSubmitError(error)
        }
      }}
    >
      提交
    </Button>
  )
}
```

**正例 B（OpenCard / 兴趣卡与 `cardType=post`：经 `useCardTaro` 实例调用 + 业务码校验 + 独立事件名 + 异常不吞）**

```tsx
// ✅ 正例：opencard/src/pages/index/action.tsx
import { useRef } from 'react'
import { Button } from '@tarojs/components'
import { useCardTaro } from '@tarojs/taro'

function formatLogError(error: unknown, maxLen = 160): string {
  if (typeof error === 'string') return error.trim().slice(0, maxLen) || 'unknown_error'
  if (typeof error === 'object' && error !== null) {
    const record = error as Record<string, unknown>
    const msg = ['errMsg', 'message', 'msg', 'errorMsg', 'errorMessage']
      .map((key) => record[key])
      .find((value): value is string => typeof value === 'string' && value.trim().length > 0)
      ?.trim() ?? ''
    const rawCode = ['errNo', 'errCode', 'errorCode', 'code']
      .map((key) => record[key])
      .find((value): value is string | number => (typeof value === 'number' && Number.isFinite(value)) || (typeof value === 'string' && value.trim().length > 0))
    const code = rawCode === undefined ? '' : String(rawCode).trim()
    const fallback = error instanceof Error ? (error.name || 'Error') : 'unknown_object_error'
    const combined = code && msg ? `[${code}] ${msg}` : msg || (code ? `code:${code}` : fallback)
    return combined.slice(0, maxLen)
  }
  if ((typeof error === 'number' && Number.isFinite(error)) || typeof error === 'boolean') return String(error).slice(0, maxLen)
  return 'unknown_error'
}

function reportCardLog(
  taro: openCardTaro | undefined,
  level: 'info' | 'warn' | 'error',
  event: string,
  message?: unknown,
) {
  try {
    const manager = taro?.getBusinessLogManager?.()
    if (!manager) return
    manager[level]({
      event,
      ...(message === undefined
        ? {}
        : { message: typeof message === 'string' ? message : JSON.stringify(message) }),
    })
  } catch {
    // 低于 1.22.0.1 或 H5 预览抛 nonsupport 时静默跳过
  }
}

export async function submitCardAction(
  taro: openCardTaro | undefined,
  actionId: string,
  doCardSubmit: (taro: openCardTaro | undefined) => Promise<{ code: number }>,
) {
  const startedAt = Date.now()
  try {
    const result = await doCardSubmit(taro)
    const durationMs = Date.now() - startedAt
    if (result.code !== 0) {
      reportCardLog(taro, 'warn', 'card.submit.failed', { actionId, code: result.code, durationMs })
      return result
    }
    reportCardLog(taro, 'info', 'card.submit.succeeded', { actionId, code: result.code, durationMs })
    return result
  } catch (error) {
    reportCardLog(taro, 'error', 'card.submit.failed', {
      actionId,
      reason: formatLogError(error, 160),
      durationMs: Date.now() - startedAt,
    })
    throw error // 日志记录后继续抛出，绝不吞掉真实业务异常
  }
}

export function CardAction({
  actionId,
  doCardSubmit,
  onSubmitError,
}: {
  actionId: string
  doCardSubmit: (taro: openCardTaro | undefined) => Promise<{ code: number }>
  onSubmitError: (error: unknown) => void
}) {
  const taroRef = useRef<openCardTaro>()

  useCardTaro((taro) => {
    taroRef.current = taro
  })

  return (
    <Button
      onClick={async () => {
        try {
          await submitCardAction(taroRef.current, actionId, doCardSubmit)
        } catch (error) {
          onSubmitError(error)
        }
      }}
    >
      提交
    </Button>
  )
}
```

> 仅在支付、AI 生成等长耗时且有卡死/无返回风险的核心异步链路中，才按需在 `await` 前额外记录 1 条 `*.begin`；常规提交只记结果即可。

**反例（请勿复制：无脑双打 + 成功失败共用 `event` + 无视业务码 + 吞异常 + 直接 `String(error)` + Card 侧调全局 `tt`/root `Taro`）**

```ts
// ❌ 反例：禁止照抄以下任意写法
async function badSubmit(doSubmit: () => Promise<{ code: number }>) {
  // ❌ 常规动作双打 begin 放大 2 倍流量，且 Card 侧严禁访问全局 tt 或 root Taro
  tt.getBusinessLogManager().info({ event: 'submit.begin' })
  Taro.getBusinessLogManager().debug({ event: 'submit.debug' }) // ❌ 线上禁打 debug
  try {
    const res = await doSubmit()
    // ❌ 未判断 res.code !== 0 直接记 success: true，且与失败共用 submit.result
    reportBusinessLog('info', 'submit.result', { success: true, code: res.code })
    return res
  } catch (error) {
    // ❌ 与成功共用同一 event 名、只打日志不 throw 吞掉真实异常，且直接 String(error) 会把 { errMsg, errNo } 对象的 reason 打成 "[object Object]"
    reportBusinessLog('error', 'submit.result', { success: false, reason: String(error) })
  }
}
```

### 对照 2：首屏拉取与空态降级（非表单兴趣卡）

**正例（正常首屏 0 日志，仅拉取失败、字段为空/格式异常降级、跳落地页失败时打点）**

```ts
// ✅ 正例：opencard/src/services/card-data-log.ts
function formatLogError(error: unknown, maxLen = 160): string {
  if (typeof error === 'string') return error.trim().slice(0, maxLen) || 'unknown_error'
  if (typeof error === 'object' && error !== null) {
    const record = error as Record<string, unknown>
    const msg = ['errMsg', 'message', 'msg', 'errorMsg', 'errorMessage']
      .map((key) => record[key])
      .find((value): value is string => typeof value === 'string' && value.trim().length > 0)
      ?.trim() ?? ''
    const rawCode = ['errNo', 'errCode', 'errorCode', 'code']
      .map((key) => record[key])
      .find((value): value is string | number => (typeof value === 'number' && Number.isFinite(value)) || (typeof value === 'string' && value.trim().length > 0))
    const code = rawCode === undefined ? '' : String(rawCode).trim()
    const fallback = error instanceof Error ? (error.name || 'Error') : 'unknown_object_error'
    const combined = code && msg ? `[${code}] ${msg}` : msg || (code ? `code:${code}` : fallback)
    return combined.slice(0, maxLen)
  }
  if ((typeof error === 'number' && Number.isFinite(error)) || typeof error === 'boolean') return String(error).slice(0, maxLen)
  return 'unknown_error'
}

function reportCardIssue(
  taro: openCardTaro | undefined,
  level: 'warn' | 'error',
  event: string,
  payload: Record<string, unknown>,
) {
  try {
    taro?.getBusinessLogManager?.()?.[level]({
      event,
      message: JSON.stringify(payload),
    })
  } catch {
    // 静默跳过
  }
}

export async function loadCardDataWithGuard(
  taro: openCardTaro | undefined,
  fetchCardData: () => Promise<{ items?: unknown[] } | null>,
) {
  try {
    const data = await fetchCardData()
    if (!data || !Array.isArray(data.items) || data.items.length === 0) {
      reportCardIssue(taro, 'warn', 'card.data.degraded', { stage: 'dy_card_data', field: 'items', fallback: 'empty' })
      return { items: [] }
    }
    return data // 正常首屏 0 条业务日志
  } catch (error) {
    reportCardIssue(taro, 'error', 'card.data.load_failed', {
      stage: 'dy_card_data',
      reason: formatLogError(error, 160),
    })
    throw error
  }
}

export function reportCardNavigateFailure(
  taro: openCardTaro | undefined,
  targetRoute: string,
  error: unknown,
) {
  reportCardIssue(taro, 'error', 'card.navigate.failed', {
    route: targetRoute,
    reason: formatLogError(error, 160),
  })
}
```

**反例（请勿复制：挂载/曝光按信息流 PV 刷屏）**

```ts
// ❌ 反例：禁止在挂载或曝光时机打业务日志（信息流 PV 会瞬间冲垮首屏窗口）
function badCardMount(taro: openCardTaro | undefined) {
  useEffect(() => {
    taro?.getBusinessLogManager?.()?.info({ event: 'card.mounted', message: JSON.stringify({ ready: true }) })
  }, [])
}
```

### 对照 3：多步交互与批量循环

**正例（循环内 0 日志，批量结束汇总 1 条；Tab/筛选/输入/动画不打点）**

```ts
// ✅ 正例：src/services/batch-upload.ts（批量任务结束后汇总 1 条）
import { reportBusinessLog } from '@/lib/business-log'

export async function uploadImagesBatch(
  files: string[],
  uploadOne: (file: string) => Promise<boolean>,
) {
  let failedCount = 0
  for (const file of files) {
    const ok = await uploadOne(file)
    if (!ok) failedCount += 1
  }
  if (failedCount > 0) {
    reportBusinessLog('warn', 'upload.batch.failed', { total: files.length, failedCount })
  } else {
    reportBusinessLog('info', 'upload.batch.succeeded', { total: files.length })
  }
  return { total: files.length, failedCount }
}
```

**反例（请勿复制：循环内逐条打点、高频 UI / 帧循环 / 定时器打点）**

```ts
// ❌ 反例：禁止在循环、输入、滚动、帧循环、定时器内打点
function badBurstLogging(items: string[]) {
  for (const item of items) {
    reportBusinessLog('info', 'item.process', { item }) // ❌ 循环内逐条刷屏
  }
  const onInput = (value: string) => reportBusinessLog('info', 'search.input', { value }) // ❌ 高频输入
  requestAnimationFrame(() => reportBusinessLog('info', 'game.frame', { tick: 1 })) // ❌ 帧循环
  setInterval(() => reportBusinessLog('info', 'poll.tick'), 1000) // ❌ 定时器轮询
  return onInput
}
```

### 对照 4：敏感信息与失败隔离

**正例（精简脱敏短 JSON ≤ 500 B + 白名单提取错误字段 + 同步调用 + `try/catch` 判空静默跳过）**

```ts
// ✅ 正例：src/lib/safe-order-log.ts（只放少量脱敏短字段，按白名单提取错误原因，同步入队不 await，外层 try/catch 隔离）
import { formatLogError } from '@/lib/business-log'

const ttRuntime: DouyinMiniProgramRuntime | undefined =
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore
  typeof tt !== 'undefined' ? tt : undefined

export function logSafeOrderFailure(orderId: string, status: number, reason: unknown) {
  try {
    const manager = ttRuntime?.getBusinessLogManager?.()
    if (!manager) return
    manager.error({
      event: 'order.pay.failed',
      message: JSON.stringify({
        orderId,
        status,
        reason: formatLogError(reason, 120),
      }),
    })
  } catch {
    // 静默跳过
  }
}
```

**反例（请勿复制：泄露敏感字段、塞大对象/长堆栈、裸调不隔离、`await` 同步方法、直接 `String(error)` 或截断整串 JSON）**

```ts
// ❌ 反例：严禁传 token/phone/原始响应/error.stack，严禁裸调/await/直接 String(error)
async function badPayloadAndIsolation(taro: openCardTaro | undefined, token: string, phone: string, error: unknown) {
  // ❌ 既裸调无 try/catch，又 await 同步入队方法，且 message 含敏感凭据与长堆栈
  await ttRuntime?.getBusinessLogManager?.()?.error({
    event: 'order.pay.failed',
    message: JSON.stringify({ token, phone, stack: (error as Error).stack }),
  })
  // ❌ 既禁止直接 String(error)（普通对象 { errMsg, errNo } 会输出 "[object Object]"），也严禁对 JSON.stringify 后的整串做 .slice(...) 再拼接 ...（破坏合法 JSON）；应先按白名单提取字段并在序列化前截断单个字段值
  ttRuntime?.getBusinessLogManager?.()?.error({
    event: 'order.pay.failed',
    message: JSON.stringify({ orderId: 'o_1', reason: String(error) }).slice(0, 200) + '...',
  })
  // ❌ 旧版 OpenCard SDK 严禁用 (taro as any) / 局部交集类型强转冒充兼容：运行期白名单裁剪后恒为 undefined
  const legacyTaro = taro as any
  legacyTaro?.getBusinessLogManager?.()?.warn({ event: 'card.order.failed', message: '{}' })
}
```

## 4. API 契约、基础库门槛与职责边界

### 基础库门槛与存量工程续改（按需兼容）

- **能力门槛**：**普通小程序 `4.40.0+` 可用（`route_id` 与 `event` 本地校验修复自 `4.41.0.2+`），Card `1.22.0.1+`**（普通兴趣卡与个人页作品 `cardType=post` 均已加入白名单 `CARD_INSTANCE_TARO_KEYS` 与 `POST_CARD_INSTANCE_TARO_KEYS`，同步绑定不走 Promise 包装）。
- **低于门槛或 H5 预览**：必须判空并包在 `try/catch` 中静默跳过（H5 预览可能抛 `nonsupport`），不能做业务提示或打断主流程。

**存量工程续改（保持兼容、不破坏老工程）**：目标目录已存在 `package.json`、源码或配置时，按 `${SKILL_DIR}/references/common/legacy-project-compatibility.md` 作为已有工程续改处理，**严禁重跑 `init.sh` 覆盖工程**，且**仅对本轮新增/改动的核心业务功能按需接入日志，不顺手大面积改造未触碰的历史旧页面**。先完成只读判定，再按两端实际能力执行：

1. **只读判定现有能力**（不读锁文件，也不凭目录/旧对话推断）：
   - 先核对服务域（存在 `config/card-routing.json` 时检查 `cardData.serviceDomain`，缺失按 `legacy-unknown` 结合真实接口确认）；若确认为封闭域或服务域无法确认，跳过业务日志接入。
   - 检查根工程 `package.json` 与已安装的 `@open-dy/vibecoding-sdk-taro` 类型（`DouyinMiniProgramRuntime` 是否已声明 `getBusinessLogManager`）。
   - 若存在 `opencard/`，检查 `opencard/package.json` 与已安装的 `@open-dy/vibecoding-sdk-opencard` / `@open-dy/opencard-taro`（`CARD_INSTANCE_TARO_KEYS`、`POST_CARD_INSTANCE_TARO_KEYS` 及 `openCardTaro` 类型是否已包含 `getBusinessLogManager`）。
2. **根工程（`src/`，落地页 / 普通小程序）**：
   - 运行时直接调用宿主基础库 `tt.getBusinessLogManager()`，不依赖新版 `@open-dy/vibecoding-sdk-taro` 运行时代码。
   - 若老版 `@open-dy/vibecoding-sdk-taro` 尚未在 `DouyinMiniProgramRuntime` 声明 `getBusinessLogManager`（触发 `TS2339`），**无需强行升级整个工程依赖**；可在独立 helper `src/lib/business-log.ts` 内用局部交集类型兼容（仅做类型兜底，运行时仍走双重可选链判空 + `try/catch`），或在已授权升级工具链时按模板局部升级 `@open-dy/vibecoding-sdk-taro`：
     ```ts
     type LegacyBusinessLogManager = {
       info: (options: { event: string; message?: string }) => unknown
       warn: (options: { event: string; message?: string }) => unknown
       error: (options: { event: string; message?: string }) => unknown
     }
     const ttRuntime: (DouyinMiniProgramRuntime & { getBusinessLogManager?: () => LegacyBusinessLogManager }) | undefined =
       // eslint-disable-next-line @typescript-eslint/ban-ts-comment
       // @ts-ignore
       typeof tt !== 'undefined' ? tt : undefined
     ```
3. **兴趣卡子工程（`opencard/`）**：
   - 旧版 `@open-dy/vibecoding-sdk-opencard` / `@open-dy/opencard-taro` 的 `useCardTaro` 运行时、ESLint 与 TS 类型均未开放 `getBusinessLogManager`。
   - **严禁用局部类型断言 / `as` 强转冒充兼容**：老版 OpenCard SDK 运行时会按旧白名单裁剪 `taro` 实例，**严禁写 `(taro as any).getBusinessLogManager?.()` 或局部交集类型强转去调用**——这虽能绕过 `tsc` 与旧版 ESLint，但真机运行期 `taro.getBusinessLogManager` 恒为 `undefined`，卡片日志会全部静默丢失；落地页旧版 `@open-dy/vibecoding-sdk-taro` 的局部交集类型兼容只适用于根工程运行时直调基础库的场景，不能套用到 Card 侧。
   - **当前工程已支持**（白名单与类型均已含 `getBusinessLogManager`）：直接按本规范给本轮新增/改动的核心功能经 `taro?.getBusinessLogManager?.()` 接入日志，不顺手改造未触碰的历史旧代码。
   - **当前工程未支持，且本轮仅是一般业务迭代**（未明确要求升级 OpenCard SDK 或补齐 Card 日志）：**保持兼容、不强行升级旧工程依赖**——根工程落地页侧照常安全接入，Card 侧跳过业务日志，并在交付说明中如实提示「当前工程 OpenCard SDK 版本尚未包含业务日志白名单，本次未强行升级依赖」；**严禁为绕过限制改回全局 `tt`、`ttRuntime`、`Taro.getCurrentInstance().tt` 或 root `Taro.getBusinessLogManager()`**。
   - **当前工程未支持，且本轮明确要求在存量卡片接入业务日志或允许升级工具链**：按 `${SKILL_DIR}/references/common/legacy-project-compatibility.md` 先清点后改动，从当前交付 Skill 模板局部合并 `@open-dy/vibecoding-sdk-opencard`（含配套 `@open-dy/opencard-taro`）与必要配置，同步清理废弃归档、`file:` 补丁与 `pnpm.overrides` 等残留；依赖安装完成并按规范重启开发服务（容器托管场景通过开发服务接口重启，不裸跑 `pnpm dev` 或单独执行 `opencard` 的 `pnpm run dev:tt`）后，再接入 Card 侧日志并执行全量校验。

### 入参与约束

```ts
interface BusinessLogOptions {
  event: string    // 必填，非空白，最长 128 个 UTF-16 code unit
  message?: string // 可选，序列化后的精简短 JSON 字符串（建议 ≤ 500 B）
}
```

| 约束 | 说明 |
| --- | --- |
| `event` 命名 | 必须匹配 `^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$`，非法名称同步抛 `INVALID_PARAM`（`4.41.0.2+` / `1.22.0.1+` 本地校验完整生效）；保持稳定，不拼用户数据或动态 ID；**成功与失败/异常/降级必须拆分独立 `event` 名** |
| 等级策略 | `debug`/`info`/`warn`/`error` 对应 1/2/3/4；**基础库线上默认全量上报（不会按等级丢弃 `debug`）**，因此**线上默认不要打 `debug`**，正常路径克制使用 `info`，重点记录核心结果与 `warn`/`error` |
| `message` 与字节预算 | 只能是字符串；对象必须先 `JSON.stringify` 立即快照；单条总预算 **1024 B**（留给 `message` 约 500～700 B，超长截断可能破坏 JSON），**`message` 建议控制在 500 B 内**，不放函数、`undefined`、`bigint`、循环引用、敏感字段或长堆栈；记录错误 `reason` **禁止直接 `String(error)`**（小程序/Card 失败回调常抛 `{ errMsg, errNo }` 普通对象，会变成 `[object Object]`），也**严禁对未知 `error` 整包 `JSON.stringify(error)`**（防泄露原始响应/请求头/凭据），必须按白名单字段提取 `errMsg` / `message` 与错误码（`errNo` / `errCode` / `errorCode` / `code`）后在 `JSON.stringify` 前对单个字段值截断（如 `.slice(0, 160)`～`.slice(0, 200)`），严禁对序列化后的整串 `.slice(...)` 拼接 `...` |
| 单条自包含 | **最佳实践：每条事件尽量自包含定位所需的关键业务上下文**（短动作标识、业务码、降级原因、耗时），首屏检索单条即可看懂；需要回溯同次访问链路时，再在查询侧结合 `route_id` 串联自身业务事件 |
| 不传字段 | 不传 `level`、`logId`、`route_id`、`timestamp`、身份或地址；基础库在入队时补齐 |
| 返回值与截断 | 同步返回 `{ truncated: boolean, warningMsg?: string }`（超长截断仍算入队成功）；**只表示本地入队**，不是送达或入库回执，不要 `await` |

### 失败语义与异常隔离

基础库同步抛标准 `APIError`（`errorCode` / `errorType` / `errMsg`）：

| 分类 | 触发场景 | 业务处理 |
| --- | --- | --- |
| `INVALID_PARAM` | `event` 为空、超长或格式非法 | 修正 `event` 名 |
| `LOG_MANAGER_DESTROYED` | 实例销毁后继续用旧管理器 | 停止使用旧引用 |
| `LOGGING_DISABLED` | 基础库配置关闭日志能力 | 正常策略，无需重试 |
| `LOG_QUEUE_FULL` | 队列满且淘汰后仍无法接收 | 本条丢弃，不补发 |
| `CONTEXT_ENVIRONMENT_ERROR` | 缺有效实例身份 | 保留业务行为，由基础库排查 |
| `INTERNAL_ERROR` | 其他内部失败 | 保留业务行为 |

- **日志隔离**：每次调用必须包在 `try/catch` 内，日志失败不能冒泡到业务，也不能触发重试或自我上报。
- **业务异常处理约束**：业务 `try/catch` 中记录错误日志后，**必须继续 `throw error` 或执行原业务的失败提示/状态更新**，严禁只打日志吞掉真实业务异常。事件回调（如按钮 `onClick`）若包裹会重新抛出的异步业务函数，需在同一层接住并调用原业务错误处理，避免未捕获的 Promise rejection。

### 写入与查询职责边界

- **业务侧只写不查**：前端业务代码只负责调用 `getBusinessLogManager()` 写入 `{ event, message }`（不新增 `attributes` 入参，也不在业务代码或业务服务端实现查询接口）；不接管 `console`，不拦截网络请求。
- **查询由平台诊断能力承载**：开放域项目可通过平台诊断能力按时间窗及精确 `event` / `route_id` / `log_id` 检索当前项目自身的业务日志首屏明细（支持按 `route_id` 串联同次访问的业务事件）；封闭域项目当前不支持该日志上报与查询，排障沿用既有服务端容器日志与平台指标。
- Card 侧白名单与实例约束细节见 `${SKILL_DIR}/references/opencard/api.md`「业务日志」。
