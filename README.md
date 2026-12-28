# 梦境档案馆 · Dream Archive

一个把梦记下来、慢慢看的地方。Web 端 React 单页应用，本地优先：不登录时数据只留在浏览器，登录后同步到自己的 CloudBase 账号。

---

# 中文

## 1. 项目简介与理念

「梦境档案馆」由同名微信小程序迁移为独立 Web 产品（迁移取舍见 [docs/01-迁移决策.md](docs/01-迁移决策.md)）。它不是小程序的像素级复刻，而是按桌面浏览器重新设计的独立站点，同时保留移动端单手可用的布局。

几条贯穿全站的原则：

- **梦不被当作预测。** 解读是描述式的「常常关联……」，不做断言、不做诊断，不使用占卜、算命、运势一类表述（见 [src/config/compliance.ts](src/config/compliance.ts)）。
- **先照顾人，再解释梦。** 内容命中自伤相关词时，不生成解读，改为关怀提示（`CARE_WORDS` / `CARE_MESSAGE`）。
- **本地优先，静默降级。** 游客模式下数据只写浏览器；云端未配置、断网、浏览器能力缺失时一律降级，不白屏、不阻塞渲染。
- **能力统一出口。** 页面不直接调用 `navigator.*` / `localStorage`，统一走 [src/platform/](src/platform) 与 [src/adapters/local.adapter.ts](src/adapters/local.adapter.ts)。

## 2. 主要功能

首页 `/` 汇总最近梦境、关键词统计（本周 / 本月 / 全部，按意境 / 物品 / 人分类）、醒来计划摘要与工具栏；首次进入有 Splash 与分步导览。

### 记录 / 档案 / 解读
- `/dream-record` 记录梦境：标题、内容、5 种情绪（平静 / 喜悦 / 困惑 / 焦虑 / 恐惧），支持新建、编辑（`?id=`）与续梦（`?continueFrom=`），输入停顿 400ms 自动存草稿，可挽回未保存内容。
- 保存时由 [src/services/insight.service.ts](src/services/insight.service.ts) 生成解读：本地象征词典（[src/knowledge/dream-symbols.ts](src/knowledge/dream-symbols.ts)，222 条象征 + 别名）抽取关键词，映射主题与意象，拼出解读与收尾语，**不调用任何模型与网络**。
- `/dream-result` 回看：正文、情绪、关键词、主题与意象、解读；侧栏是「梦主题」时间线，可点任一段跳到当时的梦，也能从这里进入梦境卡或发布到广场。
- `/archive` 梦境档案：按主题分组展示，支持 `?keyword=` 关键词筛选，无相关结果时给出回到记录的入口。

### 塔罗
- `/tarot` 单张（此刻）与三张（看见 / 需要 / 可以尝试）两种牌阵，可选「这次想聊」的问法主题；牌库为 22 张大阿卡纳（[src/knowledge/tarot-cards.ts](src/knowledge/tarot-cards.ts)）。
- 逆位已启用（`tarotReversed = true`），结果页有倒转样式与「逆位」角标；牌义与问法视角分表维护，避免事实层被问法污染。
- `/tarot-result` 展示分层解读，抽牌记录落库上限 100 条。
- 牌面图默认用随包资源 `public/tarot/*.webp`，可用 `VITE_TAROT_IMAGE_BASE` 指向 CDN；`tarotImageEnabled = false` 或图片加载失败时回退字符符号。

### 梦境卡
- `/dream-card` 三个模板（夜海 / 云端 / 森林），全部用 Canvas 绘制（[src/utils/dream-card-canvas.ts](src/utils/dream-card-canvas.ts)），画布固定 1080 × 1440，点「保存梦境卡」导出 PNG 下载。
- 配色与母题配置集中在 [src/services/card.service.ts](src/services/card.service.ts)，`assets` 当前为空数组（无位图素材）。
- 每日配额 3 张（`dreamCardDailyQuota`），由 [src/services/quota.service.ts](src/services/quota.service.ts) 在前端本地校验并记录当日用量。
- 页面保留「AI 意象生成 · 即将上线」提示位，尚未接入。

