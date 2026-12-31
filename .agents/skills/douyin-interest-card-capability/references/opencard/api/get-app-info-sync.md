# tt.getAppInfoSync

同步读取宿主提供的应用信息。

## 能力信息

- 原生 API：`tt.getAppInfoSync`
- OpenCard 调用入口：`useCardTaro` 回调中的 `taro.getAppInfoSync`
- 能力分类：`application`
- 最低基础库：`未确认`
- 是否需要用户授权：`"unknown"`
- 能力来源：兴趣卡 OpenCard API 能力清单

## OpenCard 调用说明

- 在组件顶层通过 `useCardTaro` 取得卡片实例，同步调用 `taro.getAppInfoSync`。读取应用信息时，先检查所需字段的类型。获取设备信息请用 `getDeviceInfoSync`。

## 参数

无。

## 返回值

返回应用信息对象，字段随宿主而异。

## 回调

无元数据。
## 错误码

无元数据。

## Taro 代码示例

来源：[通用 OpenCard 能力说明](https://douyin-ai.bytedance.net/skills/2/7665703674215598884?_withType=true&space=%22douyin_experience%22)

```tsx
import { useCardTaro } from '@tarojs/taro';

export default function GetAppInfoSyncDemo() {
  useCardTaro((taro) => {
    try {
      const info = taro.getAppInfoSync();
      console.log('getAppInfoSync success', Object.keys(info));
    } catch (error) {
      console.error('getAppInfoSync fail', error);
    }
  });
  return null;
}
```

## 验证

在真机执行能力调用：成功路径使用 `console.log` 输出返回结果，失败或异常路径使用 `console.error` 输出完整错误，并根据控制台输出确认调用结果。
