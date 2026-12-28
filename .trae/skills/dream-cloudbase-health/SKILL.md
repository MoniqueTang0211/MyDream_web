---
name: dream-cloudbase-health
description: Probe this repo's live CloudBase state and run the diagnose-fix-test-package-deploy-verify workflow for the Dream Archive site. Use for online comment/like failures, cloud function or collection checks, and deployment verification.
---

# 梦境档案馆 CloudBase 线上探测与发布工作流

用于「梦境档案馆」（React + Vite + CloudBase）线上问题的自动探测、定位、修复、打包、部署与复验。

## 固定事实

- 项目根目录：包含 `.env` 的仓库根；CloudBase 环境 ID 从 `.env` 的 `VITE_CLOUDBASE_ENV_ID` 读取（当前为 `cloud1-d6g6a1w7re591ebba`）。
- 云函数：`moderatePublish`（入口 `index.main`，Node 16.13），源码 `cloudfunctions/moderatePublish/index.js`，上传包 `cloudfunctions/moderatePublish.zip`。
- 数据集合：`posts`、`likes`、`comments`、`notifications`（客户端不可写，云函数管理端读写；`notifications` 权限应为 ADMINONLY）。
- 线上站点：Site ID `37rbc7niwfsdv97mro1`，URL `https://37rbc7niwfsdv97mro1.traesite.cn`（部署时先用 `sites get` 校验，不新建站点）。

## 第一步：自动探测（默认只读）

运行：

```powershell
node .trae/skills/dream-cloudbase-health/scripts/probe.mjs
```

需要机器可读结果时加 `--json`。脚本只做匿名登录与只读调用（`listPosts`、`listComments`、`getNotifications`），不会写入或删除线上数据。退出码 0 表示健康，1 表示发现异常或探测失败。

读取探测报告并对照：

| 现象 | 含义与下一步 |
| --- | --- |
| `checks.listPosts.version` 为 null | 线上不是带版本标记的新版云函数，先上传最新 zip |
| `checks.listPosts.ok` 为 false | 云函数不可用或安全规则未放行，检查云函数状态与 invoke 规则 |
| `checks.notifications.degraded === true` | 云函数已降级，点赞评论可用但 `notifications` 集合读写异常；到控制台确认集合名全小写复数且权限 ADMINONLY |
| `checks.notifications.ok` 为 false | 线上很可能是旧版云函数，通知异常会拖垮跨账号点赞/评论，立即上传最新 zip |
| `checks.notifications.degraded === null` | 线上不是最新版，上传最新 zip 后复测 |
| `local.zipStale === true` | 本地 zip 落后于源码，先重新打包 |
| `checks.anonymousLogin.ok` 为 false | 匿名登录失败，检查环境 ID、匿名登录开关与安全规则 |

典型故障特征：作者本人评论自己的帖子成功，其他账号评论/点赞提示「操作失败，请稍后再试」，但评论实际已写入 `comments` 且 `commentCount` 已增加。原因是旧版云函数在跨账号时写 `notifications` 抛错并拖垮主流程；上传新版即可，通知失败已降级为仅记录日志。

## 第二步：修复后本地验证与打包

1. 检查云函数语法：`node --check cloudfunctions/moderatePublish/index.js`
2. 运行测试：`npm.cmd test`（期望全部通过）
3. 构建前端：`npm.cmd run build`
4. 重新打包云函数（会校验语法、覆盖旧 zip、列出包内文件）：

```powershell
powershell -ExecutionPolicy Bypass -File .trae/skills/dream-cloudbase-health/scripts/package-function.ps1
```

5. 再运行一次 `probe.mjs`，确认 `local.zipStale` 为 false。

## 第三步：发布

- **云函数**：除非当前会话已确认有可用的 CloudBase MCP 或 CLI 登录态，否则让用户在 CloudBase 控制台 → 云函数 → `moderatePublish` → 函数代码 → 上传 `cloudfunctions/moderatePublish.zip` 覆盖部署。不要删除函数，不改环境变量与权限。若用户已完成上传，再运行 `probe.mjs` 确认 `version` 出现且 `degraded` 为 false。
- **前端**：使用 `trae-remote-official:deployment:deployment` 技能，复用站点 `37rbc7niwfsdv97mro1`，不新建站点。先 `sites get` 校验；将 `dist` 复制到临时目录的 `public/` 并写 `execution-config.json` 为 `{}`；`deployments create` 带 `--site-id`、`--type static-web`、`--source-dir`、`--execution-config`、`--title`、`--description`，并按部署技能的内容分类规则传入 `--app-tags`；用 `deployments wait` 等到终态；成功后按技能要求调用一次部署卡片。

## 第四步：复验与收尾

1. 重新运行 `probe.mjs`，确认 `healthy: true`。
2. 清理临时探测脚本、临时部署目录，不留在项目里。
3. 不要自动 `git commit`，除非用户明确要求。
4. 向用户说明：需要硬刷新页面；云函数 zip 是否已上传；`notifications` 集合状态；如仍有异常，把云函数日志中 `[moderatePublish] ... failed:` 的具体错误发来。
