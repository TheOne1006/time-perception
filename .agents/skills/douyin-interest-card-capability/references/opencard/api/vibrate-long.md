# tt.vibrateLong

使手机发生较长时间的振动（400 ms)。

## 能力信息

- 原生 API：`tt.vibrateLong`
- OpenCard 调用入口：`useCardTaro` 回调中的 `taro.vibrateLong`
- 能力分类：`device/shake`
- 最低基础库：`1.0.0`
- 是否需要用户授权：`false`
- 官网文档：https://developer.open-douyin.com/docs/resource/zh-CN/mini-app/develop/api/device/shake/tt-vibrate-long

## OpenCard 调用说明

- 需要长震动反馈时，在组件顶层通过 `useCardTaro` 取得实例，在用户点击时调用 `taro.vibrateLong()`。卡片实例返回 Promise，也支持回调。下方返回值指原生接口。
- H5 预览无法验证真机振动。宿主不支持或用户关闭振动时，保留视觉反馈，继续执行主流程。

## 参数

无。

## 返回值

无。

## 回调

### `success`

调用成功时的回调函数

| 字段 | 类型 | 必填 | 默认值 | 字段最低基础库 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `res` | object | 未标注 | - | 1.0.0 | object 类型，属性如下： |
| `res.errMsg` | string | 未标注 | - | 1.0.0 | "vibrateLong:ok" |

### `fail`

调用失败时的回调函数

| 字段 | 类型 | 必填 | 默认值 | 字段最低基础库 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `res` | object | 未标注 | - | 1.0.0 | object 类型，属性如下： |
| `res.errMsg` | string | 未标注 | - | 1.0.0 | "vibrateLong:fail" + 详细错误信息 |

## 错误码

| 错误码 | 错误信息 | 原因 | 处理建议 |
| --- | --- | --- | --- |
| 119601 | vibrator disable | 振动器不可用 | - |
| 119683 | platform auth deny | 该小程序无 api 使用权限 | - |

## Taro 代码示例

```tsx
import { useRef } from 'react';
import { View } from '@tarojs/components';
import { useCardTaro } from '@tarojs/taro';

export default function VibrateLong() {
  const vibrate = useRef<() => void>(() => {});
  useCardTaro((taro) => {
    vibrate.current = async () => {
      try {
        const result = await taro.vibrateLong();
        console.log('vibrateLong success', result.errMsg);
      } catch (error) {
        console.error('vibrateLong fail', error);
      }
    };
  });
  return <View onClick={() => vibrate.current()}>体验长震动</View>;
}
```

## 验证

在真机执行能力调用：成功路径使用 `console.log` 输出返回结果，失败或异常路径使用 `console.error` 输出完整错误，并根据控制台输出确认调用结果。
