# tt.createChannelVideoContext

创建 ChannelVideo 上下文，用于控制播放、暂停和停止。

## 能力信息

- 原生 API：`tt.createChannelVideoContext`
- OpenCard 调用入口：`useCardTaro` 回调中的 `taro.createChannelVideoContext`
- 能力分类：`media/channel-video`
- 最低基础库：`未确认`
- 是否需要用户授权：`"unknown"`
- 能力来源：兴趣卡 OpenCard API 能力清单

## OpenCard 调用说明

- 在 React 组件顶层调用 `useCardTaro((taro) => { ... })`，通过 `taro.createChannelVideoContext(id)` 获取当前卡片的 ChannelVideo 上下文。
- 调用语义：返回上下文对象；组件 `id` 与调用参数保持一致，保持 `ChannelVideo` 常驻挂载，在 `useDidShow` / `useDidHide` / `useUnload` 或用户事件中通过返回对象调用 `play()`、`pause()`、`stop()`，禁止通过可见性条件卸载或动态 `key` 重建组件。
- H5 facade：不支持，创建上下文时需用 `try/catch` 兜底；TT/OpenCard 的 `play()` / `pause()` / `stop()` 在实际执行选择器调用时也可能同步抛错，每次调用都要捕获异常，`useDidHide` / `useUnload` 立即暂停并清理相关重试定时器，cleanup 暂停并清空 `context`。
- 子组件接收页面当前 `visible`（初始 `false`，由 `useDidShow` 置 `true`）和 `useReady` 就绪态，并等待原生 `onPosterLoad` / `onMetadataLoad`；`itemId` 与 `itemIdType` 须按同组数据成对校验与透传（不硬编码 `raw`）；用户手动请求播放后才调用 `play()`，隐藏时暂停，回前台和切集时保留用户暂停/播放意愿。`id` 同页唯一且实例生命周期内固定。

## 参数

| 字段 | 类型 | 必填 | 默认值 | 字段最低基础库 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `id` | string | 是 | - | - | ChannelVideo 组件的 id。 |

## 返回值

无。

## 回调

无元数据。
## 错误码

无元数据。

## Taro 代码示例

