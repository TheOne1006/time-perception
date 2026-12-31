# 沉浸式作品实现规范（`TemplateType=5` · `CardRenderMode=1` · `cardType=post`）

仅适用于 `feed/feed-card.json` 中 **`TemplateType=5` 且 `CardRenderMode=1`** 的**长图文全屏沉浸式作品**（新建默认，`cardType=post`，不支持常规 Feed 沉浸卡、平台主按钮与卡片全屏态切换）。存量普通动态卡（`CardRenderMode=0` 或缺省）仍按 `feed-card-shell.md` 执行；视觉构图、可点击信号与亮色 scrim 以 `DESIGN.md`（`douyin-interest-card-design`）为准。

## 1. Schema 与配置约束

- `TemplateType=5`、`CardRenderMode=1`、`TemplateStyleType=6`、`DataFetchMode="dynamic"`，`config/card-routing.json` 固定 `cardType: "post"`。
- Schema 使用 `feed/immersive-card-schema.json`（模板：`${SKILL_DIR}/templates/taro/feed/immersive-card-schema.json`），保留字段：`AppID`、`CardAppID`、`TemplateType: 5`、`CardRenderMode: 1`、`TemplateStyleType: 6`、`DataFetchMode: "dynamic"`、`PrimaryColor`（必填 `#RRGGBB` 落地页页面主题色，供落地页滚动时填充顶部导航色，直接按落地页主题色填写，无需走普通卡背景图算色逻辑）、`BgMusicUrl`、`Button`（2～6 字协议保留字段）、`ContentInfoList`（1 项 `{ PageIndex, PageURL }`）；不写入 `CardBackgroundUrl`、`RecommendReasonPrefix`、`RecommendReasonSuffix`、`CustomDetailEntryButton` 或 `BgmConfig`。
- 校验失败直接报错停止，不得降级为普通卡（删掉 `CardRenderMode` 或改为 `0`）绕过。

## 2. 全屏容器与安全区

- 根容器使用 `100% × 100%` 承接宿主视口（不用 `100vh`，不引入页面滚动）；若 `opencard` lint 要求 `.widget-root`，保留该根节点壳层并改为全屏铺满。
- 统一使用模板的 [useImmersiveSafeArea](../../templates/fragments/opencard/src/hooks/useImmersiveSafeArea.ts)。存量升级时同步 Hook，参考 [沉浸式入口](../../templates/fragments/opencard/install-assets/immersive/index.tsx) 就地接入，安全区只扣一次，不计入容器外的 TabBar。
- `useImmersiveSafeArea()` 底层接入 `@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard` 的 **`useCardSafeArea(callback)`**（执行时立即同步回调一次，后续在 `onCardSafeAreaChange` 事件触发时更新，内部已通过 `taro.canIUse('getCardSafeAreaSync')` 兼容旧客户端与 H5 兜底）；禁止在业务代码中手写 `taro.getSystemInfoSync()` 拼接固定偏移或绕过 SDK 直调 `tt.getCardSafeAreaSync`。如需直接消费原始安全区数据结构（如 Canvas 热区计算），可直接调用 `useCardSafeArea(callback)`：

```ts
type CardSafeAreaRect = {
  left: number; top: number; right: number; bottom: number; width: number; height: number;
};
type CardSafeArea = {
  width: number;                                           // 卡片逻辑宽
  height: number;                                          // 卡片逻辑高
  safeArea: CardSafeAreaRect;                              // 外层可用区（right/bottom 为边界坐标，非边距）
  avoidAreas: Array<CardSafeAreaRect & { type?: string }>; // 局部遮挡区（如 actionBar、exitButton）
  hasAvoidAreas: boolean;                                  // avoidAreas.length > 0
  source: 'host' | 'fallback';                             // host=宿主实测，fallback=兜底估算
};
// useCardSafeArea 回调参数为 CardSafeArea | null（null 表示安全区暂不可用）
```

- **按布局方式避让**：背景、场景和装饰可全屏延展。
  - 普通流式布局：仅在内容层设置上下 padding（`top + 12`、`bottom`，单位 px），左右间距由设计决定。
  - Canvas、游戏引擎或自由定位布局：画布或场景层铺满根容器，不套用内容层 padding。将安全区与避让区域从卡片坐标转换到场景坐标，在内部调整关键信息、玩法目标及其点击热区。
- 右侧操作栏只需避让主要交互按钮和玩法目标的热区。按卡片坐标调用 `rightFor(yStart, yEnd)` 获取该高度范围距右边缘的最小安全距离，和设计右边距取较大值，不叠加。仅跨整个可用高度的交互区使用 `right`，不要给整页加右边距。Canvas 可用 `avoidAreas` 检查完整热区。安全区变化后重新布局；`ready` 为 false 时暂停交互，保留画面。

- **全屏自适应**：按容器实际可用宽高调整布局。以单一交互主体为核心时，优先让主体区域弹性占据剩余空间，随空间调整主体大小和位置，让即时反馈和后续操作靠近主体。短屏优先收紧间距、重排内容，避免将紧凑布局套用到长屏。各状态下，必要内容和操作热区须完整可见、互不遮挡。

## 3. 交互边界与自绘入口

