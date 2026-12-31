# channel-video

抖音视频跳转组件

## 能力信息

- Taro 组件：`ChannelVideo`
- 能力分类：`unknown`
- 最低基础库：`未确认`
- 能力来源：兴趣卡 OpenCard 组件能力清单

## OpenCard 使用说明

- 从 `@tarojs/components` 导入 `ChannelVideo`，使用抖音视频 ID 播放内容，并设置明确的组件尺寸。
- `itemId` 与 `itemIdType` 成对传入：数字视频 ID 使用 `raw`，加密 token 使用 `encrypted`。
- 下方“OpenCard 可用属性”和“OpenCard 可用事件”是该组件的组件专属范围；公共的 `className`、`style`、`id`、`data-*` 属性继续按 Taro 组件类型使用。
- 运行时输入在组件边界检查 `itemId` 确实为字符串，并将 `itemId`、`itemIdType` 作为同一组数据校验和回退。
- 19 位数字 ID 从数据源开始保持字符串；已经进入 JavaScript `number` 的值可能丢失精度，不再通过 `String(number)` 恢复。
- JSX 使用 `itemId`、`itemIdType`；Taro 负责生成目标端属性名。
- 通过 `createChannelVideoContext(id)` 控制播放时，组件 `id` 与 Context 参数保持一致；同页每个实例使用唯一且固定的 id，通过 `useCardTaro` 取得运行时 API。
- 保持 `ChannelVideo` 实例常驻挂载，禁止随 `useDidShow` / `useDidHide` 或 `visible` 条件卸载重建或修改动态 `key`；静态封面与失败兜底按需使用同级独立 `Image` 叠层。
- 子组件从页面接收当前 `visible`（初始 `false`，由 `useDidShow` 置 `true`）和 `useReady` 就绪态；原生 `onPosterLoad` / `onMetadataLoad` 后再调用 `play()`，覆盖首次 `onShow` 后晚挂载与原位切集。自动起播与手动播放意愿分开维护，手动暂停后回前台或切集仍保持暂停。
- `context` 创建及每次 `play()` / `pause()` 均捕获同步异常，`useDidHide` / `useUnload` 时立即暂停、清理播放与重试定时器并禁止后续播放；`useCardTaro` cleanup 暂停并清空 `context`。
- `ChannelVideo` 按抖音视频 ID 播放，与接收 URL `src` 的 `Video` 分开使用。

## OpenCard 可用属性

| 字段 | 类型 | 必填 | 默认值 | 字段最低基础库 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `itemId` | string | 是 | - | 未确认 | 抖音视频 ID 或加密 token。 |
| `itemIdType` | string | 是 | - | 未确认 | ID 类型，使用 `raw` 或 `encrypted`。 |
| `autoplay` | boolean | 否 | false | 未确认 | 是否自动播放。 |
| `loop` | boolean | 否 | false | 未确认 | 是否循环播放。 |
| `objectFit` | string | 否 | contain | 未确认 | 视频填充方式，使用 `contain`、`fill` 或 `cover`。 |
| `preload` | boolean | 否 | false | 未确认 | 是否只预加载封面和播控，不自动起播。 |

## OpenCard 可用事件

| 字段 | 类型 | 必填 | 默认值 | 字段最低基础库 | 说明 |
| --- | --- | --- | --- | --- | --- |
| `onError` | function/event | 否 | - | 未确认 | 播放失败时触发。 |
| `onPlay` | function/event | 否 | - | 未确认 | 开始播放时触发。 |
| `onPosterLoad` | function/event | 否 | - | 未确认 | 封面加载完成时触发。 |
| `onMetadataLoad` | function/event | 否 | - | 未确认 | 视频元信息加载完成时触发。 |
| `onFirstFrame` | function/event | 否 | - | 未确认 | 首帧渲染时触发。 |
| `onPause` | function/event | 否 | - | 未确认 | 暂停播放时触发。 |
| `onWaiting` | function/event | 否 | - | 未确认 | 等待缓冲时触发。 |
| `onProgress` | function/event | 否 | - | 未确认 | 播放进度变化时触发。 |
| `onStop` | function/event | 否 | - | 未确认 | 停止播放时触发。 |
| `onEnd` | function/event | 否 | - | 未确认 | 播放结束时触发。 |

## 错误码

无元数据。

## Taro 代码示例

