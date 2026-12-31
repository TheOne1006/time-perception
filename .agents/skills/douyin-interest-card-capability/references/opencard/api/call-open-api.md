# tt.callOpenAPI

通过当前卡片实例调用已开通的前端开放能力。

## 能力信息

- 原生 API：`tt.callOpenAPI`
- OpenCard 调用入口：`useCardTaro` 回调中的 `taro.callOpenAPI`
- 能力分类：`open-api`
- 最低基础库：`未确认`
- 是否需要用户授权：`"unknown"`
- 能力来源：兴趣卡 OpenCard API 能力清单

## OpenCard 调用说明

- 在组件顶层通过 `useCardTaro` 取得当前卡片实例。需要宿主登录，传入能力名和对应的 `body` 或 `query`，不传身份凭证。
- 调用语义：返回 Promise，也支持 success、fail、complete。响应缺失或失败时停止提交。
- 只有 `pass` 才能提交。缺少方法、占位函数同步抛错或请求失败时保留输入。仅 `needLogin` 提示登录，不自动重试。
- 参见[兴趣卡调用规则](../../common/serverless-ttopenapi.md)和[能力列表](../../common/serverless-ttopenapi-list.md)。

## 参数

| 字段 | 类型 | 必填 | 默认值 | 字段最低基础库 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `apiName` | string | 是 | - | - | 已开通的能力名。 |
| `body` | object | 否 | - | - | 按能力定义传入请求体。 |
| `query` | object | 否 | - | - | 按能力定义传入查询参数，值为字符串。 |

## 返回值

返回 Promise，从结果的 `data` 读取业务响应。调用成功不代表内容审核通过。

## 回调

无元数据。
## 错误码

无元数据。

## Taro 代码示例

来源：[通用 OpenCard 能力说明](https://douyin-ai.bytedance.net/skills/2/7665703674215598884?_withType=true&space=%22douyin_experience%22)

```ts
async function checkText(card: openCardTaro, content: string) {
  if (!content.trim()) return 'incomplete';
  if (typeof card.callOpenAPI !== 'function') return 'unavailable';
  try {
    const res = await card.callOpenAPI({ apiName: 'censorText', body: { content: [content] } });
    const data = res.data;
    if (data?.err_no !== undefined && data.err_no !== 0) return 'incomplete';
    const rows = data?.data;
    if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.code !== 0) return 'incomplete';
    const items = rows[0].predicts;
    if (!Array.isArray(items) || !items.length || items.some(item => typeof item?.hit !== 'boolean')) return 'incomplete';
    return items.some(item => item.hit) ? 'blocked' : 'pass';
  } catch (error) {
    return (error as { errorCode?: number } | null)?.errorCode === 204996 ? 'needLogin' : 'unavailable';
  }
}
```

## 验证

分别验证正常调用、方法缺失、同步抛错和异步失败。失败时确认已兜底且未自动重试。排障仅记录错误码和 requestId。