### 助眠
- `/sleep` 提供 10 种环境声（白噪音、粉红噪音、棕噪音、细雨、远雷、海浪、热带雨林、山涧溪流、篝火、夏夜虫鸣），由 [src/platform/sleepAudio.ts](src/platform/sleepAudio.ts) 用 Web Audio **实时合成**，不加载任何音频文件。
- 支持音量、睡眠定时（15 / 30 / 60 分钟或不限），定时结束前 10 秒音量淡出；浏览器不支持 Web Audio 时按钮禁用并给出说明。

### 醒来计划
- `/alarm` 最多保存 10 条计划，每条含名称、就寝时间、期望起床时间、重复日与启用开关，可编辑、暂停、删除。
- **网页不会按时响铃**，也不申请通知权限：它只记录时间，并在早上打开应用时用问候语提醒你记梦（`WAKE_GREETINGS`）。首页与闹钟页均展示「下一次计划醒来」。

### 广场
- `/square` 当前为 **live 模式**（`squareMode = 'live'`）：读取公开投影集合 `posts`，游客可直接浏览。
- 发布入口在梦境回看页；发布前做双重审核——前端 [src/services/moderation.service.ts](src/services/moderation.service.ts) 即时拦截 + 云函数 `moderatePublish` 权威审核，通过后只允许云函数写入 `posts`。私有 `dreams` 与公开 `posts` 物理隔离。
- 登录后可点赞、评论、查看消息通知（云函数按调用上下文识别身份，评论前后端双重审核，单条评论上限 200 字）。
- 切回 `'readonly'` 时使用 [src/data/square-samples.ts](src/data/square-samples.ts) 的虚构示例，并隐藏点赞 / 评论 / 消息入口。

### 账号与备份
- `/profile` 支持邮箱验证码登录、邮箱 + 密码登录、注册（8–32 位含字母与数字）、为已有账号设置密码；昵称最多 12 字符，30 天内最多修改 2 次。
- 登录后：`claimGuestData()` 先把游客数据复制到 `${userId}::` 命名空间，随后 [src/services/sync.service.ts](src/services/sync.service.ts) 拉取云端快照、按 `updatedAt` 新者优先合并、回写本机并回传；保存与删除时做单条增量同步。未登录或云端未配置时同步静默跳过。
- 手动备份在「我的」页：上传本机数据（按 id 覆盖）与从云端恢复（覆盖本机）。
- `/privacy` 说明保存了什么、没做什么，并提供「清除本机数据」。
- 本地存储键：`dreams`、`dreamThemes`、`dreamDrafts`、`tarotReadings`、`dreamCardQuota`、`userProfile`、`alarms`（旧键 `alarm` 仅用于迁移）。上限：梦境 500、主题 200、抽牌记录 100、醒来计划 10。

## 3. 技术栈

| 项 | 选择 |
| --- | --- |
| 构建 | Vite 6 |
| 视图 | React 19.1 + TypeScript 5.8（`strict`） |
| 路由 | react-router-dom 7，`createBrowserRouter`，首页同步加载、其余 11 页 `React.lazy` 拆包 |
| 状态与数据 | 无全局状态库；`services/` + `adapters/local.adapter.ts` |
| 样式 | CSS 变量（`src/styles/tokens.css`）+ 页面私有 CSS，不引入 UI 库与 Tailwind |
| 云端 | `@cloudbase/js-sdk` 2.27（登录 + 数据库 + 云函数） |
| 云函数 | Node.js，`@cloudbase/node-sdk`（`cloudfunctions/moderatePublish`） |
| 测试 | Vitest 3 + jsdom，9 个测试文件 / 57 个用例 |
| 规范 | ESLint 9（flat config）+ Prettier 3 |

路径别名 `@` → `src`（`vite.config.ts`、`vitest.config.ts`、`tsconfig.app.json`）。

## 4. 目录结构

