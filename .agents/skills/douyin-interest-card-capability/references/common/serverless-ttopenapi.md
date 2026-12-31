# 兴趣卡 ttOpenAPI 调用范式

先查[能力列表](serverless-ttopenapi-list.md)。适用于兴趣卡和个人页作品的卡面及配对小程序落地页。项目有开发者服务端时，仍可按需使用已获准接入的前端能力。发布审核、发奖等可信决策保留服务端独立校验。已有服务端调用不自动迁移。列表之外按原能力指南判断是否需要开发者服务端。

## 上传场景先判断使用端

- 无服务端项目接收用户图文时，调用 `censorText` 和 `censorImage` 检测本次提交的内容。图文混合提交需两项都明确通过。内容改变后重新检测。
- **封闭域卡面**可以检测，禁止上传文件。需要上传时引导用户进入配对落地页，重新输入或选图、检测后再提交。不把卡内数据或临时路径传到落地页。详见[卡片上传限制](../opencard/api/upload-file.md)。
- 其他卡面和落地页先核对项目已开通的存储能力。检测通过仅表示允许继续。按文字、图片分别检查真实写入或上传回执，未执行、失败和部分成功应分别提示。文件读写失败时保留失败阶段，避免将本地错误当作检测不通过。

## 调用规则

**所有 ttOpenAPI 禁止自动重试，自动重试次数为 0。** 适用于卡面和落地页的 `getOpenAPICapabilityStatus`、`requestOpenAPIUserAuth`、`callOpenAPI` 及其所有能力。

- 超时、限流、业务失败、响应不完整或用户取消时，结束当前操作并停止加载。关闭请求封装的默认重试。不得用递归、定时器、登录恢复、页面显隐或重新渲染重发失败的请求。
- 同一操作进行中忽略重复触发。允许重新操作时，由用户明确点击后再发起。图文检测失败须保留输入并阻止上传或提交。
- 授权成功后按需复查状态、加载下一页、检测用户修改后的新内容属于新的操作。不能借这些步骤重放失败请求。

- `getOpenAPICapabilityStatus`、`callOpenAPI`、`requestOpenAPIUserAuth` 都要求宿主已登录抖音。文字和图片检测也需要登录。应用已开通、用户已登录、用户已授权是三个独立条件。创中网页已登录不代表预览账号已登录。
- 基础库只读取宿主登录状态。按下表中的完整 `errorCode` 判断未登录，停止操作并保留输入。Web 预览提示“请点击预览区的「抖音授权登录」，用抖音扫码确认后重试”。真机提示“请先登录抖音，再重试”。由用户手动重试，不主动调用 `tt.login`，不弹业务授权窗。

| API | 宿主未登录 | 内部异常（含无法读取登录态） |
| --- | --- | --- |
| `callOpenAPI` | 204996 | 204991 |
| `getOpenAPICapabilityStatus` | 205096 | 205091 |
| `requestOpenAPIUserAuth` | 205196 | 205191 |

内部异常提示“暂时无法完成，请稍后手动重试”。不要按末两位判断，也不要把内部异常当成未登录。

- 对已具备权限的能力直接调用 `callOpenAPI({ apiName, body })` 或 `callOpenAPI({ apiName, query })`。图文检测无需弹窗。订阅消息继续走现有接口。
- 只传能力列表中的业务字段。body 传对象，query 的值传字符串。平台处理路径、请求方法、请求头、用户身份、scope、ticket 和 token。不要自行拼地址或传入 AppID、OpenID。
- 需要提前决定界面时，调用 `getOpenAPICapabilityStatus({ apiNames: ['censorText', 'getFriendList'] })`。按 `results[].apiName` 查结果。`available` 表示应用是否已开通，`authorizationStatus` 分别为 `notRequired`、`authorized`、`authorizationRequired`。查询成功时 available 为 false 是正常业务状态。查询失败或缺项时状态未知。封闭域准入以实际调用为准。
- 不缓存跨用户结果，不输出正文、用户资料或身份凭证。

