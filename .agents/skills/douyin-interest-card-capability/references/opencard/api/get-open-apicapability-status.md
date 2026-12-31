# tt.getOpenAPICapabilityStatus

查询开放能力的应用准入和用户授权状态。

## 能力信息

- 原生 API：`tt.getOpenAPICapabilityStatus`
- OpenCard 调用入口：`useCardTaro` 回调中的 `taro.getOpenAPICapabilityStatus`
- 能力分类：`open-api`
- 最低基础库：`未确认`
- 是否需要用户授权：`"unknown"`
- 能力来源：兴趣卡 OpenCard API 能力清单

## OpenCard 调用说明

- 在组件顶层通过 `useCardTaro` 取得当前卡片实例。查询前需要宿主登录。应用开通和用户授权是两个独立条件。
- 调用语义：返回 Promise，也支持 success、fail、complete。查询失败或缺少目标结果表示状态未知。
- 方法缺失、占位函数同步抛错或查询失败时停止，不自动重试。`unknown` 不能当成未开通或未授权，只有 `needLogin` 才提示登录。
- 参见[兴趣卡调用规则](../../common/serverless-ttopenapi.md)和[能力列表](../../common/serverless-ttopenapi-list.md)。

## 参数

| 字段 | 类型 | 必填 | 默认值 | 字段最低基础库 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `apiNames` | array | 是 | - | - | 要查询的能力名列表。 |

## 返回值

返回 Promise，按 `results[].apiName` 匹配结果，分别检查 `available` 和 `authorizationStatus`。

## 回调

无元数据。
## 错误码

无元数据。

## Taro 代码示例

来源：[通用 OpenCard 能力说明](https://douyin-ai.bytedance.net/skills/2/7665703674215598884?_withType=true&space=%22douyin_experience%22)

```ts
async function checkAvailability(card: openCardTaro) {
  if (typeof card.getOpenAPICapabilityStatus !== 'function') return 'unknown';
  try {
    const { results } = await card.getOpenAPICapabilityStatus({ apiNames: ['censorText'] });
    const row = results?.find(item => item.apiName === 'censorText');
    if (typeof row?.available !== 'boolean') return 'unknown';
    return row.available ? 'available' : 'notEnabled';
  } catch (error) {
    return (error as { errorCode?: number } | null)?.errorCode === 205096 ? 'needLogin' : 'unknown';
  }
}
```

## 验证

分别验证正常调用、方法缺失、同步抛错和异步失败。失败时确认已兜底且未自动重试。排障仅记录错误码和 requestId。