- **仅允许 `onClick` / `onTap`（单击 / 双击 / 连击）**：禁止拖拽、滑动、长按、滚轮、touch/pointer move、`Swiper` 拖动、`scrollX`/`scrollY`、`overflow: auto/scroll` 等接管宿主手势的实现；复杂交互交由落地页承接。
- **禁止系统级弹窗 / toast / tips**：Feed 容器内不调用 `showModal`、`showToast`、`showActionSheet` 等系统弹窗或提示 API（运行期已禁用），卡内反馈统一走原位切换或固定槽位。
- **卡内自绘落地页入口（不强制首屏常驻，支持纯卡面）**（`CardRenderMode=1` 下平台不渲染底部主按钮）：有落地页时，可按玩法在首屏或完成一局/结算态于 `useImmersiveSafeArea()` 安全区内自绘唯一跳转 Button（命中区 ≥ `44×44`、避开右侧 5 图标），新建和续改均按下方「沉浸式卡片跳转」实现；**纯卡面不渲染跳转 Button**，保留可构建、可预览的空白落地页代码及有效页面路径。

### 沉浸式卡片跳转

`TemplateType=5` 且 `CardRenderMode=1` 时，`opencard/src` 只能使用 `@tarojs/components` 的 `Button` 进入小程序。lint 采用白名单语法门禁（Fail-Closed）：

- **禁止 API 跳转与反射**：禁止导入、调用、传递或解构 `tt` / `Taro` / `taro` / SDK 的 `navigateToMiniProgram` 和 `navigateToMiniProgramWithOpenCardPageState`；同时禁止对运行时对象（`tt`/`Taro`/`taro` 及其 ref/别名）做动态下标访问（`taro[key]`）、计算属性解构，以及 `eval` / `new Function` / `Reflect.get` / `Reflect.apply`。移除旧跳转调用及其 `preloadMiniApp` 逻辑，不做 API 回退。
- **全卡源码最多声明 1 个跳转 Button**：`opencard/src` 中字面量 `openType="navigateToMiniProgram"` 最多出现 1 处（含 `if/else`、三元等互斥分支）。不同状态（初始态 / 结果态 / 不同选项）共用这 1 个按钮，仅通过 state 动态更新 `data-path`、文案、`disabled` 或条件显隐。普通交互按钮、视频按钮（`openType="navigateToVideoView"`）和 `feed-card.json` 中的协议文案字段 `Button` 不计入。
- **必须直接写在页面入口组件顶层 `return` 的原生容器内**：该唯一 `<Button openType="navigateToMiniProgram">` 必须直接位于已注册页面默认导出组件（如 `pages/index/index.tsx`）的 `return` JSX 树中（外层可正常嵌套 `<View>` 和 `{ready && <Button ... />}` 显隐判断）。**禁止**封装进子组件、同文件辅助组件、局部渲染函数、`useMemo` 回调、循环/迭代（`.map` / `for`），**禁止**赋给中间 JSX 变量或作为 props / children 传入自定义组件。
- **跳转 Button 必须显式静态声明**：`openType="navigateToMiniProgram"` 只能直接用于 `@tarojs/components` 的 `Button` 并使用静态字符串字面量；禁止动态计算跳转 `openType`（如 `openType={cond ? 'navigateToMiniProgram' : undefined}`）、禁止通过 `{...props}` 展开或业务组件透传跳转能力、禁止用 `createElement` / `cloneElement` 构造跳转按钮。普通交互按钮与 `openType="navigateToVideoView"` 等非跳转按钮不受数量、位置或属性展开限制。

唯一推荐写法（直接写在页面入口组件顶层 `return` 中，复用页面已有的 `useCardTaro` 回调；将 `data-path` 替换为落地页工程已注册页面，动态 query 值须编码）：

```tsx
import { useState } from 'react'
import { Button, View } from '@tarojs/components'
import { useCardTaro } from '@tarojs/taro'
import {
  resolveNavigateMiniProgramEnvType,
  type NavigateMiniProgramEnvType,
} from '@open-dy/vibecoding-sdk-opencard/interest-card/runtime/opencard'

export default function Index() {
  const [envVersion, setEnvVersion] = useState<NavigateMiniProgramEnvType>()
  const [targetPath, setTargetPath] = useState('pages/index/index')
  const [ctaLabel, setCtaLabel] = useState('立即体验')

  useCardTaro((taro) => {
    setEnvVersion(resolveNavigateMiniProgramEnvType(taro))
  })

  return (
    <View className="widget-root" __lynx_timing_flag="__lynx_timing_actual_fmp">
      <View className="immersive-footer">
        <Button
          openType="navigateToMiniProgram"
          disabled={!envVersion}
          data-app-id={APP_ID}
          data-path={targetPath}
          data-env-version={envVersion}
        >
          {ctaLabel}
        </Button>
      </View>
    </View>
  )
}
```

用户在卡面留下选择、答案、进度或结果时，落地页要接着展示，按 `${SKILL_DIR}/references/microapp/microapp.md` 的「承接卡面状态」实现：开放域把状态写进 `data-path` 的 query，随状态更新；封闭域的 query 会被丢弃，改用[跳转前回调](state-sync.md)。

- **作品态配套**：落地页禁止底部 TabBar 及弹起底部面板，必填 `BgMusicUrl`，交付前按 `cardType=post` 生成 9:16 作品封面。

## 4. 音频、动画与校验

- 背景音乐仅配 `BgMusicUrl` 由宿主播放，卡内不自建 `<audio>`；首帧不阻塞于非必要音频/动画；进落地页、切页、隐藏或卸载时停止卡内音频与逐帧动画，返回后幂等恢复。
- 写完 `feed/feed-card.json` 后运行 `pnpm validate-feed-card`；预览按 `preview_scene=post&card_render_mode=1` 在 `375×812` 与 `375×667` 两档全屏下验收初始态与最满展开态，有落地页时再用 `follow` 验证自绘入口。