来源：[通用 OpenCard 能力说明](https://douyin-ai.bytedance.net/skills/2/7665703674215598884?_withType=true&space=%22douyin_experience%22)

此示例自动起播。页面通过 `useDidShow` / `useDidHide` 维护 `visible`（初始为 `false`，等 `useDidShow` 进入前台后再置为 `true`，避免预加载阶段提前起播），通过 `useReady` 维护 `ready`，再把两者传给子组件；晚于首次 onShow 挂载的组件直接读取页面当前状态。页面 ready、原生封面/元数据事件与 context 均就绪后才调用 play；hide/unload 立即通过独立隐藏门禁标记阻断后续播放并暂停，实际 play/pause 调用和 context 创建分别捕获异常，effect 清理时清空 context。

`id` 由调用方提供，同页唯一且在实例生命周期内保持固定（`useCardTaro` 仅随卡片实例回调一次，若 `id` 变动会基于已缓存的 `taro` 实例重建 context，但仍建议同页每个播放器保持固定 `id`，多播放器并列挂载各自独立实例）。切集只更新同一实例的 `itemId/itemIdType`，在 `useLayoutEffect` 中同步更新标识并重置原生就绪态，等待新视频的 `onPosterLoad/onMetadataLoad` 再起播；不使用动态 key。自动播放示例不设置只预加载封面和播控的 `preload`。只有需要自定义封面或失败兜底时才提供 `posterUrl`，状态随 posterUrl 和视频标识重置，onPlay/onFirstFrame 隐藏、onError 或 `play()` 抛错时显示；封面点击可重试，成功仍以真实播放事件确认。

```tsx
import { ChannelVideo, Image, View } from '@tarojs/components';
import { useCardTaro, useDidHide, useDidShow, useUnload } from '@tarojs/taro';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const FALLBACK_VIDEO = { itemId: '7604038992945787803', itemIdType: 'raw' as const };

type ChannelVideoDemoProps = {
  /** 同页唯一且建议在实例生命周期内保持固定（id 变动时会基于已缓存 taro 重建 context）。 */
  id: string;
  visible: boolean;
  ready: boolean;
  itemId?: unknown;
  itemIdType?: unknown;
  posterUrl?: string;
};

export default function ChannelVideoDemo(props: ChannelVideoDemoProps) {
  const hasValidPair = typeof props.itemId === 'string' &&
    ((props.itemIdType === 'raw' && /^\d+$/.test(props.itemId)) ||
      (props.itemIdType === 'encrypted' && props.itemId.startsWith('@')));
  const video = hasValidPair
    ? { itemId: props.itemId as string, itemIdType: props.itemIdType as 'raw' | 'encrypted' }
    : FALLBACK_VIDEO;
  const videoIdentity = `${video.itemIdType}:${video.itemId}`;
  const [showPoster, setShowPoster] = useState(Boolean(props.posterUrl));
  const contextRef = useRef<ReturnType<openCardTaro['createChannelVideoContext']>>();
  const taroRef = useRef<openCardTaro>();
  const idRef = useRef(props.id);
  const contextIdRef = useRef<string>();
  const visibleRef = useRef(props.visible);
  const prevVisiblePropRef = useRef(props.visible);
  const readyRef = useRef(props.ready);
  const hiddenByLifecycleRef = useRef(false);
  const unloadedRef = useRef(false);
  const nodeReadyIdentityRef = useRef<string | null>(null);
  const identityRef = useRef(videoIdentity);
  const hasPosterRef = useRef(Boolean(props.posterUrl));

  const runContext = useCallback((method: 'play' | 'pause') => {
    if (
      method === 'play' &&
      (unloadedRef.current ||
        hiddenByLifecycleRef.current ||
        !visibleRef.current ||
        !readyRef.current ||
        nodeReadyIdentityRef.current !== identityRef.current)
    ) {
      return;
    }
    try {
      contextRef.current?.[method]();
    } catch (error) {
      if (method === 'play' && hasPosterRef.current) {
        setShowPoster(true);
      }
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
    idRef.current = props.id;
    visibleRef.current = props.visible;
    readyRef.current = props.ready;
    hasPosterRef.current = Boolean(props.posterUrl);
  }, [props.id, props.visible, props.ready, props.posterUrl, videoIdentity]);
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
      bindContext(taroRef.current, props.id);
    }
  }, [props.id, bindContext]);
  useEffect(() => {
    const wasVisible = prevVisiblePropRef.current;
    prevVisiblePropRef.current = props.visible;
    if (!props.visible) {
      if (wasVisible) runContext('pause');
      return;
    }
    syncPlay();
  }, [props.visible, props.ready, videoIdentity, syncPlay, runContext]);
  useEffect(() => {
    setShowPoster(Boolean(props.posterUrl));
  }, [props.posterUrl, videoIdentity]);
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
    <View className='channel-video-wrap'>
      <ChannelVideo
        id={props.id}
        className='channel-video-player'
        itemId={video.itemId}
        itemIdType={video.itemIdType}
        loop
        objectFit='cover'
        onPosterLoad={onNodeReady}
        onMetadataLoad={onNodeReady}
        onPlay={(event) => { setShowPoster(false); console.log('ChannelVideo play', event.detail); }}
        onFirstFrame={() => setShowPoster(false)}
        onError={(event) => {
          if (props.posterUrl) setShowPoster(true);
          console.error('ChannelVideo error', event.detail);
        }}
      />
      {showPoster && props.posterUrl && (
        <Image className='channel-video-poster' src={props.posterUrl} mode='aspectFill' onClick={syncPlay} />
      )}
    </View>
  );
}
```

页面状态传递示例（初始 `visible` 为 `false`，由 `useDidShow` 进入前台后置为 `true` 避免预加载提前起播；即使子组件在接口返回或切 Tab 后才挂载，也传入当前值并保持已挂载播放器实例常驻）：

```tsx
import { useDidHide, useDidShow, useReady, useUnload } from '@tarojs/taro';
import { useState } from 'react';
import ChannelVideoDemo from './channel-video-demo';

export default function ChannelVideoPage() {
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  useReady(() => setReady(true));
  useDidShow(() => setVisible(true));
  useDidHide(() => setVisible(false));
  useUnload(() => setVisible(false));
  return <ChannelVideoDemo id='channel-video-main' visible={visible} ready={ready} />;
}
```

叠层需放在有明确尺寸的相对定位容器内，不依赖 Lynx 不支持的 pointer-events: none。自定义封面保留点击重试，其他主交互入口放在叠层之外：

```css
.channel-video-wrap { position: relative; width: 100%; height: 240px; }
.channel-video-player { width: 100%; height: 100%; }
.channel-video-poster { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
```

## 使用与验证

按官网文档确认子节点、布局要求和 Taro 属性名后写入 TSX。在真机触发事件：使用 `console.log` 输出 `event.detail`，错误事件使用 `console.error` 输出完整事件对象，并根据页面表现和控制台输出确认功能及样式。