```
MyDreamWeb_React/
├─ index.html                 入口 HTML（标题「梦境档案馆」）
├─ public/
│  ├─ brand/                  logo、mark（站点图标）
│  └─ tarot/                  22 张大阿卡纳 WebP + LICENSE.md
├─ cloudfunctions/
│  └─ moderatePublish/        广场云函数：发布审核、列表、点赞、评论、通知
├─ docs/
│  ├─ 01-迁移决策.md           小程序 → Web 的技术取舍与验收
│  └─ 02-素材台账.md           素材来源与许可登记（部分条目落后于现状，见 §8）
├─ start-dev.bat              启动开发服务器（可传端口）
├─ start-all.bat              启动并自动打开浏览器
├─ stop-all.bat               停止开发服务器
└─ src/
   ├─ main.tsx                启动：Splash → 恢复登录态 → 渲染路由
   ├─ router.tsx              12 条路由 + 未知路径重定向
   ├─ pages/                  按路由拆分的页面（home / tarot / tarot-result / alarm /
   │                          dream-card / dream-record / dream-result / archive /
   │                          square / sleep / profile / privacy）
   ├─ components/             Page、Button、Modal、Toast、Splash、Tour、ErrorBoundary
   ├─ services/               领域服务层（dream、insight、tarot、card、quota、alarm、
   │                          square、moderation、profile、auth、sync、backup、data、ai）
   ├─ adapters/               local.adapter（唯一 localStorage 出口）、cloud.adapter、
   │                          session（当前 userId）
   ├─ knowledge/              本地知识库：dream-symbols、keyword-dict、tarot-cards、
   │                          tarot-topics、tarot-angles、tarot-images
   ├─ platform/               浏览器能力出口：copyText、download、share、exportIcs、
   │                          useWakeLock、vibrate、sleepAudio
   ├─ config/                 features（功能开关）、alarm、sleep-sounds、copy、
   │                          compliance（词表与声明）、tour
   ├─ utils/                  keyword、date、alarm、dream-card-canvas
   ├─ data/                   广场只读示例
   └─ styles/                 reset / base / tokens / index
```

## 5. 本地启动与构建

环境要求：Node.js 18+（`start-dev.bat` 会校验并提示），npm。

```bash
npm install          # 安装依赖
npm run dev          # 开发服务器，默认 http://localhost:5173/
npm run build        # tsc -b && vite build，产物在 dist/
npm run preview      # 预览构建产物
npm test             # vitest run（9 个文件 / 57 个用例）
npm run test:watch   # 监听模式
npm run lint         # ESLint
npm run lint:fix     # ESLint 自动修复
npm run format       # Prettier 格式化
```

Windows 双击脚本：`start-dev.bat [port]`（默认 5173）、`start-all.bat`（启动并打开浏览器）、`stop-all.bat`（停止）。

**部署注意**：使用 History 路由，静态托管必须把未知路径回写到 `index.html`（Nginx：`try_files $uri $uri/ /index.html;`），否则刷新子页面会 404。

云函数部署与集合准备（仅在需要真实广场 / 云端同步时）：

1. 在 CloudBase 控制台创建集合：`dreams`、`themes`、`alarms`、`readings`（建议「仅创建者可读写」）、`posts`（所有用户可读、客户端不可写）、`likes`、`comments`、`notifications`（仅管理端可读写）。
2. 上传 `cloudfunctions/moderatePublish`（依赖 `@cloudbase/node-sdk`）。
3. 在 CloudBase 开启邮箱验证码 / 用户名密码登录。

## 6. 环境变量

参考 [.env.example](.env.example)，复制为 `.env` 后按需填写（`.env` 已在 `.gitignore` 中，不入库）。**所有变量必须以 `VITE_` 开头才会注入前端产物，前端不放任何密钥。**

| 变量 | 作用 | 留空时 |
| --- | --- | --- |
| `VITE_TAROT_IMAGE_BASE` | 牌面图前缀，最终按 `{前缀}/{cardId}.webp` 拼接 | 依次回退 `features.cloudFileBase`、随包 `/tarot` |
| `VITE_CLOUDBASE_ENV_ID` | CloudBase 环境 ID（登录、同步、广场） | 回退 `features.cloudEnv`；两者都空则为纯本地模式，「我的」页不显示登录入口 |

## 7. 当前完成度