### 低版本兼容

1. 对当前步骤实际使用的方法逐个检查 `typeof api.method === 'function'`。已授权的用户无需检查授权方法。卡面只支持查询和调用，授权仅在落地页发起。
2. 把调用本身放进 `try { await … } catch`。低版本卡面的 Taro 可能返回占位函数，调用时同步抛出 `nonsupport`，只在返回值上挂 `.catch()` 接不住。不要依赖私有标记或错误文案。原生回调写法也要捕获同步异常，并处理 `fail`。
3. 缺方法、同步异常或异步失败时结束本次操作。图文检测保留草稿并阻止提交，互关状态未知时不引导授权。只有查询明确要求授权且落地页支持授权时才展示按钮。

## 先判断回调，再读业务字段

原生 tt API 在 `success(res)` 处理结果，在 `fail(error)` 处理错误。`complete` 只做收尾。下文用 Taro 的 `await` 和 `catch`，读取的字段相同。示例省略部分可选字段。

| 方法 | 成功时读哪里 | 如何判断 |
| --- | --- | --- |
| getOpenAPICapabilityStatus | `res.results.find(x => x.apiName === apiName)` | 先看 `available`，再看 `authorizationStatus`。缺项为未知，不能当成未授权 |
| requestOpenAPIUserAuth | `res.results.find(x => x.apiName === apiName)` | 只在落地页调用。只对 `authorized` 的能力继续。没有 `available` 或 ticket |
| callOpenAPI | `res.data` | 基础库已解析网关返回的 JSON 字符串，无需再次 JSON.parse。按[能力返回样例](serverless-ttopenapi-list.md)逐项判断。成功回调不保证内容安全或业务结果完整 |

查询成功但需要用户授权的真机回调节选

```json
{"results":[{"apiName":"getFriendList","available":true,"authorizationStatus":"authorizationRequired"}]}
```

落地页授权、交票、复查成功后的真机回调节选

```json
{"results":[{"apiName":"getFriendList","authorizationStatus":"authorized"}]}
```

授权复查没有任何获准项时走 `fail` 或 `catch`，可能带 `error.results` 和逐项的 `failed`。用户取消、网络异常或交票失败时可能没有该字段。失败后停止调用，保留手动重试入口。

以下示例共用这个错误处理函数。只有直接调用互关列表遇到授权相关错误才需要复查状态。需要排障时只记录错误码和 requestId，不记录整个回调对象。

```ts
function handleFailure(error: unknown, operation: string) {
  const e = error as { errorCode?: number; serviceErrNo?: number } | undefined
  if (e?.errorCode === 204996 || e?.errorCode === 205096 || e?.errorCode === 205196) return 'needLogin'
  if (operation === 'getFriendList' &&
      (e?.serviceErrNo === 2190003 || e?.serviceErrNo === 2190008)) return 'checkStatus'
  return 'unavailable'
}
```

## 提交前检测

无服务端项目必须在保存、发布、对外展示或转发用户内容前检测本次提交。Card 和落地页都能检测图文，下面分别示范两端的写法。

- 标题、正文、评论等用 `censorText`。按条传入 `body.content`，核对 `res.data.data` 与输入条数一致，每条 `code === 0` 后再检查该条的 `predicts`。
- 图片用 `censorImage`，每张检查 `res.data.predicts`。本地图片优先传纯 Base64 的 `body.image_data`，已有可下载的 HTTPS 地址时传 `body.image`，二选一。
- 例如发一条配两张图的评论，文字和两张图都返回 `pass` 才能提交。命中风险请用户修改，检测失败或结果不完整时保留输入并提示重试。用户修改文字或换图后，丢弃旧结果，重新检测当前内容。

网关调用成功后，文字和图片还要检查上游的 `res.data.err_no`。该字段存在且非零时，即使所有 `hit` 都是 `false`，也要返回 `incomplete` 并停止提交。若接口未返回该字段，继续核对单项结果。不要用 `!hit` 判断通过，字段缺失也会被当成 false。

