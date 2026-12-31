# tt.setOpenCardDataSync

同步更新当前卡片共享的数据快照。

## 能力信息

- 原生 API：`tt.setOpenCardDataSync`
- OpenCard 调用入口：`useCardTaro` 回调中的 `taro.setOpenCardDataSync`
- 能力分类：`opencard/data`
- 最低基础库：`1.6.0`
- 是否需要用户授权：`"unknown"`
- 能力来源：兴趣卡 OpenCard API 能力清单

## OpenCard 调用说明

- 在组件顶层通过 `useCardTaro` 取得卡片实例，同步调用 `taro.setOpenCardDataSync`。显式保存时传入 `{ data }`。按业务命名空间隔离，清空某个字段时显式写入 `null`，省略字段会保留原值。

## 参数

| 字段 | 类型 | 必填 | 默认值 | 字段最低基础库 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `data` | object | 是 | - | - | 可 JSON 序列化的普通对象，按顶层字段合并。 |

## 返回值

宿主未约定固定返回结构，需要确认写入时用 `getOpenCardDataSync()` 回读。

## 回调

无元数据。
## 错误码

无元数据。

## Taro 代码示例

来源：[通用 OpenCard 能力说明](https://douyin-ai.bytedance.net/skills/2/7665703674215598884?_withType=true&space=%22douyin_experience%22)

```tsx
import { useCardTaro } from '@tarojs/taro';

export default function SetOpenCardDataSyncDemo({ step }: { step: number }) {
  useCardTaro((taro) => {
    try {
      if (!taro.canIUse('setOpenCardDataSync')) return;
      taro.setOpenCardDataSync({ data: { lessonProgress: { step } } });
      console.log('setOpenCardDataSync success');
    } catch (error) {
      console.error('setOpenCardDataSync fail', error);
    }
  });
  return null;
}
```

## 验证

在真机执行能力调用：成功路径使用 `console.log` 输出返回结果，失败或异常路径使用 `console.error` 输出完整错误，并根据控制台输出确认调用结果。