- 12 条路由全部可直达、可刷新；空数据、旧数据、坏 JSON 不白屏。
- 记录 → 解读 → 档案 → 梦境卡闭环可用；广场发布需已登录且云端已配置。塔罗抽牌与记录可用；助眠可真实出声；醒来计划可增删改。
- 账号体系可用：邮箱验证码登录、密码登录、注册、改昵称、退出；登录后自动合并云端数据并能手动上传 / 恢复。
- 单元测试覆盖 adapters、dream、square、moderation、sync、backup、profile、auth、keyword。

## 8. 已知限制与不一致

**功能限制**

- **AI 全部关闭**：`aiEnabled = false`、`aiImageEnabled = false`，[src/services/ai.service.ts](src/services/ai.service.ts) 直接抛 `AI_DISABLED`。解读、关键词、梦境卡模板都由本地规则与 Canvas 生成，不存在大模型调用或 AI 生成图片。
- **醒来计划不响铃**：不申请通知权限，不做定时任务，只记录时间与早上问候。
- **助眠仅前台**：`backgroundAudio = false`，切到后台或锁屏不保证继续播放；无音频素材，全部实时合成。
- **梦境卡配额可绕过**：本地前端校验，清空存储即可重置；接后端后应改为服务端校验。
- **备份无文件导入导出**：只有云端快照上传 / 恢复；恢复是覆盖式的，本机未上传的改动会丢失；合并策略为 `updatedAt` 新者优先，不做逐字段冲突解决。
- **广场审核为最小词表**：`UGC_BANNED_WORDS` 需人工维护，未接内容安全接口；前端检查只做即时拦截，权威判定在云函数。
- **平台能力尚未全部接 UI**：`share`、`exportIcs`、`copyText`、`useWakeLock`、`vibrate` 已在 `src/platform/` 就绪，但页面尚未逐个接入（日历导出、分享按钮目前不在界面中）。

**文档与页面文案滞后（评审请注意）**

- [docs/01-迁移决策.md](docs/01-迁移决策.md) §8 与 [src/pages/privacy/index.tsx](src/pages/privacy/index.tsx) 仍写着「广场只展示示例、不开放点赞评论」「助眠无真实音频」，与当前代码（`squareMode = 'live'`、Web Audio 合成）不一致。
- [docs/02-素材台账.md](docs/02-素材台账.md) 把 22 张牌面图统一登记为公有领域扫描件；实际 `LICENSE.md` 记载其中 6 张（lovers / devil / star / sun / judgement / world）为本站自制替代插画。
- 隐私页把梦境卡配额描述为「每周」，代码实际按自然日计算。
- 仓库当前没有整体开源许可证文件（LICENSE），对外发布前需补。

## 9. 素材来源与许可

素材登记以 [docs/02-素材台账.md](docs/02-素材台账.md) 与 [public/tarot/LICENSE.md](public/tarot/LICENSE.md) 为准，规则是「没有登记的素材不得进仓库」。

| 类型 | 现状 | 许可 |
| --- | --- | --- |
| 塔罗牌面图（22 张 WebP） | 16 张来自 Wikimedia Commons 的 Rider-Waite-Smith 1909/1910 年印本扫描件；6 张为本站原创生成的替代插画 | 扫描件为 Public domain；替代插画为本站自制 |
| 字体 | 系统字体栈（Noto Sans SC / PingFang SC / Microsoft YaHei），不分发字体文件 | 随系统授权 |
| 插画 / 母题 | 无位图，全部 Canvas 绘制（渐变、月亮、星点、波浪、云、树） | 本站自有 |
| 音频 | 无音频文件，助眠音由 Web Audio 实时合成 | 不涉及第三方 |
| 图标 | Unicode 字符与 CSS 图形，未引入图标库 | 不涉及第三方 |

牌面图处理：居中裁切为 3:5、缩放至 600×1000、WebP 质量 82；逐文件 SHA-256 与来源页见素材台账。

## 10. 后续方向

