# tt.getBusinessLogManager

获取当前卡片的业务日志管理器。仅开放域前端可用，封闭域禁止调用。

## 能力信息

- 原生 API：`tt.getBusinessLogManager`
- OpenCard 调用入口：`useCardTaro` 回调中的 `taro.getBusinessLogManager`
- 能力分类：`log`
- 最低基础库：`1.22.0.1`
- 是否需要用户授权：`"unknown"`
- 能力来源：兴趣卡 OpenCard API 能力清单

## OpenCard 调用说明

- 仅在开放域前端通过 `useCardTaro` 获取实例。封闭域项目禁止接入。H5 或旧宿主不可用时，捕获异常并静默跳过。
- 同步调用 `taro.getBusinessLogManager?.()` 并判空。仅传 `event` 和可选的 `message`，不记录个人信息、凭证或完整响应。

## 参数

无。

## 返回值

返回当前卡片的 `BusinessLogManager`，包含 `debug`、`info`、`warn`、`error` 方法。

## 回调

无元数据。
## 错误码

无元数据。

## Taro 代码示例

来源：[通用 OpenCard 能力说明](https://douyin-ai.bytedance.net/skills/2/7665703674215598884?_withType=true&space=%22douyin_experience%22)

```tsx
import { useCardTaro } from '@tarojs/taro';

// 仅用于开放域卡片
export default function OpenDomainLog() {
  useCardTaro((taro) => {
    try {
      const log = taro.getBusinessLogManager?.();
      if (!log) return;
      const result = log.info({ event: 'card.ready' });
      console.log('getBusinessLogManager success', result.truncated);
    } catch {
      // 旧宿主或预览环境不支持日志时静默跳过。
    }
  });
  return null;
}
```

## 验证

在真机执行能力调用：成功路径使用 `console.log` 输出返回结果，失败或异常路径使用 `console.error` 输出完整错误，并根据控制台输出确认调用结果。
