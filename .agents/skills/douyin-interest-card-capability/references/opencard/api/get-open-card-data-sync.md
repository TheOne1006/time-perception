# tt.getOpenCardDataSync

同步读取当前卡片共享的数据快照。

## 能力信息

- 原生 API：`tt.getOpenCardDataSync`
- OpenCard 调用入口：`useCardTaro` 回调中的 `taro.getOpenCardDataSync`
- 能力分类：`opencard/data`
- 最低基础库：`1.6.0`
- 是否需要用户授权：`"unknown"`
- 能力来源：兴趣卡 OpenCard API 能力清单

## OpenCard 调用说明

- 在组件顶层通过 `useCardTaro` 取得卡片实例，同步调用 `taro.getOpenCardDataSync`。通过 `taro.canIUse` 检查宿主支持。按业务命名空间取值，重复读取同一份快照不会消费数据。

## 参数

无。

## 返回值

从返回对象的 `data` 读取快照，尚无数据时为 `null`。读取不会清空数据。

## 回调

无元数据。
## 错误码

无元数据。

## Taro 代码示例

来源：[通用 OpenCard 能力说明](https://douyin-ai.bytedance.net/skills/2/7665703674215598884?_withType=true&space=%22douyin_experience%22)

```tsx
import { useCardTaro } from '@tarojs/taro';

export default function GetOpenCardDataSyncDemo() {
  useCardTaro((taro) => {
    try {
      if (!taro.canIUse('getOpenCardDataSync')) return;
      const progress = taro.getOpenCardDataSync().data?.lessonProgress;
      console.log('getOpenCardDataSync success', progress != null);
    } catch (error) {
      console.error('getOpenCardDataSync fail', error);
    }
  });
  return null;
}
```

## 验证

在真机执行能力调用：成功路径使用 `console.log` 输出返回结果，失败或异常路径使用 `console.error` 输出完整错误，并根据控制台输出确认调用结果。