```ts
function readPredictions(errNo: number | undefined, items?: { hit?: boolean }[]) {
  if (errNo !== undefined && errNo !== 0) return 'incomplete'
  if (!Array.isArray(items) || items.length === 0) return 'incomplete'
  if (items.some(item => typeof item?.hit !== 'boolean')) return 'incomplete'
  return items.some(item => item.hit === true) ? 'blocked' : 'pass'
}
```

## Card 文字检测

在组件顶层使用 `useCardTaro`。下例检查初始化时的单条文字。交互提交应在点击时使用当前实例和最新文字，并丢弃过期响应。

```tsx
import { useCardTaro } from '@tarojs/taro'

useCardTaro(card => {
  let active = true
  async function check() {
    if (!text.trim()) return 'incomplete'
    if (typeof card.callOpenAPI !== 'function') return 'unavailable'
    try {
      const res = await card.callOpenAPI({ apiName: 'censorText', body: { content: [text] } })
      const rows = res.data?.data
      if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.code !== 0) return 'incomplete'
      return readPredictions(res.data?.err_no, rows[0].predicts)
    } catch (error) {
      return handleFailure(error, 'censorText')
    }
  }
  void check().then(value => {
    if (active) setVerdict(value)
  })
  return () => { active = false }
})
```

`setVerdict` 更新本页状态。`pass` 表示通过，`blocked` 表示命中风险，`incomplete` 或 `unavailable` 都应保留输入并停止提交。遇到 `needLogin` 时按上文区分 Web 预览和真机提示。批量检测须核对返回条数并逐条判断。只有全部明确通过才继续。

## 卡面选图并检测

普通兴趣卡和个人页作品（`cardType=post`）的卡面都支持选图检测。用当前卡片实例的 `chooseImage` 选图，调用 `getFileSystemManager` 读取纯 Base64，再用 `callOpenAPI` 检测。封闭域卡面可以检测，仍禁止上传文件。

在组件顶层调用 `const checkCardPhoto = useCardPhotoCheck()`，把它绑定到选图按钮。只在点击时选图。卡面必须从当前 `useCardTaro` 实例拿文件管理器。两个例子共用上面的 `readPredictions` 和 `handleFailure`，只在返回 `pass` 时提供可提交的图片路径。

```ts
import { useRef } from 'react'
import { useCardTaro } from '@tarojs/taro'

function useCardPhotoCheck() {
  const current = useRef<openCardTaro | null>(null)
  useCardTaro(card => {
    current.current = card
    return () => { current.current = null }
  })
  return async function checkCardPhoto() {
    const card = current.current
    if (typeof card?.callOpenAPI !== 'function' || typeof card.chooseImage !== 'function' ||
        typeof card.getFileSystemManager !== 'function') return { status: 'unavailable' }
    try {
      const selected = await card.chooseImage({ count: 1, sizeType: ['compressed'] })
      const filePath = selected.tempFilePaths?.[0]
      if (!filePath || current.current !== card) return { status: 'cancelled' }
      const fs = card.getFileSystemManager()
      if (typeof fs?.readFile !== 'function') return { status: 'unavailable' }
      const base64 = await new Promise<string>((resolve, reject) => {
        fs.readFile({
          filePath, encoding: 'base64',
          success: ({ data }) => resolve(typeof data === 'string' ? data.trim() : ''),
          fail: reject,
        })
      })
      if (!base64 || base64.startsWith('data:')) return { status: 'incomplete' }
      if (current.current !== card) return { status: 'cancelled' }
      const res = await card.callOpenAPI({ apiName: 'censorImage', body: { image_data: base64 } })
      if (current.current !== card) return { status: 'cancelled' }
      const status = readPredictions(res.data?.err_no, res.data?.predicts)
      return status === 'pass' ? { status, filePath } : { status }
    } catch (error) {
      if ((error as { errorCode?: number })?.errorCode === 111895) return { status: 'cancelled' }
      return { status: handleFailure(error, 'censorImage') }
    }
  }
}
```