来源：[通用 OpenCard 能力说明](https://douyin-ai.bytedance.net/skills/2/7665703674215598884?_withType=true&space=%22douyin_experience%22)

此示例由用户手动启动，不在 useDidShow 时强制播放。页面使用 `useDidShow` / `useDidHide` 传入当前 `visible`（初始为 `false`，等 `useDidShow` 进入前台后再置为 `true`），使用 `useReady` 传入 `ready`；晚挂载组件也读取当前值。用户点击播放后记录播放意愿，后台暂停、回到前台时仅恢复此前请求的播放；用户手动暂停后保持暂停，切集也保留该意愿。

`id` 由调用方提供，同页唯一且实例生命周期内固定（`useCardTaro` 仅随卡片实例回调一次，若 `id` 变动会基于已缓存的 `taro` 实例重建 context，但仍建议同页每个播放器保持固定 `id`，多播放器并列挂载各自独立实例）。`itemId` 与 `itemIdType` 在组件边界按同组数据成对校验与回退（数字字符串配 `raw`，加密 token 配 `encrypted`），不硬编码 `raw`；切换视频后在 `useLayoutEffect` 中同步更新标识并重置原生就绪态，等待新视频的 `onPosterLoad/onMetadataLoad`，再按播放意愿调用 context.play()，组件保持常驻。手动示例使用 `preload` 只加载封面和播控，不声明自动起播。context 创建和每次 play/pause 都捕获同步异常，hide/unload 通过独立隐藏门禁立即阻断播放并暂停，effect cleanup 清空 context。ChannelVideoContext 只有 play/pause/stop，没有 seek；原生重播和重试效果需以 TT/OpenCard 双端真实事件确认。

```tsx
import { Button, ChannelVideo, View } from '@tarojs/components';
import { useCardTaro, useDidHide, useDidShow, useUnload } from '@tarojs/taro';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

const FALLBACK_VIDEO = { itemId: '7604038992945787803', itemIdType: 'raw' as const };

type ControllerProps = {
  /** 同页唯一且建议在实例生命周期内保持固定（id 变动时会基于已缓存 taro 重建 context）。 */
  id: string;
  itemId?: unknown;
  itemIdType?: unknown;
  visible: boolean;
  ready: boolean;
};

export default function ChannelVideoController({ id, itemId, itemIdType, visible, ready }: ControllerProps) {
  const hasValidPair = typeof itemId === 'string' &&
    ((itemIdType === 'raw' && /^\d+$/.test(itemId)) ||
      (itemIdType === 'encrypted' && itemId.startsWith('@')));
  const video = hasValidPair
    ? { itemId: itemId as string, itemIdType: itemIdType as 'raw' | 'encrypted' }
    : FALLBACK_VIDEO;
  const videoIdentity = `${video.itemIdType}:${video.itemId}`;

  const contextRef = useRef<ReturnType<openCardTaro['createChannelVideoContext']>>();
  const taroRef = useRef<openCardTaro>();
  const idRef = useRef(id);
  const contextIdRef = useRef<string>();
  const visibleRef = useRef(visible);
  const prevVisiblePropRef = useRef(visible);
  const readyRef = useRef(ready);
  const hiddenByLifecycleRef = useRef(false);
  const unloadedRef = useRef(false);
  const nodeReadyIdentityRef = useRef<string | null>(null);
  const identityRef = useRef(videoIdentity);
  const playRequestedRef = useRef(false);

  const runContext = useCallback((method: 'play' | 'pause') => {
    if (
      method === 'play' &&
      (unloadedRef.current ||
        hiddenByLifecycleRef.current ||
        !visibleRef.current ||
        !readyRef.current ||
        nodeReadyIdentityRef.current !== identityRef.current ||
        !playRequestedRef.current)
    ) {
      return;
    }
    try {
      contextRef.current?.[method]();
    } catch (error) {
      console.warn(`ChannelVideo ${method} unavailable`, error);
    }
  }, []);
  const syncPlay = useCallback(() => runContext('play'), [runContext]);

  const bindContext = useCallback((taro: openCardTaro, targetId: string) => {
    if (unloadedRef.current) return;
    if (contextRef.current && contextIdRef.current === targetId) return;
    if (contextRef.current && contextIdRef.current !== targetId) {
      runContext('pause');
      contextRef.current = undefined;
    }
    try {
      contextRef.current = taro.createChannelVideoContext(targetId);
      contextIdRef.current = targetId;
      syncPlay();
    } catch (error) {
      contextRef.current = undefined;
      contextIdRef.current = undefined;
      console.warn('createChannelVideoContext unavailable', error);
    }
  }, [runContext, syncPlay]);

  useLayoutEffect(() => {
    if (identityRef.current !== videoIdentity) {
      identityRef.current = videoIdentity;
      nodeReadyIdentityRef.current = null;
    }
    idRef.current = id;
    visibleRef.current = visible;
    readyRef.current = ready;
  }, [id, visible, ready, videoIdentity]);
  useCardTaro((taro) => {
    taroRef.current = taro;
    bindContext(taro, idRef.current);
    return () => {
      runContext('pause');
      contextRef.current = undefined;
      contextIdRef.current = undefined;
      taroRef.current = undefined;
    };
  });
  useEffect(() => {
    if (taroRef.current) {
      bindContext(taroRef.current, id);
    }
  }, [id, bindContext]);
  useEffect(() => {
    const wasVisible = prevVisiblePropRef.current;
    prevVisiblePropRef.current = visible;
    if (!visible) {
      if (wasVisible) runContext('pause');
      return;
    }
    syncPlay();
  }, [visible, ready, videoIdentity, syncPlay, runContext]);
  useDidShow(() => {
    hiddenByLifecycleRef.current = false;
    syncPlay();
  });
  useDidHide(() => {
    hiddenByLifecycleRef.current = true;
    runContext('pause');
  });
  useUnload(() => {
    unloadedRef.current = true;
    hiddenByLifecycleRef.current = true;
    runContext('pause');
    contextRef.current = undefined;
    contextIdRef.current = undefined;
    taroRef.current = undefined;
  });

  const onNodeReady = () => {
    if (identityRef.current !== videoIdentity) return;
    nodeReadyIdentityRef.current = videoIdentity;
    syncPlay();
  };
  return (
    <View>
      <ChannelVideo
        id={id}
        itemId={video.itemId}
        itemIdType={video.itemIdType}
        loop
        preload
        onPosterLoad={onNodeReady}
        onMetadataLoad={onNodeReady}
        onPlay={(event) => console.log('ChannelVideo play', event.detail)}
        onPause={(event) => console.log('ChannelVideo pause', event.detail)}
        onError={(event) => console.error('ChannelVideo error', event.detail)}
      />
      <Button onClick={() => { playRequestedRef.current = true; syncPlay(); }}>播放</Button>
      <Button onClick={() => { playRequestedRef.current = false; runContext('pause'); }}>暂停</Button>
    </View>
  );
}
```

页面层的 visible/ready 传递方式参见 ChannelVideo 组件示例；按钮调用成功仅代表已发出控制请求，播放结果以 onPlay/onPause/onError 等事件确认。

## 验证

在真机执行能力调用：成功路径使用 `console.log` 输出返回结果，失败或异常路径使用 `console.error` 输出完整错误，并根据控制台输出确认调用结果。
