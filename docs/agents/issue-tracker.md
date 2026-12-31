# 本地 Markdown 任务管理

每个功能在项目根目录下独占一个 `.scratch/<feature-slug>/` 目录。首次写入时创建。例如 `.scratch/time-challenge/`。

- 需求规格写入 `spec.md`。实现任务按依赖顺序写入 `issues/01-<slug>.md`、`issues/02-<slug>.md`，一项一个文件。每项写清可验收的行为和前置任务。
- 文件顶部用 `Status:` 记录[分诊标签](triage-labels.md)，讨论按时间追加到文末的 `## Comments` 下。验收通过后用 `Status: resolved` 记录完成，并附验证结果。
- 技能要求发布时，在对应目录创建文件。要求读取任务时，按路径或功能内编号打开任务和对应规格。若编号重名，先确认是哪个功能。

## 使用 wayfinder 探索问题

在 `.scratch/<effort>/map.md` 中保留 `## Notes`、`## Decisions so far` 和 `## Fog`。每个问题单独放在 `issues/NN-<slug>.md`，从 `01` 开始。

1. 正文写问题，顶部用 `Type:` 标明 `research`、`prototype`、`grilling` 或 `task`。有依赖时写 `Blocked by: 01, 02`。
2. 前置任务全部为 `resolved` 后才算解除阻塞。从尚未完成、没有阻塞、无人认领的问题中选编号最小的一个，先写入 `Status: claimed` 并保存。
3. 把答案追加到 `## Answer`，更新为 `Status: resolved`，在地图的 `## Decisions so far` 追加摘要和文件链接。
