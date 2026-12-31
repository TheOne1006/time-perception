# 任务分诊标签

技能提到某个角色时，将对应字符串写入任务顶部的 `Status:` 行，例如 `Status: ready-for-agent`。

| 技能角色 | 本项目标签 | 含义 |
| --- | --- | --- |
| `needs-triage` | `needs-triage` | 待评估 |
| `needs-info` | `needs-info` | 等待补充信息 |
| `ready-for-agent` | `ready-for-agent` | 需求已明确，可交给 AI 实现 |
| `ready-for-human` | `ready-for-human` | 需要人工实现 |
| `wontfix` | `wontfix` | 决定不处理 |

如需改名，调整“本项目标签”一列。`claimed` 和 `resolved` 用于记录[任务进度](issue-tracker.md)，与分诊标签分开理解。
