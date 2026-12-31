## PR 发布

在本项目中，用户说「PR 发布」或「发 PR 测试版」时，默认执行以下完整流程，目标是在抖音测试沙箱生成可扫码的真机预览。

1. 将本次改动提交并推送到本仓库的开发分支，创建或更新目标为 `main` 的 PR。已有对应 PR 时沿用原分支，草稿 PR 也可以触发构建。
2. 让 GitHub Actions 的 `PR build` 负责测试、编译和打包卡面与落地页。等待构建通过，再跟踪同一提交的 `Douyin preview`，确认沙箱同步、完整校验和预览码生成结果。默认不在本地重复打包或直接推送沙箱。
3. 返回 PR 链接、提交号和两次运行的链接。能解密时在当前对话展示预览码，否则提供加密预览包入口。分别报告构建、完整校验和出码状态，出码成功不代表校验通过或真机已验收。
4. 遇到失败时排查并在原 PR 修复、复跑。若工作流尚未启用、授权失效或沙箱有冲突，说明阻塞原因。不要强制覆盖沙箱，也不要在公开仓库或日志中暴露登录信息、解压密码或明文二维码。

**PR 发布只到测试预览为止。** 不自动合并 PR，不送审、不上线。正式发布仍由用户在本地手动操作。具体步骤见 [抖音沙箱预览](docs/douyin-preview.md)。

## Agent skills

### Issue tracker

需求和任务保存在 `.scratch/`，详见 [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md)。

### Triage labels

使用五个默认标签，详见 [docs/agents/triage-labels.md](docs/agents/triage-labels.md)。

### Domain docs

卡面和落地页共用一套术语表与决策记录，详见 [docs/agents/domain.md](docs/agents/domain.md)。
