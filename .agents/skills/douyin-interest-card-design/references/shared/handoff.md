# 设计交接检查（共用）

本页负责 `DESIGN.md` 到实现侧的通用交接与校验机制，不替代素材读图、功能测试或截图审美判断。各形态的完整 `DESIGN.md` 模板与专属字段见：
- 沉浸式作品（`CardRenderMode=1`，新建默认）：[immersive/guide.md](../immersive/guide.md)
- 存量普通动态卡（`CardRenderMode=0/缺省`）：[classic/guide.md](../classic/guide.md)

## 先完成设计，再交接实现

1. 按 [visual-assets.md](visual-assets.md) 确定主体表达。默认 `image`；只有其封闭无图条件适用时选择 `native`，依据必须来自任务内容或用户要求，不能来自“布局简单”“已有背景”。
2. 图片方案先完成必要主体的生产/复用、读图和工程资源映射。`DESIGN.md` 正文记录素材计划，契约只引用已观察的必要主体；背景、图标、点缀不能代替主体。素材暂不可用时如实保留待生产，不能先宣称完成。
3. 在 `DESIGN.md` 文末加入唯一的 `## 视觉交接契约`，其下用一个标准 `json` 围栏写对象。正文、契约和实际资源必须一致，不另外维护第二份设计稿。

| 通用字段 | 内容 |
| --- | --- |
| `surface` | `OpenCard`、`MicroApp` 或 `both`，与任务一致 |
| `templateType` | 固定 `5`（动态兴趣卡；省略按 `5` 兼容旧稿） |
| `cardRenderMode` | `1`（全屏沉浸式作品，新建默认）或 `0`（存量普通卡；省略按 `0` 兼容旧稿） |
| `cardType` | 可选，`post` 或 `interest`；沉浸式作品固定 `post` |
| `mode` | `image` 或 `native` |
| `nativeReason` | `image` 时为 `null`；`native` 时仅可为 `user-no-image`、`numeric-data`、`semantic-geometry`、`text-task` |
| `basis` | 任务内容如何满足该表达方式；`text-task` 仅文本编辑/阅读/转换本身 |
| `visualFocus` | 从题材和核心玩法确定的唯一可见视觉重点，写清卡面构图如何呈现、落地页如何延续 |
| `assets` | 数组，每项含唯一 `id`、`role`（`subject`/`scene`）、`status`（`ready`）、`resourceFile`（项目内已存在文件）、`observation`（实际读图结论）。`native` 无需主体素材时可为空 |
| `states` | 每项写 `surface`、`state`、`focalContent`、`assetIds`，图片模式的每态须引用已就绪的素材 ID。OpenCard 覆盖 `initial` / `result`；MicroApp 至少覆盖 `result`（无结果转换时为首屏）。`cardRenderMode=1` 使用 `safeAreaContent` / `fullBleed`；`cardRenderMode=0` 或省略使用 `small` / `larger` |

新建沉浸式卡面显式写 `templateType: 5`、`cardRenderMode: 1` 和 `cardType: "post"`，避免缺省时误走普通卡校验。按[沉浸式模板](../immersive/guide.md)写 `immersive.safeArea` 和 `immersive.detailButton`。沉浸式每个 OpenCard 状态用 `protection` 说明框架与关键热区的关系，交互态成对写 `action` 和 `feedback`，至少一态说明实际操作。自动推进或终态可省略这对字段。旧稿未使用这三个扩展字段时仍兼容。

4. 执行 `python3 <本 skill 实际目录>/scripts/check-design.py <DESIGN.md 实际路径>`，必须修正到返回 `ok: true` 再进入业务 UI 编码。脚本只核对结构、素材引用与交接完整性；通过后仍须实际读图，核对正文与契约无自相矛盾。
5. 交接前最后回读 `DESIGN.md` 正文：素材状态和资源位置必须是最终决定，不并存待生产与 `ready`、无图与 `image` 两套方案；未运行的实测结果一律标明「待验证」。

## 仅落地页（`Surface=MicroApp`）简版模板

独立落地页无需读取卡片目录，按[入口](../../SKILL.md)确定设计稿位置，附 `## 视觉交接契约`：

```text
Surface: MicroApp
任务与核心交互：
视觉方向与参考依据：一句话目标、须保留的识别特征与可适配部分
唯一可见视觉重点：
设计取舍：视觉主角、阅读顺序、图文组合、留白/疏密
素材计划：ID | 用途/消费页面 | 来源/生产方式 | 显示尺寸/相对比例 | 透明/朝向/锚点 | 状态 | 资源映射位置
代表素材与全套检查：
MicroApp：风格、页面结构、色彩、字体角色、状态与导航、首屏背景与导航避让区关系
验收交接：功能/几何与视觉检查项；尚未运行写待验证
```
