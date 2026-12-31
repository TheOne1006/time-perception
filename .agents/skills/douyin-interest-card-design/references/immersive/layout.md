# Layout · 玩法结构

确定整屏构图后，按需要看对应的一行。先保住玩法中的关系和状态转移，视觉形式、排列方向、显示数量与尺寸由作品决定。没有匹配项时直接自定义。示例都只画局部内容，不包含画布、宿主、全局样式或落地页接线。

## 先按玩法分配空间

- **场景互动**：让可操作对象的状态变化传达反馈。提示靠近触发位置，避免挡住下一步操作。
- **密集交互**：根据最小可辨尺寸和有效热区安排对象数量与间距，在对应位置显示选中状态。短屏先收掉装饰和重复提示。
- **结果展示**：把结论与对应主体放在一起，延续前一状态的视觉线索。次要信息按需展开。

## 局部结构示例

| 参考 | 设计取舍 | 局部示例 |
| --- | --- | --- |
| 文字选项答题 | 题干或题图提供线索，点击文字作答。进度与题干分清层级，解析可替换选项，保留所选和正确答案的区别。新题重置选择，长解析不要挤掉推进操作。 | [结构](../../assets/immersive/layout/test-illustrated/example.tsx) · [样式](../../assets/immersive/layout/test-illustrated/example.css) |
| 图片选项答题 | 图片本身是选项。保证识别线索不被裁掉，标签不盖关键细节。作答后标出选中和正确项，避免提前泄露答案。按选项数量和可用宽度安排，满时切换批次。 | [结构](../../assets/immersive/layout/test-image/example.tsx) · [样式](../../assets/immersive/layout/test-image/example.css) |
| 趋势解读 | 用数值、单位、比较基准和变化量表达一个真实结论。区分零值与缺失，标清时间口径。点击指标或切换时间后同步更新依据及解读。 | [结构](../../assets/immersive/layout/trend/example.tsx) · [样式](../../assets/immersive/layout/trend/example.css) |
| 对比投票 | 对比对象身份和选择结果一一对应，视觉权重公平。点击后区分提交中、成功和失败，成功再更新票数，失败允许重试。依赖下方说明中的双主体对比和投票组件。 | [结构](../../assets/immersive/layout/vote-comparison/example.tsx) · [样式](../../assets/immersive/layout/vote-comparison/example.css) |
| 随机翻牌决策 | 先隐藏答案。单项模式选定后聚焦本轮结果，组合模式按类别保留已揭晓部分，完成后呈现组合。业务层负责随机和重置，重绘不重新抽取。可将牌面改为任何可识别的主题物件。 | [结构](../../assets/immersive/layout/random-flip-decision/example.tsx) · [样式](../../assets/immersive/layout/random-flip-decision/example.css) |
| 塔罗牌阵 | 按用途安排各牌位，揭晓前保留牌背。点击揭晓或回看单张，区分方向、关键词和解读。组合完成后按需要给整体反馈。过长解读分步呈现。仅在业务允许的娱乐创作场景中参考。 | [结构](../../assets/immersive/layout/tarot-spread/example.tsx) · [样式](../../assets/immersive/layout/tarot-spread/example.css) |

对比投票组合使用 [Comparison](../../assets/immersive/component/comparison/example.tsx) 和 [Vote](../../assets/immersive/component/vote/example.tsx)。牌阵有可选的[深色牌背](../../assets/layout/tarot-spread/tarot-card-back.png)和[浅色牌背](../../assets/layout/tarot-spread/tarot-card-back-light.png)，经工程资源流程映射后使用。

## 接入时

- 示例以传入的数据、回调和状态为准。父级实现选择、切题、动作反馈、失败处理和重置。只读所需片段，不照搬示例 class、数量、比例或色值。样式中的变量由作品定义，见[组件参考](component.md)。
- 放回实际场景后，按[安全区](canvas.md)检查所有关键选项、结果和动作。不要将这组参考当成整张作品。卡面由实现侧处理真实入口、渲染标记及平台能力。
