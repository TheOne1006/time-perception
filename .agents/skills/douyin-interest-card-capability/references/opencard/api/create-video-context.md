# tt.createVideoContext

根据 video 组件 id 创建可以控制组件的上下文 VideoContext 对象。

## 能力信息

- 原生 API：`tt.createVideoContext`
- OpenCard 调用入口：`useCardTaro` 回调中的 `taro.createVideoContext`
- 能力分类：`media/video`
- 最低基础库：`1.18.0`
- 是否需要用户授权：`false`
- 官网文档：https://developer.open-douyin.com/docs/resource/zh-CN/mini-app/develop/api/media/video/tt-create-video-context

## OpenCard 调用说明

- 在 React 组件顶层调用 `useCardTaro((taro) => { ... })`，通过 `taro.createVideoContext(...)` 使用当前卡片实例。
- 调用语义：返回当前卡片实例对应的上下文对象；后续能力通过该对象的方法调用。
- 将返回的上下文对象保存在 `useRef` 或当前组件作用域中，再由用户事件或 `useDidShow` / `useDidHide` / `useUnload` 生命周期调用 `play()` / `pause()`；OpenCard `Video` 不支持 `loop`，循环重播在 `onEnded` 中调用 `seek(0)` + `play()`，禁止通过可见性条件卸载或动态 `key` 重建组件。

## 参数

| 字段 | 类型 | 必填 | 默认值 | 字段最低基础库 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `id` | string | 是 | - | 1.18.0 | ttml 中组件的 id |
| `component` | object | 否 | - | 1.18.0 | 在自定义组件下，当前组件实例的 this，以操作组件内 video 组件 |

## 返回值

| 字段 | 类型 | 必填 | 默认值 | 字段最低基础库 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `VideoContext` | object | 未标注 | - | 1.18.0 | VideoContext |

## 返回实例：`VideoContext`

### 实例方法

| 方法 | 说明 | 最低基础库 |
| --- | --- | --- |
| `exitFullScreen` | 退出全屏 | 1.18.0 |
| `getMediaVolume` | 获取音量 | 2.65.0 |
| `pause` | 暂停视频 | 1.18.0 |
| `play` | 播放视频 | 1.18.0 |
| `playbackRate` | 设置倍速播放 | 2.65.0 |
| `requestFullScreen` | 进入全屏 | 1.18.0 |
| `seek` | 视频点播 | 1.18.0 |
| `setMediaVolume` | 设置音量 | 2.65.0 |
| `setWaterMark` | 设置水印 | 2.48.0 |
| `stop` | 停止视频 | 1.18.0 |

## 回调

无元数据。
## 错误码

| 错误码 | 错误信息 | 原因 | 处理建议 |
| --- | --- | --- | --- |
| 157591 | createVideoContext:fail try creating video-context within non-exist page | 页面不存在 | 小程序框架异常，请 创建工单 反馈，会有专人协助您解决问题 |
| 157599 | createVideoContext:fail inputs[1] should be object or undefined, but got xxx | 参数类型错误 | 检查入参 |

## Taro 代码示例

保持 `Video` 常驻挂载并绑定固定 `id`，用 `visibleRef` 与 `contextRef` 协调 `useCardTaro` 和 `useDidShow` 首屏就绪时序，在 `useDidHide` / `useUnload` 中调用 `pause()` 并清理重试定时器；`onError` 重试需限制最大次数且仅在可见态调度；OpenCard `Video` 不支持 `loop`，循环重播在 `onEnded` 中调用 `seek(0)` + `play()`，不要修改动态 `key` 重建组件。

```tsx
import { Button, Video, View } from '@tarojs/components';
import { useCardTaro, useDidHide, useDidShow, useUnload } from '@tarojs/taro';
import { useCallback, useRef } from 'react';

const MAX_RETRY = 2;

export default function VideoContextDemo({ videoUrl }: { videoUrl: string }) {
  const contextRef = useRef<ReturnType<openCardTaro['createVideoContext']>>();
  const visibleRef = useRef(false);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout>>();

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current !== undefined) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = undefined;
    }
  }, []);

  const syncPlay = useCallback(() => {
    if (!visibleRef.current || !contextRef.current) return;
    contextRef.current.play();
  }, []);

  useCardTaro((taro) => {
    contextRef.current = taro.createVideoContext('card-video');
    console.log('createVideoContext success', contextRef.current);
    syncPlay();
  });

  useDidShow(() => {
    visibleRef.current = true;
    retryCountRef.current = 0;
    clearRetryTimer();
    syncPlay();
  });

  useDidHide(() => {
    visibleRef.current = false;
    clearRetryTimer();
    contextRef.current?.pause();
  });

  useUnload(() => {
    visibleRef.current = false;
    clearRetryTimer();
    contextRef.current?.pause();
  });

  return (
    <View>
      <Video
        id='card-video'
        src={videoUrl}
        muted
        onPlay={() => {
          retryCountRef.current = 0;
          clearRetryTimer();
        }}
        onEnded={() => {
          if (!visibleRef.current) return;
          contextRef.current?.seek(0);
          contextRef.current?.play();
        }}
        onError={(event) => {
          console.error('video error', event.detail);
          clearRetryTimer();
          if (!visibleRef.current || retryCountRef.current >= MAX_RETRY) return;
          retryCountRef.current += 1;
          retryTimerRef.current = setTimeout(() => {
            syncPlay();
          }, 1500);
        }}
      />
      <Button onClick={() => contextRef.current?.play()}>播放</Button>
      <Button onClick={() => contextRef.current?.pause()}>暂停</Button>
    </View>
  );
}
```

## 验证

在真机执行能力调用：成功路径使用 `console.log` 输出返回结果，失败或异常路径使用 `console.error` 输出完整错误，并根据控制台输出确认调用结果。