1. **接入 AI（受控）**：新增云函数 `aiProxy`，密钥只放服务端，替换 `ai.service` 的占位实现；梦境卡背景图与象征抽取分两段调用，失败仍回退本地词典。
2. **广场治理**：补全违禁词库或接云厂商内容安全接口；补举报、删除与申诉流程；为 `posts` 增加分页与限流。
3. **配额与同步下沉服务端**：梦境卡配额改为服务端计数；同步改为版本号 + 冲突提示，替代当前「新者优先」。
4. **备份完整性**：增加本地文件导入 / 导出（JSON），恢复前给出差异预览。
5. **平台能力接 UI**：醒来计划的 `.ics` 日历导出、分享按钮、复制文案按 `src/platform/` 统一出口接入。
6. **文档与文案对齐**：修正 §8 列出的滞后描述，补齐整体 LICENSE。
7. **部署收尾**：确认静态托管 History fallback、缓存策略与云函数版本标记（`FUNCTION_VERSION`）的发布核对。

---

# English

## 1. Overview & Philosophy

Dream Archive ("梦境档案馆") is a React single-page app migrated from a WeChat mini program into a standalone web product (see [docs/01-迁移决策.md](docs/01-迁移决策.md)). It is not a pixel-level port: layout, navigation and interaction were redesigned for desktop browsers while keeping one-handed usability on mobile.

Guiding principles:

- **Dreams are not predictions.** Interpretations are descriptive ("often associated with…"), never assertive or diagnostic, and avoid fortune-telling vocabulary (see [src/config/compliance.ts](src/config/compliance.ts)).
- **Care first.** If the text matches self-harm related terms, the app skips interpretation and shows a care message (`CARE_WORDS` / `CARE_MESSAGE`).
- **Local first, silent degradation.** Guest data stays in the browser. Unconfigured cloud, offline network, or missing browser APIs degrade quietly — no blank screens, no blocking renders.
- **Single exit for browser APIs.** Pages never touch `navigator.*` or `localStorage` directly; everything goes through [src/platform/](src/platform) and [src/adapters/local.adapter.ts](src/adapters/local.adapter.ts).

## 2. Features

The home page `/` aggregates recent dreams, keyword statistics (week / month / all, split by scene / object / person), the wake-up plan summary and shortcuts. First launch shows a splash screen and a step-by-step tour.

### Recording / archive / interpretation
- `/dream-record` captures title, content, and one of 5 moods, supports new / edit (`?id=`) / continue-a-dream (`?continueFrom=`), and auto-saves a draft after a 400 ms input pause.
- On save, [src/services/insight.service.ts](src/services/insight.service.ts) builds the interpretation locally: a symbol dictionary ([src/knowledge/dream-symbols.ts](src/knowledge/dream-symbols.ts), 222 symbols plus aliases) extracts keywords, which are mapped to themes and symbols and composed into readable text. **No model, no network.**
- `/dream-result` shows the dream, mood, keywords, themes, symbols and interpretation, plus a "dream theme" timeline in the sidebar linking to earlier segments; from here you can open the dream card or publish to the square.
- `/archive` groups dreams by theme, supports `?keyword=` filtering, and offers an entry point back to recording when nothing matches.

### Tarot
- `/tarot` offers a one-card ("this moment") and a three-card spread ("see / need / try"), with an optional topic. The deck is the 22 Major Arcana ([src/knowledge/tarot-cards.ts](src/knowledge/tarot-cards.ts)).
- Reversed cards are enabled (`tarotReversed = true`) with a rotated card style and a "reversed" badge. Card meanings and topic-specific angles live in separate tables.
- `/tarot-result` renders layered readings; readings are stored up to 100 entries.
- Card images ship in `public/tarot/*.webp` and can be overridden with `VITE_TAROT_IMAGE_BASE`. When disabled or failing to load, the UI falls back to character symbols.

### Dream card
- `/dream-card` renders three templates (Night Sea / Cloud / Forest) entirely with Canvas ([src/utils/dream-card-canvas.ts](src/utils/dream-card-canvas.ts)) at a fixed 1080 × 1440, and exports a PNG download.
- Palettes and motifs live in [src/services/card.service.ts](src/services/card.service.ts); `assets` is currently an empty array (no bitmap assets).
- Daily quota of 3 (`dreamCardDailyQuota`), enforced and recorded client-side by [src/services/quota.service.ts](src/services/quota.service.ts).
- The page reserves an "AI imagery — coming soon" placeholder; not implemented.