## 落地页选图并检测

落地页在用户点击时调用 `checkPagePhoto()`。用小程序 Taro 选图和读取文件，检测用落地页的 `getTTOpenAPI()`。选图取消直接结束，读取失败或检测未完成时停止提交，仅允许用户手动重试。无需为图片检测申请用户 OAuth。

```ts
import Taro from '@tarojs/taro'
import { getTTOpenAPI } from '@open-dy/vibecoding-sdk-taro/interest-card/runtime/microapp'

async function checkPagePhoto() {
  const api = getTTOpenAPI()
  if (typeof api.callOpenAPI !== 'function' || typeof Taro.chooseImage !== 'function' ||
      typeof Taro.getFileSystemManager !== 'function') return { status: 'unavailable' }
  try {
    const selected = await Taro.chooseImage({ count: 1, sizeType: ['compressed'] })
    const filePath = selected.tempFilePaths?.[0]
    if (!filePath) return { status: 'cancelled' }
    const fs = Taro.getFileSystemManager()
    if (typeof fs?.readFile !== 'function') return { status: 'unavailable' }
    const base64 = await new Promise<string>((resolve, reject) => {
      fs.readFile({
        filePath, encoding: 'base64',
        success: ({ data }) => resolve(typeof data === 'string' ? data.trim() : ''),
        fail: reject,
      })
    })
    if (!base64 || base64.startsWith('data:')) return { status: 'incomplete' }
    const res = await api.callOpenAPI({ apiName: 'censorImage', body: { image_data: base64 } })
    const status = readPredictions(res.data?.err_no, res.data?.predicts)
    return status === 'pass' ? { status, filePath } : { status }
  } catch (error) {
    if ((error as { errorCode?: number })?.errorCode === 111895) return { status: 'cancelled' }
    return { status: handleFailure(error, 'censorImage') }
  }
}
```

点击时等待选图和检测结束，期间禁用重复点击。在允许上传的场景，仅当 `result.status === 'pass' && result.filePath` 成立且内容未变时，才能用 `result.filePath` 上传这张图。混合提交还要等其余图文通过。临时路径用于读取文件，不能直接传给检测接口，也不能把路径字符串转成 Base64 代替文件内容。

## 已有可下载地址时检测图片

```ts
import { getTTOpenAPI } from '@open-dy/vibecoding-sdk-taro/interest-card/runtime/microapp'

async function checkImage(image: string) {
  const api = getTTOpenAPI()
  if (typeof api.callOpenAPI !== 'function') return 'unavailable'
  try {
    const res = await api.callOpenAPI({ apiName: 'censorImage', body: { image } })
    return readPredictions(res.data?.err_no, res.data?.predicts)
  } catch (error) {
    return handleFailure(error, 'censorImage')
  }
}
```

不要传本地路径、对象 key 或 data URL 前缀。不要记录图片内容或签名地址。

## 互关列表与用户授权

Card 可查询、调用。需要用户授权时，引导用户到配对落地页。仅在授权成功返回 Card 后复查一次，取消或失败不复查。落地页使用下例。首次加载时执行 `loadFriends()`，仅返回 `needAuth` 时展示授权按钮，按钮触发 `loadFriends(true)`。知道已有授权时直接调用列表接口，减少一次查询。

