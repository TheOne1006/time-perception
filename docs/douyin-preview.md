# 用 PR 调试时间感知

在本仓库建分支，向 `main` 提 PR。让 Gemini 在这个分支继续提交即可。草稿 PR 也会运行。只推独立分支、合并 PR 或推送标签都不会发布作品。

## 找到测试版本

1. 推送到 `main`、`feat/*` 或 `feature/*` 分支时，**Test gate**（`.github/workflows/test-gate.yml`）会自动在纯 Node 24 无浏览器环境下运行沙箱同步保护测试、双端 TypeScript 检查、双端 ESLint、Feed 卡片配置校验以及 `tests/` 下的全部单元测试，不触发抖音沙箱同步。
2. 在 PR 的 Checks 看 **PR build**（`.github/workflows/pr-build.yml`）。它拆分为两个串联阶段：先执行 **前置测试校验**（复用 `test-gate.yml`），全部通过后才会进入 **构建卡面与落地页**（编译双端产物、执行前后端路由一致性检查）并上传 `douyin-build-提交号`（保留 3 天）。
3. 在 [Actions → Douyin preview](https://github.com/TheOne1006/time-perception/actions/workflows/douyin-preview.yml) 找到同一提交号。只有 **PR build**（前置测试 + 构建）全部成功，且本仓库对应 PR 仍打开时，才会同步到抖音云端沙箱出预览码。首次启用需先把工作流合入 main。外部 fork 只构建。
3. 下载 **Artifacts** 中的 `preview-pr-编号-提交号`，解开外层 ZIP，再用支持 7z 的工具解开 `preview.7z`。用抖音扫描 `preview.png`。加密包保留 1 天，扫码有效期以平台为准。密码由配置测试环境的人保管，勿放入 PR 或日志。
4. 若预览生成但完整校验失败，工作流会标红。加密包中的 `preview.txt` 记录校验详情。修好后推新提交。需要刷新过期码时，在原 PR 上重新运行 **PR build**。

## 同步范围与限制

- GitHub 提供可下载的编译产物。抖音 CLI 使用同一提交的源码在平台沙箱中生成真机预览。只同步执行所需的目录和构建配置，清单见 [preview.mjs](../.github/preview.mjs)。新增顶层业务目录需同步更新清单。
- 所有 PR 共用一个测试沙箱，串行更新。一次仅调试一个 PR 最稳妥。关闭 PR 不会自动回滚。正式发布前，在本地核对目标提交、沙箱内容和版本，完成真机验收后再手动操作。
- 每次在临时目录拉取沙箱。若受管文件和 main、目标提交及上次同步记录均不匹配，先人工核对沙箱改动并带回 Git。禁止强制覆盖。沙箱中的 `github-preview.json` 仅用于识别上次同步内容。
- PR 构建没有抖音凭据。预览工作流只执行 main 上的脚本，直接读取已构建提交的 Git 文件，拒绝符号链接。不要给不可信的账号或自动化工具仓库写权限，尤其要审查对工作流和同步脚本的修改。
- 工作流没有送审、正式发布或撤回操作。CLI 登录可能拥有更广权限。不要在测试工作流中增加这些操作。

## 维护者配置

在 GitHub 的 Settings → Environments 中将 `douyin-preview` 的允许分支限定为 `main`。下列值仅放入这个环境。

| 类型 | 名称 | 用途 |
| --- | --- | --- |
| Variable | `DOUYIN_PROJECT_ID` | 绑定的测试项目 ID |
| Secret | `DOUYIN_CLI_CONFIG_B64` | 经授权的 CLI 登录配置，使用 Base64 传输并由 GitHub Secrets 加密保存 |
| Secret | `DOUYIN_QR_PASSWORD` | 7z 密码，使用至少 20 位随机字符 |

出现登录过期时，在受信任的本机重新授权抖音 CLI，再更新环境密钥。不要将登录信息输出到终端、提交 Git 或发送给代码助手。若平台要求升级 CLI，核对新版本后更新 [工作流](../.github/workflows/douyin-preview.yml) 中固定的版本并复测。