### Sleep aid
- `/sleep` offers 10 ambiences (white / pink / brown noise, rain, distant thunder, waves, rainforest, stream, campfire, summer night insects) synthesized in real time with Web Audio in [src/platform/sleepAudio.ts](src/platform/sleepAudio.ts). No audio files are loaded.
- Volume control, sleep timer (15 / 30 / 60 minutes or unlimited), and a 10-second fade-out before the timer ends. When Web Audio is unavailable, controls are disabled with an explanation.

### Wake-up plan
- `/alarm` stores up to 10 plans with name, bedtime, wake time, repeat days and an enable switch; plans can be edited, paused and deleted.
- **The web app never rings** and does not request notification permission. It records the time and greets you when you open the app in the morning (`WAKE_GREETINGS`). Both the home page and the plan page show the next scheduled wake-up.

### Square
- `/square` is currently in **live mode** (`squareMode = 'live'`): it reads the public projection collection `posts`, and guests can browse.
- Publishing starts from the dream result page and is reviewed twice — client-side [src/services/moderation.service.ts](src/services/moderation.service.ts) plus authoritative review in the `moderatePublish` cloud function, which is the only writer of `posts`. Private `dreams` and public `posts` are physically separated.
- Signed-in users can like, comment and read notifications (identity resolved from the function context; comments are reviewed on both sides; 200 characters per comment).
- Switching back to `'readonly'` uses fictional samples from [src/data/square-samples.ts](src/data/square-samples.ts) and hides like / comment / notification entries.

### Account & backup
- `/profile` supports email code login, email + password login, registration (8–32 characters, letters and digits), and setting a password for an existing account. Nicknames are capped at 12 characters and can be changed twice per 30 days.
- After login, `claimGuestData()` copies guest data into the `${userId}::` namespace, then [src/services/sync.service.ts](src/services/sync.service.ts) fetches the cloud snapshot, merges by newest `updatedAt`, writes back locally and uploads the merged result; saves and deletes are synced incrementally. When signed out or unconfigured, syncing is skipped silently.
- Manual backup lives on the profile page: upload local data (overwrite by id) and restore from cloud (overwrite local).
- `/privacy` explains what is stored and what is not, and offers "clear local data".
- Storage keys: `dreams`, `dreamThemes`, `dreamDrafts`, `tarotReadings`, `dreamCardQuota`, `userProfile`, `alarms` (legacy `alarm` only for migration). Limits: 500 dreams, 200 themes, 100 readings, 10 wake-up plans.

## 3. Tech stack

| Area | Choice |
| --- | --- |
| Build | Vite 6 |
| View | React 19.1 + TypeScript 5.8 (`strict`) |
| Routing | react-router-dom 7 with `createBrowserRouter`; home is loaded eagerly, the other 11 pages are `React.lazy` chunks |
| State / data | No global store; `services/` + `adapters/local.adapter.ts` |
| Styling | CSS variables (`src/styles/tokens.css`) plus per-page CSS; no UI library, no Tailwind |
| Cloud | `@cloudbase/js-sdk` 2.27 (auth + database + functions) |
| Cloud function | Node.js with `@cloudbase/node-sdk` (`cloudfunctions/moderatePublish`) |
| Testing | Vitest 3 + jsdom, 9 files / 57 tests |
| Lint / format | ESLint 9 (flat config) + Prettier 3 |

Path alias `@` → `src` (configured in `vite.config.ts`, `vitest.config.ts`, `tsconfig.app.json`).

## 4. Directory layout