```ts
import { getTTOpenAPI } from '@open-dy/vibecoding-sdk-taro/interest-card/runtime/microapp'

async function loadFriends(authorize = false) {
  const api = getTTOpenAPI()
  const apiName = 'getFriendList' as const
  if (typeof api.callOpenAPI !== 'function') return 'unavailable'
  let operation = authorize ? 'requestOpenAPIUserAuth' : 'getOpenAPICapabilityStatus'
  try {
    if (authorize) {
      if (typeof api.requestOpenAPIUserAuth !== 'function') return 'unavailable'
      const auth = await api.requestOpenAPIUserAuth({ apiNames: [apiName] })
      if (auth.results.find(x => x.apiName === apiName)?.authorizationStatus !== 'authorized') return 'unavailable'
    } else {
      if (typeof api.getOpenAPICapabilityStatus !== 'function') return 'unavailable'
      const status = await api.getOpenAPICapabilityStatus({ apiNames: [apiName] })
      const row = status.results.find(x => x.apiName === apiName)
      if (row?.available !== true) return 'unavailable'
      if (row.authorizationStatus === 'authorizationRequired') {
        return typeof api.requestOpenAPIUserAuth === 'function' ? 'needAuth' : 'unavailable'
      }
      if (row.authorizationStatus !== 'authorized') return 'unavailable'
    }
    operation = apiName
    const res = await api.callOpenAPI({ apiName, query: { offset: '0', count: '10' } })
    const page = res.data?.data
    const codes = [page?.error_code, res.data?.extra?.error_code]
    if (!page || codes.some(code => code !== undefined && code !== 0)) return 'incomplete'
    const total = typeof page.total === 'number' && Number.isInteger(page.total) && page.total >= 0
      ? page.total : undefined
    const members = Array.isArray(page.list)
      ? page.list.filter(item => typeof item?.nickname === 'string' && item.nickname.trim())
      : []
    if (total === undefined && !members.length) return 'incomplete'
    return { total, members, hasMore: page.has_more === true }
  } catch (error) {
    return handleFailure(error, operation)
  }
}
```

返回对象时，`total` 是互关总数，`members` 是当前页有昵称的成员。真机曾返回 6 个空对象，应显示“互关 6 人”并隐藏成员行。只有 `total === 0` 才显示“暂无互关”。缺少总数时不要拿当前页长度替代。

`needLogin` 时按上文提示登录，停止查询、授权和调用。`checkStatus` 时可单独查询一次授权状态，确认需要授权后才展示按钮。不要再次调用 `loadFriends()` 代替查询，否则可能重发列表请求。查询失败即停止。其他查询结果按原页面状态渲染，授权取消或失败时保留操作入口。

## 异常处理

HTTP 200 且网关外层 `err_no` 非零仍会失败。HTTP 403 同时有有效非零业务码时也优先按业务失败处理。`serviceErrNo` 保留网关原码，前端分支使用完整 `errorCode`，`errNo` 仅供排查，`statusCode` 为可用的 HTTP 状态。不要判断顶层 `code`、解析 `errMsg` 或依赖 `errorType` 的字母。

表中手动重试仅适用于允许重新发起的操作。

| 失败类型 | 处理 |
| --- | --- |
| 宿主未登录 | 按上表匹配 errorCode 后提示登录。查询失败不等于未开通，授权失败不等于用户拒绝。无法获取登录态时按临时故障处理 |
| 本地参数错误 | 检查 apiName、apiNames、body 或 query。修复前不重试 |
| 网络中断、超时 | 保留输入，允许用户手动重试读取 |
| HTTP 错误、响应格式异常 | 记录可用的 statusCode、requestId，提示稍后重试 |
| 网关业务失败 | 优先按 serviceErrNo 和具体能力处理。28005007 检查参数，28005087 排查身份、应用绑定和封闭域，不能直接判定未登录，28001005 排查服务内部依赖 |
| 落地页交票失败 | 10007 仅在用户再次点击授权时获取新票，10003、10013、10014 需核对配置。禁止重放旧票据 |
| 其他错误 | 保留原始错误码与 requestId，提示暂不可用，不自动重试 |

`callOpenAPI` 成功时，`res.data.err_no` 属于上游响应。不要用它重新判断网关请求是否成功。失败时即使 `error.data` 有值也不展示为成功结果。日志不得包含资料、互关名单、票据或待检内容。
