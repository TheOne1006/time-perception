# Component · 局部交互参考

外观按当前作品重新设计。只读取需要的字段与反馈。例子由父级传入状态，点击后必须更新真实内容或展示反馈，纯展示项不暗示可交互。布局尺寸均为局部示意，按可见内容和热区适配。卡面遵循[画布要求](canvas.md)，不为组件增加统一外壳。

| 参考 | 设计取舍 | 局部示例 |
| --- | --- | --- |
| 商品列表 | 名称、图片和价格。仅在目标业务允许时使用，附加信息服从当前决策。 | [结构](../../assets/immersive/component/product-list/example.tsx) · [样式](../../assets/immersive/component/product-list/example.css) |
| 内容列表 | 用标题和封面帮助辨认，按需显示作者与摘要。区分当前选项和可操作提示。 | [结构](../../assets/immersive/component/content-list/example.tsx) · [样式](../../assets/immersive/component/content-list/example.css) |
| 地点列表 | 地点名称与地址优先，距离、评分使用真实数据，长地址允许换行。 | [结构](../../assets/immersive/component/place-list/example.tsx) · [样式](../../assets/immersive/component/place-list/example.css) |
| 指标 | 数字与单位成组，突出决定本轮结果的读数，方向、单位与评级从属。缺少趋势数据时不绘制假曲线。 | [结构](../../assets/immersive/component/metrics/example.tsx) · [样式](../../assets/immersive/component/metrics/example.css) |
| 标签 | 表达不可替代的状态、分类或轻量动作。静态标签不暗示可点。有动作时扩大有效热区。 | [结构](../../assets/immersive/component/tag/example.tsx) · [样式](../../assets/immersive/component/tag/example.css) |
| 标签栏 | 切换同一内容区的分类。选择态可辨且内容同步，不模拟抖音导航。 | [结构](../../assets/immersive/component/tab-bar/example.tsx) · [样式](../../assets/immersive/component/tab-bar/example.css) |
| 按钮 | 用短动词，尺寸见[作品规则](rules.md)。连续点按时保持目标位置稳定。玩法按钮与详情入口分主次，不并排争抢焦点。提交中防重复触发，禁用态仍可辨。 | [结构](../../assets/immersive/component/button/example.tsx) · [样式](../../assets/immersive/component/button/example.css) |
| 双主体对比 | 名称和对象匹配，比例协调。分隔可以是空间、图形或文案，按实际语境决定。 | [结构](../../assets/immersive/component/comparison/example.tsx) · [样式](../../assets/immersive/component/comparison/example.css) |
| 投票区 | 选项与主体映射稳定。提交后显示选中状态，票数和比例只在具备真实数据时展示。 | [结构](../../assets/immersive/component/vote/example.tsx) · [样式](../../assets/immersive/component/vote/example.css) |
| 时间线 | 事件按顺序成组，突出当前阶段。信息多时按步骤展开，减少不必要的节点。 | [结构](../../assets/immersive/component/timeline/example.tsx) · [样式](../../assets/immersive/component/timeline/example.css) |

## 样式依赖

按使用的示例提供相应变量或替换为当前主题值。下列组合仅用于缺省预览，可按[基础质量](../shared/system.md)改变。工程只在允许的入口声明全局变量，局部复用不另加根样式。

| 文字与表面 | 浅色预览示意 |
| --- | --- |
| `--text-primary` / `--text-secondary` | #161823 / #525667，放在白色背景 |
| `--item-text` / `--item-bg` | #161823 / #EFF1F5 |
| `--item-selected-text` / `--item-selected-bg` | #FFFFFF / #263D70 |
| `--cta-fg` / `--cta-bg` | #FFFFFF / #161823 |

放到图片或深色背景上时重新检查实际组合。图标示例接受已映射的位图，图标源文件不直接用于 OpenCard。布局片段、公开属性和 CSS 均可裁剪，不把示例中可选的业务能力当成平台授权。