```
MyDreamWeb_React/
├─ index.html                 entry HTML (title "梦境档案馆")
├─ public/
│  ├─ brand/                  logo and mark (favicon)
│  └─ tarot/                  22 Major Arcana WebP files + LICENSE.md
├─ cloudfunctions/
│  └─ moderatePublish/        square function: publish review, list, like, comment, notifications
├─ docs/
│  ├─ 01-迁移决策.md           mini program → web technical decisions and acceptance list
│  └─ 02-素材台账.md           asset source/licence ledger (partly outdated, see §8)
├─ start-dev.bat              start dev server (optional port argument)
├─ start-all.bat              start dev server and open the browser
├─ stop-all.bat               stop the dev server
└─ src/
   ├─ main.tsx                boot: splash → restore session → render router
   ├─ router.tsx              12 routes + wildcard redirect
   ├─ pages/                  route-split pages (home / tarot / tarot-result / alarm /
   │                          dream-card / dream-record / dream-result / archive /
   │                          square / sleep / profile / privacy)
   ├─ components/             Page, Button, Modal, Toast, Splash, Tour, ErrorBoundary
   ├─ services/               domain layer (dream, insight, tarot, card, quota, alarm,
   │                          square, moderation, profile, auth, sync, backup, data, ai)
   ├─ adapters/               local.adapter (only localStorage exit), cloud.adapter,
   │                          session (current userId)
   ├─ knowledge/              local knowledge: dream-symbols, keyword-dict, tarot-cards,
   │                          tarot-topics, tarot-angles, tarot-images
   ├─ platform/               browser API exit: copyText, download, share, exportIcs,
   │                          useWakeLock, vibrate, sleepAudio
   ├─ config/                 features, alarm, sleep-sounds, copy, compliance, tour
   ├─ utils/                  keyword, date, alarm, dream-card-canvas
   ├─ data/                   read-only square samples
   └─ styles/                 reset / base / tokens / index
```

## 5. Local development and build

Requirements: Node.js 18+ (checked by `start-dev.bat`) and npm.

```bash
npm install          # install dependencies
npm run dev          # dev server, http://localhost:5173/ by default
npm run build        # tsc -b && vite build, output in dist/
npm run preview      # preview the build
npm test             # vitest run (9 files / 57 tests)
npm run test:watch   # watch mode
npm run lint         # ESLint
npm run lint:fix     # ESLint with autofix
npm run format       # Prettier
```

Windows helpers: `start-dev.bat [port]` (default 5173), `start-all.bat` (start and open browser), `stop-all.bat`.

**Deployment note:** the router uses history mode, so static hosting must rewrite unknown paths to `index.html` (Nginx: `try_files $uri $uri/ /index.html;`), otherwise refreshing a subpage returns 404.

Cloud setup (only needed for the real square or cloud sync):

1. Create collections in the CloudBase console: `dreams`, `themes`, `alarms`, `readings` (creator-only read/write), `posts` (public read, no client write), `likes`, `comments`, `notifications` (admin-only).
2. Deploy `cloudfunctions/moderatePublish` (depends on `@cloudbase/node-sdk`).
3. Enable email code and username/password login in CloudBase.

## 6. Environment variables

Copy [.env.example](.env.example) to `.env` and fill in what you need (`.env` is git-ignored). **Only variables prefixed with `VITE_` reach the bundle — never put secrets in the frontend.**

| Variable | Purpose | When empty |
| --- | --- | --- |
| `VITE_TAROT_IMAGE_BASE` | Prefix for card images, resolved as `{prefix}/{cardId}.webp` | Falls back to `features.cloudFileBase`, then bundled `/tarot` |
| `VITE_CLOUDBASE_ENV_ID` | CloudBase environment ID (auth, sync, square) | Falls back to `features.cloudEnv`; if both are empty the app is local-only and the profile page hides login |

## 7. Status

- All 12 routes load directly and survive a refresh; empty data, legacy data and corrupt JSON never blank the screen.
- The record → interpret → archive → dream card loop works; publishing to the square requires a signed-in account and a configured cloud environment. Tarot draws and history work; sleep audio really plays; wake-up plans can be created, edited and removed.
- Accounts work: email code login, password login, registration, nickname changes, sign-out; cloud data merges on login and can be uploaded/restored manually.
- Unit tests cover adapters, dream, square, moderation, sync, backup, profile, auth and keyword utilities.

## 8. Known limitations and mismatches

**Functional limits**

- **AI is fully disabled**: `aiEnabled = false`, `aiImageEnabled = false`; [src/services/ai.service.ts](src/services/ai.service.ts) throws `AI_DISABLED`. Interpretations, keywords and dream cards come from local rules and Canvas — there is no LLM call and no AI-generated imagery.
- **Wake-up plans do not ring**: no notification permission, no scheduled jobs; only time storage and a morning greeting.
- **Sleep audio is foreground only**: `backgroundAudio = false`, so playback is not guaranteed when backgrounded or locked; all sound is synthesized, no audio files.
- **Dream card quota is bypassable**: client-side check only, clearing storage resets it; should move server-side.
- **No file import/export for backups**: only cloud snapshot upload/restore; restore overwrites local data, so unsynced local edits are lost; merging is "newest `updatedAt` wins" with no per-field conflict resolution.
- **Square moderation is a minimal word list**: `UGC_BANNED_WORDS` is maintained by hand and no content-safety API is integrated; the client check is only a fast pre-filter, the cloud function is authoritative.
- **Platform APIs not all wired to UI**: `share`, `exportIcs`, `copyText`, `useWakeLock` and `vibrate` exist in `src/platform/`, but calendar export and share buttons are not yet exposed in the interface.

**Outdated docs and UI copy (for reviewers)**

- [docs/01-迁移决策.md](docs/01-迁移决策.md) §8 and [src/pages/privacy/index.tsx](src/pages/privacy/index.tsx) still say the square shows samples only with no likes/comments and that sleep audio has no real sound; the code now uses `squareMode = 'live'` and Web Audio synthesis.
- [docs/02-素材台账.md](docs/02-素材台账.md) registers all 22 card images as public-domain scans, while the actual [public/tarot/LICENSE.md](public/tarot/LICENSE.md) records 6 of them (lovers / devil / star / sun / judgement / world) as original replacement illustrations.
- The privacy page describes the dream card quota as weekly; the code resets it per calendar day.
- The repository has no top-level LICENSE file yet; add one before publishing.

## 9. Assets and licensing

The asset ledger [docs/02-素材台账.md](docs/02-素材台账.md) and [public/tarot/LICENSE.md](public/tarot/LICENSE.md) are authoritative; the rule is that unregistered assets must not enter the repository.

| Type | Current state | Licence |
| --- | --- | --- |
| Tarot card images (22 WebP) | 16 are Rider-Waite-Smith 1909/1910 print scans from Wikimedia Commons; 6 are original replacement illustrations made for this site | Scans: public domain. Replacements: original work |
| Fonts | System font stack (Noto Sans SC / PingFang SC / Microsoft YaHei); no font files distributed | Covered by the OS |
| Illustrations / motifs | No bitmaps; everything is drawn with Canvas (gradients, moon, stars, waves, clouds, trees) | Original work |
| Audio | No audio files; sleep sounds are synthesized live with Web Audio | No third-party material |
| Icons | Unicode characters and CSS shapes; no icon library | No third-party material |

Card processing: centre-cropped to 3:5, resized to 600×1000, WebP quality 82; per-file SHA-256 values and source pages are listed in the asset ledger.

## 10. Roadmap

1. **AI behind a server boundary**: add an `aiProxy` cloud function so keys never reach the client, replacing the stubs in `ai.service`; split symbol extraction and card background generation, always degrading to the local dictionary.
2. **Square governance**: expand the banned-word list or integrate a content-safety API; add reporting, deletion and appeals; paginate `posts` and add rate limits.
3. **Move quota and sync server-side**: count dream cards on the server; replace "newest wins" with versions and explicit conflict prompts.
4. **Backup completeness**: add local JSON import/export with a diff preview before restoring.
5. **Wire platform APIs into the UI**: `.ics` calendar export for wake-up plans, share buttons and copy actions through the existing `src/platform/` exit.
6. **Align docs and copy**: fix the outdated statements listed in §8 and add a repository-wide LICENSE.
7. **Deployment finishing touches**: confirm history fallback, caching headers, and verify the deployed cloud function version (`FUNCTION_VERSION`).
