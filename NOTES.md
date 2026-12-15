# NOTES · 实测记录与踩坑（从 M0 开始记）

> 规则：每条结论都要能追溯到「请求 / 响应 / 观察」三者之一。没有证据的写"未验证"。
> M0 结束后把 V1-V4 的结论回填到 `PLAN.md` §6.4 的状态列。

## 0. 环境快照

| 项 | 值 | 记录时间 |
|---|---|---|
| OS | Windows 10/11 | 2026-10-22 |
| node / npm | v24.19.0 / 11.17.0 | 2026-10-22 |
| git | 2.56.0 | 2026-10-22 |
| DSH_HOME | `C:\Users\19825\.dsh` | 2026-10-22 |
| 原版基座 | 源码已复制进本仓 `lib/`（来自 `.reference/doitian-v1.2.0`，9,225 行）；**尚未装进 DSH profile** | 2026-10-22 |
| 登录态 | 未登录（`~/.dsh/music/session.json` 不存在） | 2026-10-22 |
| 本仓包名 | `ncm-plugin@0.1.0`，零运行时依赖，`node --test` | 2026-10-22 |
| 预览服务器 | `scripts/preview.mjs`（假 ctx + 真 HTTP），无需装 DSH 即可看五屏 | 2026-10-22 |

## 0.1 MVP 当前状态（2026-10-22 16:20）

| 块 | 状态 | 证据 |
|---|---|---|
| 基座复制（播放内核 / 扫码登录 / DJ / SSE） | ✅ | `lib/{index,client,router,state,playback,dj,feed,session,netease,likes,weapi}.js` 对齐 v1.2.0 |
| L3/L4 纯模块（models/history/tags/taste/report/scene/lyric） | ✅ | `lib/core/`，零 ctx/fs/fetch |
| session v2 + 迁移 + cookie 0600 | ✅ | `lib/session.js`：`migrateSession`、`save()` 先 chmod 后 rename |
| 聚合层（features/model/tagstore） | ✅ | `lib/features.js`、`lib/model.js`、`lib/tagstore.js` |
| 6 个新工具 | ✅ | `lib/tools/features.js`，共 13 个工具 |
| 4 个页面路由 + API | ✅ | `lib/router.js`：`/music/taste|weekly|scene|lyric`、`api/taste|report|scene|lyric` |
| 四页 HTML（`lib/ui/`） | ✅ | taste 672 / weekly 673 / scene 821 / lyric 834 行；1600 与 1100 两档截图验收 |
| 面板中文 + 四入口 | ✅ | `lib/panel.html`：`detectLang()` 恒 `zh`；header `feature-nav`；1100 宽不溢出 |
| 曲库页（登录后看歌单） | ✅ | `lib/ui/library.html` + `GET /music/api/library`（真账号 created 47 / liked 4458 / collected 60 / recent 15 / daily 6）；未登录 401 空态；1100 单列 |
| 制作者检查台 | ✅ | `/music/dev` + `GET /music/api/dev`：环境、探针结论、12 项功能自检、六页入口、人工清单 |
| 端到端冒烟 | ✅ | `test/plugin.test.mjs`，`node --test` **38/38** |
| M0 探针脚本 | ✅ | `scripts/probe.mjs`（只读默认，`--write` 才写账号）；结论写入 `<dataDir>/probe.json`，检查台直接读 |
| 本地可复用测试数据 | ✅ | `scripts/fixture.mjs --out %TEMP%\ncm-demo`（213 条播放 / 20 首标签 / 1 条 dislike） |
| 打包装备 | ✅ | `npm pack`（37 files 左右，含 `lib/ui/dev.html`） |

跑测试与探针：

```powershell
cd music-plugin
node --test --test-isolation=none "test/*.test.mjs"
node scripts/preview.mjs --keep                              # 五屏本地预览
node scripts/fixture.mjs --out "$env:TEMP\ncm-demo"          # 造演示数据
node scripts/preview.mjs --data-dir "$env:TEMP\ncm-demo" --port 7789 --keep
node scripts/probe.mjs                                       # 需先扫码登录；只读 + V2/V3 dry-run
node scripts/probe.mjs --write                               # 真建一张临时歌单验 V2/V3（验完自动删）
```

装了 DSH 之后，检查台在侧栏音乐面板右上「检查台」，或直接开 `http://127.0.0.1:<port>/music/dev`。

## 0.2 H5 实测：登录成功但页面无内容（2026-10-22）

用户反馈原话：“我在后h5版本的测试,登录后主页面没有任何反应,也没有歌单列表之类.以后我的测试都会在h5版本,现在请先优化。”

- 观察：`%TEMP%\ncm-demo\session.json` 里 `version 2`、`account 喝水去喝水`、`uid 562295789`、`cookieLen 937`、`history 213` → **扫码登录本身是通的**，cookie 也落盘了。
- 根因（设计缺口，不是 bug）：基座面板登录后只有「播放器 + 队列」，没有曲库/歌单浏览；H5 用户登录后自然找不到歌单。
- 处置：新增 `GET /music/api/library`（账号歌单三分组 + 最近播放 + 每日推荐，未登录 401 `NO_ACCOUNT`）、`lib/ui/library.html` 曲库页、面板 header 加「曲库」入口、未播放时显示「去曲库挑一张歌单 →」、扫码成功且没有在播时自动跳到曲库。
- 另记：DSH GUI（端口 63734）的 `/music/health` 是 404——**插件还没装进 desktop profile**，H5 测试目前跑的是 `scripts/preview.mjs`（7789），不是 DSH 本体。

## 0.3 制作者检查台（2026-10-23）

给开发验收用的页面，`GET /music/dev`（数据来自 `GET /music/api/dev`，都是只读；自检会真的打接口，但只打读接口，唯一有副作用的是场景草稿——它只读候选池，不写账号、不落盘）。

| 卡 | 内容 |
|---|---|
| 环境 | 账号/uid/VIP、数据目录、session 版本与历史条数/黑名单/周报数、13 个工具名、DJ 模型与来源、喜欢缓存、播放上报、写接口开关、探针时间 |
| M0 探针 V1–V3 | 读 `<dataDir>/probe.json`：每项 `通过/不通过/仅演练/跳过/手动` + 一句话结论；没跑过时给出要执行的命令 |
| 功能自检 | 12 项，逐项按钮或「全部运行」：六页 200、`api/state|taste|report|library|lyric|dev`、`POST api/scene` 草稿；显示 HTTP 状态、耗时、摘要（不是裸 JSON） |
| 六个页面 | 播放器/曲库/画像/周报/场景/歌词的直达链接 |
| 人工检查 | A1 播放、A2 切会话不断音、A3 队列、A5 登录、A6 场景、A7 周报、A9 合规——自动测不了的留在这一列 |

面板右上入口是虚线框的「检查台」，故意做得低调（不是给日常听歌用的）。

## 1. M0 四个未知项

| # | 未知 | 验证方式 | 结论 | 证据（请求 / 响应 / 观察） |
|---|---|---|---|---|
| V1 | `play/record` 读听歌记录 | `GET /weapi/v1/play/record?uid=&type=0\|1` | **✅ 可读**（2026-10-23） | `node scripts/probe.mjs`：account 喝水去喝水 uid 562295789；V1 返回 `allData 100 首 / weekData 0 首`。注意 allData 有 100 条上限、weekData 只覆盖本周，历史要跟本地 v2 历史合并去重。 |
| V2 | `playlist/create` 建歌单 | 真 cookie 打接口，看返回 `code` | **✅ 可用**（`--write` 实测） | `weapi/playlist/create {name:'NCM 探针 · 可删',privacy:'10'}` → `code 200`，返回 id（如 18514410813）。删除用 `weapi/playlist/remove {ids:'[id]'}`；`playlist/delete` 会回 400，别用。 |
| V3 | `playlist/manipulate/tracks` 加曲目 | 同上 | **✅ 可用** | `{op:'add',pid,tracks,trackIds}` → `code 200`，账号端歌单里能看到；两次实测都成功。 |
| V4 | DJ 模型路由能否真出 plan | 配 `dj.provider/model`，面板「开始 DJ」 | 待验证（人工） | 探针只能给出配置状态：当前未 pin provider/model，走 DSH 默认路由（`modelSource: discovered`）。需要人在面板点一次「开始 DJ」，看队列是否补满。 |

**M0 结论（2026-10-23）**：V1/V2/V3 全通 → **写歌单能力可用**，场景页「存到我的歌单」可以按 M6 计划接通（先保持置灰到那一版落地）；周报/画像可以「账号历史 + 本机历史」双源合并，界面仍要标明来源。探针结论文件：`<dataDir>/probe.json`，制作者检查台 `/music/dev` 直接读。

**降级预案**（保留，防以后接口变动）：
- V1 不可用 → 周报只用本地历史，界面标明「本机数据 · 换设备会丢」。
- V2/V3 不可用 → 场景歌单只存本地 + 导出文本；M6 工期 -1.5d。
- V4 不可用 → DJ 卡置灰并提示去设置，播放内核照旧。

## 2. 行为快照（M0 采集）

- 工具返回样例：`music_search` / `music_play` / `music_queue` / `music_now_playing` 各一条
- `session.json` v1 实际结构（对照 `PLAN.md` §5.2 的 v2 设计）
- 面板交互清单：页签、按钮、可拖拽区域

## 3. 验收进度（PLAN §7 的 A1-A10）

| 项 | 状态 | 证据 / 备注 |
|---|---|---|
| A1 点歌到出声 ≤3s；音量/静音/音质可达 | ⏳ 待真机 | 面板底栏已有音量条、`极高 320 kbps` 档、`POST /music/api/player` 持久化到 `session.player`；出声要靠真实账号 |
| A2 切会话不断音 | ⏳ 待真机 | 引擎在 shell（`client.js:207`），页面只发指令；需装进 DSH 后实测 |
| A3 13 个工具在对话里可见可调 | ✅ 代码侧 | `test/plugin.test.mjs` 断言 13 个名字 + `/music/health` 返回 13；真机待验 |
| A4 画像四张图有数据、空态不崩 | ✅ | 空态与 213 条 fixture 两种截图都过 |
| A5 周报数字由代码算、口径写清 | ✅ | `buildWeekly` 单测 + 页面「按听歌记录生成」标注；模型只写人话 |
| A6 场景草稿可解释（来源/理由/排除） | ✅ | `来源计分` 卡 + 每首 reason + 「已排除 N 首」 |
| A7 歌词二创有边界说明、不写账号 | ✅ | 底部「只把歌词文本发给模型 · 不发送账号信息与 cookie」；`存到本机笔记` |
| A8 视觉与概念稿一致 | ✅ 基本 | 五屏按概念稿实现；面板本体仍是基座样式（M5 再对齐） |
| A9 合规（不解灰 / cookie 不进日志 / MIT） | ✅ | cookie 只打指纹；`LICENSE` 保留；无解灰代码 |
| A10 1100 / 1400 不横向溢出 | ✅ | taste / lyric 1100 单列截图过；weekly / scene 同法抽测 |

## 4. 踩坑记录

| 时间 | 现象 | 原因 | 处置 |
|---|---|---|---|
| 10-22 | 面板改了中文却没生效 | `panel.html` 在启动时读成常量，preview 进程不重启不刷新 | 重启 preview（真机装 DSH 后同理要重启） |
| 10-22 | 场景草稿完全不贴 brief，来源只有「相似推荐」 | 匿名状态下网易云搜索返回 200 但 0 首；`searchSongs` 不抛错 | `features.js#collectPool` 搜索命中 0 时挂 `draft.warnings`，页面在「来源计分」下红字说明 |
| 10-22 | 画像语言分桶出现「国语」与「华语」两桶 | wiki 里的 `language` 写法不统一 | `core/tags.js` 加 `LANGUAGE_ALIASES` 归一 |
| 10-22 | 歌词页顶部冒出「作词 : 陈粒」等制作行 | 网易云 LRC 头几行是制作信息 | `core/lyric.js#dropCredits` 在服务端就滤掉 |
| 10-22 | YRC 去时间戳把整行文字也删了 | 正则把文字捕获组一起剔了 | 只替换时间戳段，保留文字 |
| 10-22 | 周报「你听了 undefined 小时」 | `peakDay` 只有分钟，模板却读 `hours` | 页面按分钟换算；`buildWeekly` 补 `hours` 字段 |
| 10-22 | 环形图红/青/灰混用，违反用色规则 | 首名高亮没收敛到红 | 类别灰阶 + 仅首名红 + 正向 delta 才用 teal |
| 10-22 | 「存到我的歌单」按钮可按 | D8 未验证写接口前必须置灰 | 页面 disabled + title 说明，服务端另返 501 `UNVERIFIED` |
| 10-22 | 打包后 bundle patch 仍指向旧包名 | 从基座复制来的 `cordis.patch.yml` 未改名 | 改为 `name: 'ncm-plugin'` 后重新 `npm pack` |

## 5. 10-23 交互修复（用户反馈：DJ 入口找不到 / 曲库点完不播 / 曲库太长）

| 问题 | 原因 | 处置（已用 CDP 真点击验证） |
|---|---|---|
| 面板没有「开始 DJ」按钮，只在内部开开关 | 基座只有 `#dj-toggle` 开关，概念稿里的红按钮没实现 | `panel.html` 加 `#dj-start`「开始 DJ」+ 轮询 `api/state` 等 `dj.lastPlanAt` 更新，完成后 toast「AI DJ 补了 N 首：…」；实测队列 500→505、`source: heuristic` |
| DJ 提示里混着英文诊断（`model tier unavailable…`） | 服务端 `plan.vibe` 原样渲染 | 面板改为中文：`+5 首 · 模型没连上，先按相似歌曲、榜单和你的口味兜底`，并提示「想更准：在 AI DJ 模型里选一个可用模型」 |
| 曲库点「播放全部 / 单曲 / 插到下一首 / 每日推荐」后不播，要手动回主页 | 真正出声的引擎在播放器页面，页面只发指令，成功后停在曲库 | `library.html` 新增 `goToPlayer()`（480ms 后跳 `/music/panel`），四类操作成功都调用；CDP 实测点歌后 URL = `/music/panel`、`playing: true`，插下一首后队列 505→506 且 `next = 宝船` |
| 曲库页太长（108 张歌单铺三屏） | 一次渲染全部歌单 | 默认只显示 18 张 + 「显示全部 108 张 / 收起」，卡片 `minmax 140px`；CDP 实测 18→108，按钮文案对 |
| 场景页「试听全部」同样只提示不跳 | 同曲库问题 | `scene.html#previewAll` 成功后 480ms 跳 `/music/panel` |

遗留：`V4`（真模型出 plan）与 `A2`（切会话不断音）必须装进 DSH 才能验；preview 里 DJ 走启发式兜底（相似/榜单/口味），所以「播放列表不变」的印象已消除，但真模型质量要等装包。

## 6. 浮空岛（2026-10-23，用户二次反馈）

用户要「底部加一条浮空岛，播放不跳页而是同步给主页播放列表」，并报「主页音效设置看不到字」。

- 新增 `lib/ui/mini.js`：六页（library/taste/weekly/scene/lyric/dev）通过 `<script src="__BASE__/mini.js" defer>` 共用，路由 `GET /music/mini.js`（`router.js` 新增，每次请求读文件，不缓存）。
- 数据：SSE `GET /api/events` 的 `state` 事件 + 3s 轮询兜底；控制走 `POST /api/control`、`POST /api/taste`、`POST /api/quality`、`POST /api/report`。
- 音频：桌面壳里 `window.parent.__dshMusicEngine.sync` 存在时只做遥控器（音频归壳）；没有壳（preview/H5）时浮空岛自己加载 `/music/playback.js`，在页面内起 `<audio>`。切页前 `pagehide` + `visibilitychange` 用 `sendBeacon` 把真实位置交回服务端，新页按 `reported.position` 续播（同曲只补一次）。
- 控件：封面/歌名/艺人、喜欢、上一首/播放暂停/下一首、进度与时长、队列数（点击回播放器）、音质下拉、静音+音量、打开播放器；1100/720 两档收窄。
- 曲库与场景页不再 `goToPlayer()` 跳页（`library.html` 的播放/插队、`scene.html` 的试听全部），改为浮空岛接管。
- 面板「看不到字」根因：`input, select` 没给 `<option>` 定背景/前景，Chromium 的原生下拉是白底、选项文字继承近白 → 白字白底。`panel.html` 加 `select option, select optgroup { background:#1c1d21; color:#f9fafb; }`；`mini.js` 的音质下拉同样处理。
- CDP 实测：曲库点「播放全部」→ 仍停在 `/music/library`、岛显示「Let Me Go(共创版)」、`audio.paused=false`、`currentTime=3.4s`；跳 `/music/taste` 后岛仍在播同一首（`currentTime` 连续，不是从 0 重来）；暂停/继续/下一首按钮均改变服务端 `playing`/`index`；播放器页不出现浮空岛（`island on panel: false`）；`select option` 计算样式 `color rgb(232,234,237)` / `background rgb(25,28,34)`。
- 测试仍 38/38；`npm pack` 后更新工作区根的 tgz。

## 7. 浮空岛二次修（2026-10-23，用户三次反馈）

用户报三件：① 从其它页回播放器音乐「重新加载」、进度被重置；② 浮空岛两个按钮一个显示成「500」、一个空的；③ 进度条拖不动。

- ① 根因：纯 H5 下每个页面各自持有一个 `<audio>`，跨页导航必然销毁重建，新页面从 0 开始。修法不是杀重建（做不到），而是重建后**接着上一位置**：`lib/panel.html` 的本地 transport 在 `loadedmetadata` 里读 `state.reported`，同一 trackId、位置 >2s 且播放器仍在开头时把 `currentTime` 设到 `reported.position + 距上次上报的时长`；装进 DSH 桌面壳后音频归壳里的引擎，切换页面根本不会重建，这条兜底只在 H5/preview 生效。
- ② `mini.js` 的队列按钮原来把「队列」两个字替换成了数字；`chip` 里的 `<svg>` 没定宽高（默认 300×150 被裁掉）→ 看起来是空按钮。改成 `图标 + 「队列」 + 数字`，并补 `.ncm-island .chip svg{width:15px;height:15px;…}`；窄屏（≤1000px）隐藏数字只留「队列」。
- ③ 进度条原来只是 `<i>` 宽度，不能被拖。加 `<input class="seek" type="range">` 覆盖在进度线上：悬停出现 11px 红点，拖动时实时改时间文字，松手 `POST /api/control {action:'seek', value: ms}`（服务端 `player.seek` 收的是毫秒）。
- CDP 实测：曲库播放中把 seek 拖到 50% → 浮空岛显示 `1:04 / 2:04`、`audio.currentTime=63`；随后打开 `/music/panel` → 新页面 `audio.currentTime=82`（接着放，不是 0）。
- 布局：岛宽 `min(1240px, 100% - 32px)`，`1100/720` 两档收窄；1600 宽下时间/队列/音质/音量/播放器一行排开不挤压；900 宽自动两行。
- 测试 38/38。

## 8. 账号听歌记录接入画像（2026-10-23，M2 续）

M0 的 V1 已证实 `weapi/v1/play/record` 可读（allData 100 首、weekData 0 首）。这一轮把它接进画像：

- `lib/netease.js` 新增 `playRecord(uid)`：走 **music.163.com** 的 weapi（`clientlogusf` 只收日志，拿它请求会 404），返回 `{allData, weekData, code}`；每条是 `{playCount, score, song}`。
- `lib/core/taste.js` 新增 `aggregateCounted(items, tagsById)`：按 `playCount` 当权重累计语言/年代/BPM/标签/艺人，`hours`、`nightShare`、`newRate` 一律为 `null`——账号记录没有时间轴，不编造；`buildAccountProfile()` 产出与本地画像同形的文档（`source:'account'`、`deltas:null`、`repeatRate:null`），`describeCounted()` 输出「账号累计 N 次播放、M 首，偏慢速、偏华语，最常听 X。」
- `lib/features.js`：`accountItems()` 读并缓存账号记录 10 分钟（`accountCache`）；`taste({range:'all'})` 在账号可用且 ≥20 首时优先用账号画像，`dataSource` 标注「账号听歌记录（最近 100 首 · 累计播放次数，不含时间）」；缓存命中时不再把账号画像误标成「本机播放历史」。
- 口径：**不混算**。近 4 周 / 近半年仍用本机历史（有时间和 playedMs），只有「全部」切到账号记录。
- `lib/ui/taste.html`：`newRate`/`repeatRate` 为 null 时显示「—」，底部对比文案改成「账号记录只有累计值，没有上一周期」。
- 实测（真实账号 喝水去喝水 uid 562295789）：`GET /music/api/taste?range=all&refresh=1` → `source:'account'`、plays 19095、tracks 100、avgBpm 103、topArtists 祖娅纳惜 1067 / YOASOBI 986 / 奇然 958；页面截图 `design/shots/mvp/taste-account.png`。
- 新增 `test/taste-account.test.mjs` 4 个用例（权重累计、null 语义、排序、文案），测试 **42/42**。

## 9. 歌单落库（2026-10-23，M6）

M0 的 V2/V3 已验证 `playlist/create` 与 `playlist/manipulate/tracks` 可用，于是把「存到我的歌单」从置灰接到真实写入。

- `lib/netease.js` 新增三个写入方法，共用私有 `#weapiPost()`（带登录 cookie + csrf 的加密 POST，走 `music.163.com`）：
  - `createPlaylist(name)` → `{id, name}`（`/weapi/playlist/create`）；
  - `addPlaylistTracks(playlistId, trackIds)`（`op:'add'`，`trackIds` 是 JSON 字符串）；
  - `removePlaylist(playlistId)` → `/weapi/playlist/remove`（`playlist/delete` 会 400，M0 踩过）。
  - 未登录时本地就抛 `NOT_SIGNED_IN`，不发请求。
- `lib/features.js#saveScene`：账号模式改为「建单 → 追加曲目」，返回 `playlistId`；失败向上抛，由路由映射状态码。
- `lib/index.js`：`write.playlist` 默认 **true**（显式设 false 才回到 501 门禁），并在注释里写明依据是 M0 探针。
- `lib/router.js`：`FEATURE_STATUS` 增 `NOT_SIGNED_IN:401`、`BAD_NAME:400`、`BAD_ARGS:400`。
- `lib/ui/scene.html`：主按钮改「存到我的网易云歌单」，副按钮「只存本地」；提示「会写进你的网易云账号『我的歌单』，随时可删；没登录或写入失败时不会静默改成本地」；401 时提示先去面板扫码；保存后用 `scrollIntoView` 把结果提示滚进视野（浮空岛会挡住页面底部）。
- `lib/ui/dev.html`：写接口一行改读 `dev.config.write.playlist`，开/关两种文案。
- 测试新增 `test/scene-save.test.mjs` 6 例（本地模式不碰账号、建单+去重追加、开关关闭 → UNVERIFIED、空草稿 → EMPTY、默认标题、未登录 → NOT_SIGNED_IN），合计 **48/48**。
- 真实账号 E2E：`POST /music/api/scene/save` 建成 `18514470039`（3 首）后立即 `removePlaylist` 删除；页面路径再建 `18514427272`（25 首）并删除——两次都没留垃圾歌单。

## 10. 场景「试听全部」报 no playable track（2026-10-23 修复）

用户点「试听全部」弹红条 `no playable track`，队列不换。

- 根因：`lib/netease.js#songDetail()` 走 `/api/song/detail?ids=[...]`，该接口现在对即使单次请求也回 `405 操作频繁，请稍候再试`，`songs` 为空 → `/api/scene/preview` 认为没有可播曲目。
- 修法：`songDetail()` 优先打 `/api/v3/song/detail?c=[{"id":...}]`（实测 3 首正常返回），失败再回落旧接口；两处都不行才返回空。
- 顺手把 `/api/scene/preview` 的两条英文报错改成中文。
- 实测：`POST /api/scene/preview {trackIds:[3 首]}` → `{queued:true,count:3}`、`state.playing=true`、`current=孤勇者`、`queue=3`；页面路径「生成 25 首 → 点试听全部」→ 服务端 `true/下雨天/25/index 0`、toast「已加入临时队列，共 25 首」、页面不跳转。

## 11. 歌词二创流式输出（2026-10-23，S3）

- 服务端：`lib/model.js` 新增 `streamText({llm, provider, model, sessionId, text, timeoutMs, onDelta})`，`collectStream(stream, { onDelta })` 在每个 `text-delta` 回吐；`lib/features.js#remix` 收到 `onDelta` 时走流式、否则仍走一次性 `generateText`。
- 路由：`POST /music/api/lyric/remix/stream`，响应 `Content-Type: application/x-ndjson`、`X-Accel-Buffering: no`、`Cache-Control: no-store, no-transform`；每行一个 JSON：`{delta}` … `{done:true, remix}`；流已开始后出错只能写 `{error, code, text}` 再收尾，页面据此保留已生成部分。
- 页面：`lib/ui/lyric.html#streamRemix` 用 `fetch` + `res.body.getReader()` + `TextDecoder` 逐行解析；每个 delta 直接写 `#remixBody`、badge 显示「正在生成… N 字」；点「重新生成」时**先清掉上一版**并显示「生成中」，失败且无部分内容时把上一版还回去——避免用户把旧文案当成新结果。
- 预览：`scripts/preview.mjs --fake-llm` 提供假模型（每 700ms 一行，共 7 行），无需 API key 即可验流式。
- 实测（CDP 采样每 400ms 读 `#remixBody.textContent.length`）：`[18,18,18,18,18,30,30,40,49,49,59,59,64,64]`，结束时 badge「DSH 模型生成 · 4.9s」、无报错；首个 delta 前约 2s 是服务端拉歌词 + 建 prompt 的固定开销。
- 新增 `test/model.test.mjs` 4 例（delta 转发、streamText 路由与 trim、无路由返回 null、失败时已转发 delta 不丢），测试 **52/52**。
- 踩坑：往 HTML 内联 JS 里插 `\n` 被写成真实换行导致整页 `SyntaxError: Invalid or unexpected token`；此后一律用 `String.fromCharCode(10)` 或 `--check` 前先抽脚本验证。

## 12. 歌词多选 + 三种改写补齐（2026-10-23）

用户反馈「行数可以多选，而且改写貌似大多数功能只是占位」。核查结果：确实有两处是占位/坏的：

- **多选**：原来 `state.selection` 是 `{from,to}` 单区间，只能单选或拖一段。改成行号数组：单击选中、再点取消、**Shift 连选**（从锚点连到这里，且不清空已点选的行）、**Ctrl/⌘ 加选**、拖动连选；`#selectedNote` 显示「已选 N 行」。
- **服务端多选**：`lib/core/lyric.js#splitForRemix` 新增 `indexes` 参数（去重、排序、越界丢弃），`lib/features.js` 的 `lyric/remix` 透传，`lib/router.js` 两个 remix 端点接收 `indexes`；返回里带 `sourceIndexes`。
- **翻译是坏的**：`validateRemix` 原来一律要求中文，翻译出的英文会被判 `not-chinese` 打回。加 `requireChinese` 选项，`features.remix` 只在非翻译模式要求中文。
- **藏头是写死的**：prompt 里硬编码「夜航西飞」。现在页面多一个「藏头的话」输入框（选藏头时出现），`buildRemixPrompt(mode, text, style, { head })` 用用户输入，没填直接报 `BAD_ARGS` 并提示先填。
- 短文案（短视频文案）本来就能用；「只改副歌」那颗禁用按钮删掉了，改用「选中的行（可多选）」手动框副歌。
- 测试：新增 2 例（多选 indexes 去重排序越界、翻译允许非中文），**54/54**。
- CDP 实测：点第 2 行 → Ctrl 点第 5 行 → Shift 点第 8 行 → 「已选 5 行」`[2,5,6,7,8]` → 改写成功；翻译成功无报错；藏头出现输入框、填「秋日私语」后流式生成成功。

## 13. S4 面板骨架：第三个页签「画像」（2026-10-23）

- `lib/panel.html` 的详情区页签从「详情 / 歌词」变成「详情 / 歌词 / 画像」。
- 画像页签不跟当前曲目走：`syncInfo()` 里 `infoView === 'profile'` 直接 `renderProfile(false)` 并返回，切歌不重绘。
- `renderProfile(force)`：`GET /api/taste?range=4w` → 一句话摘要 + 前 6 个标签 + 三个数（小时 / 首 / 平均 BPM）+ 「看完整画像 →」（链到 `/music/taste`）；成功缓存 120s；失败显示可点击重试；标签兼容 `{label,count}` 与纯字符串两种返回形状。
- 底栏音量/静音/音质档与队列行 ♡ / ✕ 沿用基座（✕ 对未评级曲目会同时记 dislike，代码注释已写明），这一轮不改语义。
- 新增 `scripts/check-panel.mjs`：抽出 `lib/panel.html` 与 `lib/ui/*.html` 的内联脚本逐个 `new Function` 编译，改面板后先跑它，避免整页 SyntaxError（这个项目已经踩过两次）。
- 实测（CDP）：页签 `["详情","歌词","画像"]`，点开后 `ready=1`、摘要「你是个偏慢速、偏纯音乐、爱在深夜听歌的人…」、标签 6 个、数 `8.9 小时 / 26 首 / 132 BPM`、链接 `/music/taste`；1100 宽不溢出。

## 14. S5 + S6 面板视觉与画像/不喜欢细节（2026-10-23）

视觉（`lib/panel.html` CSS，不动播放逻辑）：
- 封面 `clamp(112px, 24vw, 264px)` + 16px 圆角 + 深投影；歌名 27px；舞台间距放宽。
- AI DJ 卡加暗红描边（`rgba(229,72,77,.34)`）与柔光，和概念稿一致。
- 播放条：play 58px、进度条 5px、滑块带红色光晕；底栏（列表/音质/码率/音量）加一条分隔线。
- 队列行封面 40px、圆角 10、当前行红色渐变底。
- 音质说明改中文：`（无损, 已降级）`，不再直出 `lossless`；`failureText()` 收口英文错误（not found → 「没找到这首歌，可能已下架或需要换一首」）。

画像与不喜欢（S6）：
- 摘要里的数字/百分比自动加粗（`esc(...).replace(/(\d+(?:\.\d+)?%?)/g, '<b>$1</b>')`）。
- 三个指标改独立小卡；「看完整画像 →」改胶囊按钮。
- 队列 ✕ 标题改成「移出队列（没评过级的歌会顺手记一次不喜欢）」，hover 变红；播放条 ✕ 仍是「不喜欢」：CDP 实测点它 → 队列 30→29、自动跳下一首、「不再推荐」toast。

验证：
- CDP：播放/暂停/下一首 `playing false→true→index 0→1→false`；不喜欢后 `queue 30→29`、`current 够钟→初恋`。
- `node scripts/check-panel.mjs` 全过；`node --test` 54/54；1600 / 1100 两档截图无溢出。
- 新增 `VERIFY.md`：S3-S6 的人工验收清单（逐步勾选），地址与启动命令都写在开头。

## 15. S7 装进 DSH desktop profile（2026-10-23）

- 打包：`npm pack` → `ncm-plugin-0.1.0.tgz`（约 237KB，37-38 个文件，含 lib/ui、lib/tools、vendor）。
- 安装方式（和 dsh-push-index 同一条路，不用插件市场）：
  1. tarball 拷到 `~/.dsh/profiles/desktop/packages/ncm-plugin-0.1.0.tgz`（备份了 `package.json.bak-ncm`）；
  2. profile `package.json`：`dependencies["ncm-plugin"] = "file:./packages/ncm-plugin-0.1.0.tgz"`，并把 `ncm-plugin` 追加进 `dsh.profile.bundles`（33 项）；
  3. 用 DSH 自带 pnpm（`C:\Users\19825\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\pnpm\bin\pnpm.mjs`，v11.28.5）在 profile 目录 `install --prefer-offline`：`+ ncm-plugin 0.1.0`，3.5s 完成；其余插件（dsh-pet / genui / billion-context / cc-safety-net / dsh-ops / modsearch）逐个确认还在。
- 登录态迁移：把 `%TEMP%\ncm-demo\session.json`（cookie 937B、账号 喝水去喝水 uid 562295789、历史 220 条）复制到 `~/.dsh/music/session.json`，`cache/tags.json` 复制到 `~/.dsh/music/cache/tags.json`，装上即可直接是登录态，无需重新扫码。
- 待办：用户重启 DSH 后验 V4 真模型（DJ plan）、A1 音质真实切换、A2 切会话不断音、A3 队列操作；结论回填本文件与 PLAN §6.4。

## 16. S7 真机（DSH desktop profile）验证记录（2026-10-23）

装好后首次启动崩溃：`web boot: 1 entry did not activate` + `ncm-plugin: import failed`，renderer console 最后一行是 `client-modules: duplicate factory registration for "@doitian/dsh-music" (bundle executed twice without invalidate?)`。

- 根因：fork 保留了基座的 client 模块 id。宿主按**包名**加载 client、按**模块 id** 去重，`id` 与包名不一致时同一 bundle 执行两次，第二次注册抛错，web boot 失败。
- 修复：`lib/client.js` 的 `id` 改为 `'ncm-plugin'`（必须等于包名），版本 0.1.1，重新打包并重装进 `~/.dsh/profiles/desktop`。
- 卡巴斯基只报了「勿扰模式 已开启/已关闭」，没有任何拦截记录；当时的 `spawn EPERM` 是我自己起了第二个 DSH 实例导致的，退出重启后恢复。

真机实测（DSH GUI 端口 64456，dataDir `C:\Users\19825\.dsh\music`）：

- `GET /music/panel` 200；`/music/health`：panelContract 2、authenticated、账号 喝水去喝水 uid 562295789 VIP、13 工具齐全、audio last hires FLAC 1,829,357 bps。
- **V4 通过**：默认 session model 是 `deepseek-official/deepseek-flash`，该路由没有凭据（`MISSING_CREDENTIAL: no API key for provider route "deepseek-official"`），DJ 自动降级 heuristic。在面板里把 DJ 模型 pin 到 `deepseek-account/deepseek-flash` 后，`POST /music/api/dj/test` 返回 `{source:'model', route:'deepseek-account/deepseek-flash', vibe:'深夜emo的克制伤感', picked:['富士山下 — 陈奕迅']}` —— **真模型出 plan 成功**。
- **A1 音质档**：`POST /music/api/quality {level:'exhigh'}` → `served:'exhigh', br:320000, type:'mp3', downgraded:true`；再切回 `hires` 恢复正常。
- **A2 切会话不断音（机制层）**：无任何页面打开时，`/api/state.reported` 的 position 在 6 秒内前进 6499ms（引擎在壳里，不依赖页面）。
- 队列 A3：`insert` 200（下一首插入成功）、`remove` 200，均在真机接口上验证。

## 17. GitHub 同步方式（本机 git push 不可用）

这台机器 `github.com:443` 不通（`api.github.com` 通），所以 `git push` 全部失败；另外卡巴斯基做了 TLS 中间人，Node 的 `fetch` 默认校验失败（`UNABLE_TO_VERIFY_LEAF_SIGNATURE`）。

同步流程（脚本临时写在 `%TEMP%\ncm-upload.mjs`，需要时重建）：

1. `git ls-files` 列出全部受版本控制的文件（`.reference/` 已在 `.gitignore`）；
2. 逐个 `POST /git/blobs`（base64）→ `POST /git/trees`（全路径条目，无 base_tree）→ `POST /git/commits`（parent = 远端 main）→ `PATCH /git/refs/heads/main`（force）；
3. 运行时加 `NODE_OPTIONS=--use-system-ca`，让 Node 信任系统证书（卡巴斯基根证书）。

仓库：<https://github.com/harehareya66/music-ai-netease>（main）。最近一次同步 commit `d64edbe`，83 个文件。

## 18. P0 预验结论（2026-10-23，六块优化的开工前置）

三件事都验证过，结论写进 `PLAN.md` §6.5，这里存证据。

### ① 壳的版本
`ELECTRON_RUN_AS_NODE=1 "...\DeepSeek Harness.exe" -e "console.log(process.versions)"`：
`electron 44.7.0 / chrome 152.0.7977.130 / node 24.21.0`；本机 Edge 155.0.4283.62。
Document PiP 自 Chromium 116 起支持，API 在；Electron 是否真开原生窗口必须在渲染进程里点一次才能确定，headless Edge 不能当证据 → 留到 P5 首步实测，降级链路已在 PLAN §6.5 写明。

### ② 主题
`app.asar` 里 `@deepseek-ai/dsh-client-ui-theme` 的 README 明确：feature plugin 用 `ctx.theme` 拿快照（`preference` light/dark/system、resolved、`fontSizes`、`fontFamilies`、`revision`），变化走 `theme/change`；页面侧公开令牌前缀 `--dsw-*`。
我们的 `lib/client.js` 现在 `inject = ['slots','locale']`，panel 是 `h('iframe',{src:panelUrl()})`，页面由插件 HTTP 服务提供 → **跨源 iframe 读不到父页 CSS 变量**，必须 client 侧读快照、压成 query 参数 + `postMessage`。定案见 PLAN §6.5。

### ③ 周维度（探针 `%TEMP%\ncm-week-probe.mjs`，真实账号 uid 562295789）
```
type0+allData=true  => code 200, all 100 首, week 0
type0+allData=false => code 200, all 100 首, week 0
type1+allData=true  => code 200, week 100 首, 首条 真夜中のドア 14 次
type0 only          => code 200, all 100 首, week 0
/api/v1/play/record?uid=...        => 400 非 JSON
/api/usertool/play/record?uid=...  => code 404
```
结论：**`type:1` 能拿到本周 100 条（带 playCount，无时间戳）**；`type:0` 拿全部累计。上一周没有端点。周报因此分两栏：本周榜单/次数优先账号，时长/每日/时段/上周对比只用本机历史，缺失就隐藏而不是显示 0。

### 实施排期（用户已批，13 人天）
P0 定案 ✅ → P1 设置与模型底座 2d → P2 二创 v2 2d → P3 AI DJ v2 2d / P4 周报修正 1d（可并行）→ P5 歌词与悬浮窗 2d → P6 安全页与静态检查 1.5d → P7 主题模板 1d → P8 回归发布 1d。

## 19. P1 设置与模型底座（2026-10-23）

### 做了什么
- **新建 `lib/settings.js`**：`normalizeSettingsPatch()`（模型成对、音质 6 档、scrobble 三态、dj.batchSize 1-20、autoExtendBelow 0-50、ui.template auto/dark/light、fontScale 0.85-1.3；未知键记 issues）、`preferredModel()`（settings → 会话默认模型 → null）、`modelCatalog()`、`effectiveModel()`（再回落 `resolveRoute`）、`testModel()`（发「只回两个字：可以」）。
- **`lib/session.js`**：settings 增 `model:{provider:'',model:''}`（空 = 跟随会话）与 `ui:{template:'auto',fontScale:1}`；旧的 `djProvider/djModel` 保留为镜像，写 model 时同步。
- **一条模型路由**：`lib/index.js` 里 AiDj 的 model、`lib/features.js` 的 `remix()` 都改走 `preferredModel()`，不再一个读 `dj.*`、一个读 `config.remix.*`；`config.remix` 只作最后回落。
- **路由**：`GET/POST /music/api/settings`、`POST /music/api/settings/model-test`、页面 `/music/settings`（`PAGE_NAMES` 加 `settings`）；`#settingsView()` 返回 settings/agentDefault/catalog/catalogError/effective/write/dataDir。
- **页面 `lib/ui/settings.html`**：四块——模型（跟随 DSH / 固定某模型 + provider/model 联动 select + 测试按钮）、播放（音质 6 档、播放上报 跟随/开/关）、外观（模板 + 字号 85%-130%，P7 接令牌）、数据与安全（dataDir、写歌单、账号、入口链接）；保存走 POST，issues 逐条提示。面板 feature-nav 加「设置」。
- **测试**：`test/settings.test.mjs` 4 例 + `test/plugin.test.mjs` 设置用例（页面 200、GET 初始形状、POST 持久化与 effective.source、非法 model 400、无 llm 时 model-test ok:false），共 **59/59**；`node scripts/check-panel.mjs` 通过。
- **preview 实测**：POST `/api/settings` → 200，`effective.source:'settings'`；`/api/settings/model-test` → 200 返回文本；截图 `%TEMP%\settings-page.png`、`settings-1100.png`。
- 视觉两点：单选按钮改自绘（空心 / 红圈红点），字号 range 用 `accent-color` 跟随主题红；右上角只显示「已保存」。

### 为什么这么做
P0 定案里「模型两套配置」是二创报「没有可用的模型」的根因；把选择收口到一处后，DJ 与二创共享同一条路由，页面上也能直接看到「现在实际用哪个模型」。

### 踩坑
- 测试 helper `plugin.call(url, method, body)` 是位置参数，先误传对象导致 404；已改。
- 带 SSE 的页面不能加 `--virtual-time-budget` 截图（永远不结束），统一用 CDP 脚本截。
- preview 旧进程会残留占端口，重启前先确认端口释放。

## 20. 侦探：为什么「驴头不对马嘴」+ 假模型自证（2026-10-23）

用户反馈：选中的歌词与输出的诗对不上；无论哪首歌/哪几句/整首，输出都是同一首；藏头不该手输文字。

- **同一首诗的根因**：预览服务器 `scripts/preview.mjs` 的假模型是一段**写死的诗**（`风从西边来的时候…`），完全不看输入。现在改成「按输入回声」：改诗模式逐行回显你这次选中的歌词（最多 7 行），藏头模式用给定的首字逐字生成，第一行明确写「预览假模型：只为验证管道」。同一接口四次调用已能产生四种不同输出。
- **真实的提示词缺陷**（换真模型也会差）：`lib/features.js:501 buildRemixPrompt()` 只把 `source.text` 塞进一句固定指令，不带歌名/歌手、不带全词上下文、不做任何分析；`lib/core/lyric.js:171 validateRemix()` 只查空/超长/行数/是否中文，查不出「和原词无关」。
- **藏头设计错位**：把「藏头要藏什么」做成手输框，既不是从选中歌词来，也不校验每行首字是否真的拼出那句话；3 行选中 + 4 字藏头时更没有约束。

## 21. P2 二创 v2：先读再写、可量化、藏头来自选中行（2026-10-23）

用户反馈「选的歌词和输出驴头不对马嘴，所有歌都输出同一首诗，藏头应该是选歌词而不是打字」，核查后三条都成立：

- **同诗**：`scripts/preview.mjs` 的假模型是写死的七行诗，完全无视输入 —— 这解释了预览里「哪首都是它」。已改成回声式假模型（只用于验证管道，首行标明「预览假模型」）。
- **跑题**：`buildRemixPrompt` 旧版只把选段塞进一句固定指令，没有歌名/整首背景/分析，也没有任何检查。现在分两段：
  - `buildAnalysisPrompt({track,fullText,selectedText})` → 「情绪 / 意象 / 叙事」三行；
  - `buildRemixPrompt({mode,track,selectedText,fullText,lineCount,analysis,style,targetChars,extra})` → 带整首作背景、选中行数、analysis、硬约束（行数≈原文、复用原词 ≥3 处、不整句照抄、不写元话语、翻译输出英文）。
- **可检查**：`lib/core/lyric.js` 新增 `normalizeForCompare` / `bigrams` / `overlapStats(source,answer)` / `extractHeads` / `acrosticReport(answer,targetChars)`。`features.remix()` 返回 `analysis / metrics{overlap,shared,total,echoes} / acrostic{ok,wanted,lines,mismatches} / warnings / retried`；批式路径在 `overlap < MIN_OVERLAP(0.15)` 或藏头错位时带纠正提示重试一次。
- **藏头**：目标默认取**选中行首字**（`acrosticTarget(headChars, head, selectedLines)`），输入框只是覆盖入口，旁边加「用选中行首字」按钮；`headChars` 由页面传服务端，两个 remix 端点都读。
- **页面**：右侧加「AI 怎么读这段」卡 + 一行 meta（重合度 / 复用 / 藏头是否对上 / 重试 / 模型 / 发送行数）+ warnings 红字；徽标对 `preview/*` 路由标「预览假模型（只验管道）」。
- 顺手修：选了行再点模式按钮原先会 early-return 没反应，现在同模式但有选中时按选中重跑。

## 验证
- `test/remix.test.mjs` 8 例（归一化/双字/重合度、首字、藏头报错、目标来源、两个 prompt 的硬约束）；全部 **68/68**。
- API：`POST /api/lyric/remix` 两段不同 selection → 文本不同、analysis 不同、metrics `0.44 / 0.56`、`retried:false`；藏头 `targetChars:"零固固"`、`acrostic.ok:true`。
- CDP（页面）：选第 2/5/8 行（5 行）→ 点「改写成诗」→ `本次发送 5 行`、分析卡「这 5 行…」、meta `与原词重合 68% · 模型 preview/preview-model`；切「藏头」→ 输入框自动填 `零飘你我载`、meta `藏头对上了「零飘你我载」`。截图 `design/shots/mvp/lyric-analysis.png`、`lyric-acrostic.png`。

## 22. P3 AI DJ v2：每批歌说得出为什么，场景可交给 DJ（2026-10-24）

用户原话：「AI DJ 看不出作用、能加歌但不给推荐理由，应该和场景/画像联动」。三处一起改：

- **理由生成**（`lib/dj.js`）：`reasonForPick(track,{topArtists,terms,currentArtists})` 按优先级拼最多三段——boost（你刚说想多听这类 / 尽量避开你不想听的）、口味（你常听 X；没有就「接着 X 听」）、来源标签（`ORIGIN_LABEL`：按你说的搜到 / 你红心过、有一阵没听 / 私人 FM / 和你最近听的歌相似 / 每日推荐 / 新歌速递 / 榜单）、brief 命中（歌名/艺人有「X」）。
- **批次摘要**：`summarizePicks({tracks,terms,prompt,source,route})` → `{summary,mix}`，例如「按「深夜 emo，别太吵」挑了 5 首：和你最近听的歌相似 3 首、按你说的搜到 2 首；容祖儿 占 3 首；模型没连上，用相似/榜单/口味排序」。
- **贯通**：`#parseAnswer` 保留模型给的 `why`；`plan()` 统一产出 `tracks(带 reason) / reasons[{id,name,reason}] / summary / mix`，`topUp()`/`start()` 写进 `player.dj.lastPlan`；`/api/dj/test` 也返回 summary 与 reasons。
- **界面**：面板 DJ 卡多一行 summary + 折叠「▸ 为什么是这些歌」（每条歌名 + 理由，最多 8 条）；`music_dj` 工具的返回与 render 也带 summary 和逐条「— 理由」；`/music/health` 的 dj 段加 `summary`/`reasons`。
- **场景联动**：场景页草稿工具栏新增「交给 DJ 接着放」（title 提示会替换当前队列）→ `POST /api/dj {enabled:true,start:true,prompt:brief,count:12}`，成功 toast「AI DJ 已接手：按这句场景挑 12 首，去播放器看」，失败页内 errorbar；按钮纳入 `setActionsDisabled`。

## 验证
- `test/dj-plan.test.mjs` 6 例（理由优先级、来源标签、brief 命中、空输入、出处分布+艺人、无 brief/heuristic 文案）；全部 **74/74**。
- 预览（假模型 → model tier 降级 heuristic，正好验降级文案）：`POST /api/dj {replan:true}` 后 `summary`「按「深夜 emo，别太吵」挑了 5 首：和你最近听的歌相似 3 首、按你说的搜到 2 首；容祖儿 占 3 首；模型没连上，用相似/榜单/口味排序」、`reasons` 逐条有理由、`mix {similar:3,prompt:2}`；`{start:true,count:12}` 把队列替换成 12 首。
- CDP：面板点「开始 DJ」→ 摘要行出现、展开折叠看到 5 条「歌名 — 理由」；场景页（深链生成 12 首）点「交给 DJ 接着放」→ toast 出现、队列变成 DJ 的 12 首。截图 `design/shots/mvp/panel-dj-why.png`、`scene-to-dj.png`。

## 23. P4 周报修正：本周榜单走账号，时间维度只认本机（2026-10-24）

按 P0 定案（`PLAN.md` §6.5）落到代码：

- **取数**：`lib/netease.js` 的 `playRecord(uid, {type})` 支持 `type:1`（本周 100 首，带 `playCount`，无时间戳）；新增 `weekRecord(uid)`，返回 `{weekData, code}`，为空回退 `allData`。
- **合并**：`lib/core/report.js` 新增 `applyAccountWeek(report, account)` —— 账号榜可用时替换 `topTracks`（≤7）、置 `topSource:'account'`、挂 `account{available, weekKey, plays, tracks, source}`；**时长/每日分布/时段/compare 一律不动**（账号没有时间轴）；本机 `plays===0` 且账号榜可用时，`text` 换成「本周本机没有播放记录；账号本周榜显示 N 次播放、M 首（不含时间），榜单在下面。」
- **选择**：`lib/features.js` 的 `report()` 只在「目标周 = 本周」且账号可用时合并；`accountWeekCache` 10 分钟；`#reportSource()` 给「账号本周记录 + 本机播放历史（榜单来自账号，时长/每日分布来自本机）」。
- **缓存**：`REPORT_CACHE_VERSION = 3`，老形状的 `session.json` 周报缓存自动作废重算（踩过坑：旧缓存让页面一直显示旧榜/未知艺人）。
- **页面**（`lib/ui/weekly.html`）：`#topSource` 行写榜单来源；本机 0 播放时四个数字卡显示「—」并各写原因（本机没记录 / 账号不含时间算不出新歌率、跳过率）；单曲循环卡解释「账号记录只有累计次数、没有时间轴」；每日图提示「本机这一周没有播放记录；账号记录不带时间，画不出每日分布」；峰值/常听时段写「本机没有记录 / 需要本机记录」；分享文本带来源。
- **工具**：`weekly_report` 的返回与描述带榜单来源，账号模式无 loop 时明说原因。
- 坑与修：`#accountWeek` 曾用 `this.api.normalizeTrack`（模块导出，不是实例方法）→ 账号榜显示「未知艺人/无封面」，改为直接 `normalizeTrack(entry.song)`；CDP 截图默认 500×320，需 `Emulation.setDeviceMetricsOverride {width:1600,height:1150}`，且带 SSE 页面不能用 `--virtual-time-budget`。

## 验证
- `test/report-account.test.mjs` 4 例（替换榜单保留时间维度、最多 7 条、不可用回退、不改原对象）；全量 **78/78**。
- 真实账号（uid 562295789）：`GET /api/report?week=this&refresh=1` → `topSource:'account'`、`account{plays:235,tracks:100}`、top1「真夜中のドア〜stay with me」14 次、本机 `metrics{hours:1.2,tracks:28,newTracks:14,skipRate:5.2,plays:55}`、`daily[16,21,25,8,0,0,0]`。
- 账号-only 数据集（`%TEMP%\ncm-acct`，清空 history）：四卡「—」、循环卡与每日图均为说明文案、榜单来自账号、`text` 为账号口径；上周无账号来源且本机为空 → 整页空态。
- 截图：`design/shots/mvp/weekly-account.png`、`weekly-account-only.png`。

## 24. P5 悬浮歌词窗（2026-10-24）

用户要「像网易云那样的桌面悬浮歌词窗，可以取消」；P0 定的降级链路：Document PiP → `window.open` 独立小窗 → 页内浮层（三层都不碰播放内核）。

- **新页面** `lib/ui/lyric-window.html`（`/music/lyric-window`，`PAGE_NAMES` 加 `lyric-window`）：上一行 / 当前行（红色）/ 下一行，底部上一首、播放暂停、下一首、歌名艺人、关闭；每秒 800ms 轮询 `/api/state`，按 `reported.position + 距今时长` 推进高亮；歌词只在换歌时拉 `/api/lyric`，并过滤「作词/作曲/原唱…」这类制作人员行（开头无前缀的纯大写人名也掐掉）。
- **打开方式**：面板「详情/歌词/画像」页签右侧新增「悬浮歌词窗」按钮；浮空岛新增「歌词」按钮（窄屏只留图标）。两者都优先进 `documentPictureInPicture.requestWindow({width:560,height:320})`，把页面 HTML 搬进 PiP 窗口前先注入 `window.__NCM_BASE__`（PiP 的地址是 `about:blank`，页面自己推不出 BASE）；PiP 不可用就 `window.open` 独立窗（带 `?base=`），再被拦就退到面板内 360×210 的浮层 iframe（再点一次关闭）。
- 关窗不影响播放；窗口里的播放/切歌按钮走 `POST /api/control`，与面板同一份状态。
- 修过的两个坑：页面读 `data.lines` 应为 `data.lyrics.lines`；PiP 里 `location.pathname` 是 `about:blank` 导致 API 拼成 `/api`，必须注入 BASE。

## 验证
- `test/plugin.test.mjs` 新增 1 例（`/music/lyric-window` 200、含「歌词」、不含写歌单端点）；全量 **79/79**；`check-panel` 通过（新页面内联脚本语法在检查范围内）。
- Edge（Chromium 152）CDP 实测：面板点「悬浮歌词窗」与浮空岛点「歌词」都会新增一个 `about:blank` 顶层窗口，页面标题「歌词」，当前行随播放推进（`RYBERG…` 制作人员行已被过滤，播放后当前行变 `And I'll be waiting in the shadow of the sun.`，上一行 `原唱：Max Elto` 之后也过滤）；暂停时粉红色高亮停在当前行。截图 `design/shots/mvp/lyric-window-play.png`、`lyric-window-panel.png`。
- 待真机：DSH 桌面壳（Electron 44）里 Document PiP 是否允许由壳决定，若不支持会自动落到 `window.open` 小窗；这一条留到 P8 装包后确认。

## 25. P6 安全与权限页 + 源码静态检查（2026-10-24）

用户要求「安全页要说清账号安全，并做静态测试」。这一页分两层：**说清数据流向**（不是文案，是读真实状态）+ **每次打开都重新扫源码**。

- 新建 `lib/security.js`：`auditSource({files})` 四条检查——`no-eval`（无 `eval` / `new Function`）、`outbound-hosts`（源码里的 URL 只允许 `music.163.com` / `interface.music.163.com` / `s.music.163.com` / `*.music.126.net` / 本机回环）、`cookie-not-logged`（日志语句不含 cookie / MUSIC_U）、`no-child-process`（不 spawn 进程）；注释行跳过（图标来源链接曾被误报）。`collectSources(libDir)` 跳过 `vendor/` 与 `node_modules/`；最多缓存 60 秒。
- `buildSecurityReport({dataDir,settings,write,model,session,now})` 产出：`storage{dataDir,session,cache,probe}`、`account{signedIn,nickname,uid,cookieChars}`、`outbound[]`（网易云 API / 音频 CDN / 模型服务，各带「带走什么」）、`permissions{read/write}`、`model{provider,model,source}`、`checks + checksSummary`。
- `lib/router.js`：`PAGE_NAMES` 加 `security`，`GET /api/security` 用 `this.api.authenticated/account`（不是 store）；页面 `GET /music/security`。
- `lib/ui/security.html`（约 330 行）：账号与本机数据（cookie 只显示长度、session 权限、数据目录、模型来源）、数据存在哪里（3 个文件 × 是否出网）、什么会出网（3 行 × 带走什么 × 状态）、插件能做什么 / 不会做什么、源码静态检查（4 条 + 重新检查）、链到设置/检查台/播放器；1100 单列。
- 设置页「数据与安全」卡加「安全与权限 →」入口。
- 踩坑：Windows 没有 POSIX 权限位（`chmod` 只切只读），`session.json` 恒 `666` → 报告加 `windows` 标记，文案改「文件在用户目录下，权限位不生效」，`private` 在 Windows 下视为 true；`store.account` 不存在 → 改用 `this.api.authenticated/account`；`security.js` 自己的注释里 `https://lucide.dev` 被当成出网请求 → 跳过注释行。

## 验证
- `GET /music/api/security`：`checksSummary 4/4 全过`、`signedIn true`、`喝水去喝水`、cookie 937 字符、session 144 KB。
- 页面 `GET /music/security` 200；1600/1100 两档无横向溢出，检查 4 条全绿。截图 `design/shots/mvp/security.png`、`security-1100.png`。
- 全量 **80/80**（新增 `/music/security` 200、`/api/security` 结构 4 条检查、报告不含 cookie 值）。

## 26. P7 主题模板与字号（2026-10-24）

设置页外观卡真正生效：模板 auto/dark/light，字号 85%–130%，保存即生效。

- **桥**：`lib/client.js` 新增 `startThemeBridge(ctx)`——读壳上的 `data-ds-dark-theme`（没有就看 `prefers-color-scheme`），变化时（MutationObserver + 5s 轮询去重）`POST /api/theme {resolved}`；插件内存里 `hostTheme` 存着，`GET /api/theme` 返回 `{template, scale, host, effective}`，`effective = template==='auto' ? host||'dark' : template`。
- **页面**：新增 `lib/ui/theme.js`（路由 `/music/theme.js`），九个页面在 `<title>` 后引它；拿到 `/api/theme` 后给 `<html>` 打 `data-ncm-theme`、`data-ncm-template` 与 `ncm-light`，并 `body.style.zoom = scale`。设置页保存后直接调 `window.__ncmThemeRefresh()`，其它已开标签页在 visibilitychange 时刷新。
- **浅色怎么做的**：这些页面是按深色手调的颜色（几十处硬编码 hex），只换 CSS 变量会留一半深色 chrome。方案是把内容层整体 `filter: invert(1) hue-rotate(180deg)`，再把 `img/video/canvas` 反向再筛一次（双重反转=原色，封面不变负片），`body` 背景直接给浅色，浮空岛（`.ncm-island`）排除在外保持深色。实测两页（画像/周报/曲库）红仍是红、灰阶仍是灰阶、封面正常。
- **口径**：播放器面板（基座 `panel.html`）继续跟 DSH 自身的 `data-theme`，不吃这里的模板；字号只作用于插件独立页，避免把基座播放器布局改坏。

## 验证
- API：`GET /api/theme` 默认 `{template:'auto',effective:'dark'}`；POST `{resolved:'light'}` 后 `host.resolved:'light'、effective:'light'`；设置 `ui.template:'dark'` 后 `effective:'dark'`；`scale:1.2` 透传；非法 resolved → 400。
- 页面（CDP，1600×950）：`theme:light tmpl:auto zoom:1`（画像页浅色）、`theme:dark tmpl:dark`（强制深色覆盖壳）、`theme:light tmpl:auto zoom:1.2`（周报放大 120%），三例 `scrollWidth===clientWidth` 无横向溢出。截图 `design/shots/mvp/theme-light.png`、`theme-light-scale.png`。
- 全量 **81/81**（新增主题合并用例）。

## 27. P8 回归与 0.2.0 发布（2026-10-24）

把 P1–P7 打包成可安装版本。

- 版本 `0.2.0`（tarball 264 KB，含 `lib/ui/theme.js`、`security.html`、`lyric-window.html`）。
- 回归（preview 全新进程）：十个页面 `panel/library/taste/weekly/scene/lyric/settings/dev/security/lyric-window` 全 200；八个接口 `state/taste/report/library/security/theme/dev/quality` 全 200；测试 **81/81**；`check-panel` 通过（九个页面的内联脚本都能编译）。
- 装进 `~/.dsh/profiles/desktop`：`packages/ncm-plugin-0.2.0.tgz` + `dependencies["ncm-plugin"]="file:./packages/ncm-plugin-0.2.0.tgz"`，用 DSH 自带 pnpm `install --prefer-offline` → `ncm-plugin 0.2.0`；确认 `node_modules/ncm-plugin/package.json` 为 0.2.0、`lib/client.js` 的 id 仍是 `ncm-plugin`（= 包名，崩溃那条教训）。
- 需要重启 DSH 才能让运行中的 GUI 加载 0.2.0（当前进程里还是 0.1.1 的模块实例）。重启后先看 `/music/dev`（检查台）与 `/music/security`。
- 发布：本地 `git tag v0.2.0`；GitHub 仓库 `harehareya66/music-ai-netease` 用 REST API 同步到 `96deb21`（push 443 仍不通，脚本 `%TEMP%\ncm-upload.mjs`，需 `NODE_OPTIONS=--use-system-ca` 绕卡巴斯基 MITM）。
- 安装副作用：profile 里 `billion-context` 由 pnpm 顺带从 0.1.201 升到 0.1.204（同一 semver 范围），与本插件无关。

## 28. 二创先配置再生成 + 歌词挂件（2026-10-25）

### 二创：选类型 → 写要求 → 生成
- `lib/ui/lyric.html`：点模式按钮现在只切换写法（标题/提示/藏头输入框跟着变），**不再自动调模型**；右侧新增「生成要求」文本框（可空）+ 四个快捷词（更口语 / 押韵 / 保留意象 / 更克制），右下按钮文案 `生成`（有结果后变 `重新生成`）。`loadLyrics()` 只渲染占位，不再自动二创。
- 请求体带 `extra`（≤200 字）；`lib/router.js` 两个 remix 端点读 `body.extra`（≤400 字）；`lib/features.js#remix` 新增 `extra` 参数，`buildRemixPrompt({..., extra, fix})` 把「用户这次的要求」与重试时的「上一版的问题」分成两段，避免重试提示被用户要求覆盖。
- 单测：`test/remix.test.mjs` 新增 1 例（只给 extra / 只给 fix / 两者同时，断言两段互不串）。

### 歌词挂件（lib/ui/lyric-window.html 重写）
- 悬停出设置面板：字号 A−/A+（14–40px）、行数 1/3/5、透明度 35–100%、锁定、关闭；点齿轮可固定面板，鼠标移开自动收。
- 锁定：隐藏控制条与设置、禁用拖动、只留歌词和一个可点的锁角标（点它解锁）；设置存 `localStorage('ncm-widget')`。
- 拖动：顶部细条与歌词区设 `-webkit-app-region: drag`（Electron/PiP 窗口由系统拖），按钮/面板 `no-drag`。
- 页内浮层模式（`panel.html#openLyricsOverlay` 重写）：父页面接管拖动（pointer 事件移动 fixed 盒子），顶部「锁定」按钮切到 `iframe.pointer-events:none` —— 这时点击直接落到下面的页面，是浏览器里能实现的「不挡操作」；iframe 内锁定会 postMessage 通知父页面同步。
- 边界（已实测/已告知用户）：OS 级点击穿透需要主进程 `setIgnoreMouseEvents`，插件拿不到；PiP/独立窗外面的桌面点击无法穿透，只有页内浮层模式可以。

### 验证
- CDP：二创首屏 `body` 为「先选一种写法，再点生成」，选「翻译」后不生成；写要求后点生成，`meta` 显示发送行数；服务端 prompt 含「【用户这次的要求，务必满足】」。
- 挂件 560×320：`hover` 时 panel opacity 1、chrome 1，移开归 0；A+ 后 `--font:24px`、行数 5 → `#stage` 5 行；锁定后 `data-locked=1`、chrome opacity 0、点锁角标可解锁。
- 浮层 1600×950：`openLyricsOverlay` 创建 380×230 盒子；点「锁定」→ `iframe.style.pointerEvents='none'`、按钮文案「已锁定」；再点恢复 `auto`。截图 `design/shots/mvp/{widget-settings,widget-locked,overlay-locked,lyric-config}.png`。

## 28. 悬浮歌词改成「壳级挂件」，并把默认背景真正做透明（2026-10-24）

用户三条反馈都成立：只能留在音乐页、黑框不透明、锁定和 × 挤在一起。改法：

- **跨面板/跨工作区**：之前浮层是加在播放器 iframe 里的，面板一卸载就没了。现在 `lib/client.js` 在**壳文档**上挂一个 fixed 的 iframe（`mountLyricsWidget()`）：
  - 面板「悬浮歌词窗」与浮空岛「歌词」按钮先 `postMessage({type:'ncm-open-lyrics',url})` 给 `window.parent`；壳收到就挂起来并回 `ncm-widget-mounted`；280ms 没回音才退回原来的 PiP / 弹窗。
  - 挂件可拖动（顶部 24px 抓取条）、可拖右下角改大小，位置/尺寸存 `localStorage('ncm-widget-shell')`。
  - 关掉音乐面板、切到聊天/文件/设置，歌词还在。
- **默认透明**：`embed=1` 时背景默认 `none`，`html/body/iframe` 全部透明，只靠文字阴影保证可读；设置里加「背景：透明 / 毛玻璃 / 卡片」三档，透明度滑条只作用于歌词文字（45%–100%）。独立窗口默认仍是卡片（否则桌面上一片字会糊）。
- **控制条不重叠**：控制条改成单行 flex（上一首 / 播放 / 下一首 / 歌名 / 齿轮 / 锁 / ×，`gap:6px`），不再绝对定位；设置面板默认收起，点齿轮才钉住；锁定后控制条与设置 `visibility:hidden`，只留歌词 + 右上角解锁小锁 + 「已锁定」提示。
- **锁定的真实效果**：挂件锁定后 iframe `pointer-events:none`，鼠标事件直接落到底下的面板上；壳另外在右上角保留一个解锁按钮（因为它不在被穿透的 iframe 里）。这条是「页面级穿透」，不是操作系统级：真正的桌面置顶/穿透要宿主窗口 API（`setIgnoreMouseEvents` + 置顶），插件拿不到。
- 验证：本地 harness（`%TEMP%\ncm-shell-harness.html`，花底模拟桌面）+ CDP：透明状态背景完全透出；悬停只出控制条；点锁后 `pointer-events:none`、外壳解锁徽标出现；点徽标恢复。截图 `design/shots/mvp/widget-transparent.png`、`widget-hover-chrome.png`、`widget-locked.png`。
- 测试 **82/82**（新增挂件协议断言：`ncm-widget-lock/close/unlock`、`data-locked`）。

### 28.1 壳级挂件的真实代码验证（不是只画个图）
- 为了能测 `client.js` 里的 `mountLyricsWidget()`，把 `exports.mountLyricsWidget` 也导出了（壳实际不用，但测试台可以直接调）。
- `%TEMP%\ncm-client-harness.html`：stub `window.__ModuleLoader__.load` 捕获 factory，用极简 React stub 执行**真实的** `lib/client.js`，再 `mountLyricsWidget().open(absoluteUrl)`；花底模拟其他面板。
- CDP 结果：挂载成功、拖动后位置变化、子页点锁 → 壳把 iframe 设成 `pointer-events:none` 并显示解锁徽标（`locked=1`）、点徽标恢复、子页点 × → 壳移除节点。截图 `design/shots/mvp/widget-transparent.png`、`widget-hover-chrome.png`、`widget-locked.png` 就是这次跑出来的。
- 说明：文件协议下 `localStorage` 不可写（位置记忆在 DSH 的 http 源下才生效），测试台忽略这一项；关闭音乐面板后挂件仍在，这一点只能在真实 DSH 里验（重启后）。

## 28. 悬浮歌词：DSH 内挂件 + Windows 桌面窗（2026-10-24）

用户要两样东西：① DSH 内部的悬浮歌词，能跟到任何工作区；② 真正浮在桌面上的歌词窗。

### DSH 内部挂件（`lib/ui/lyric-window.html` + `lib/client.js`）
- 挂到**壳文档**：`lib/client.js` 的 `mountLyricsWidget()` 在 `document.body` 上挂 fixed 容器 + iframe，面板/浮空岛只发消息请求打开（`ncm-open-lyrics`），所以离开音乐页也还在。
- 透明：`?embed=1` 时强制 `bg=none`（即使 localStorage 里存过 `card` 也不盖黑底）；锁定态 `html[data-locked='1'] .widget{background:transparent!important}`。
- 「远离时消失、靠近时显示」：锁定后控制条整体隐藏，解锁徽标默认 `opacity:.16`；`client.js` 在锁定期间监听 `mousemove`，只在光标进入右上角 90×64 区域时把徽标亮到 1。未锁定时控制条只在 hover 时出现。
- 拖动/缩放：24px 顶部拖动条 + 右下角缩放把手，位置尺寸存 `localStorage('ncm-widget-shell')`。
- 点击穿透：锁定时 iframe `pointer-events:none`，事件落到底下页面；页内浮层用 `pointer-events:none`。
- 验证：`%TEMP%\ncm-client-harness.html` 直接执行真实的 `lib/client.js`（stub `__ModuleLoader__` + 极简 React），CDP 实测打开/拖动/锁定/解锁/关闭全通。

### Windows 桌面窗（`lib/desktop-lyrics.ps1` + `lib/desktop-lyrics.js`）
- 真的独立窗口（WinForms + `TransparencyKey=Black`），`TopMost`，可拖；右键菜单：字号 ±2 / 锁定（点击穿透）/ 打开播放器 / 关闭；双击歌词区切换锁定。
- 数据链：Node 侧 `startPump()` 每 700ms 读 `/api/state`、换歌时读 `/api/lyric`，算好「标题 + 当前 3/5 行」写进 `desktop-lyrics.content.json`；PowerShell 只读这个文件画字。**不能用 PowerShell 直接请求**：Windows PowerShell 5.1 会把 UTF-8 JSON 当 ANSI，中文全是问号。
- 启动：`cmd /c start` 拉起 PowerShell（Node detached 直接起会让进程立刻退出），脚本自己把 `$PID` 写进 pid 文件，Node 轮询读回；`.ps1` 必须带 UTF-8 BOM，否则 5.1 按 ANSI 解析中文直接语法错。
- 接口：`GET /api/desktop-lyrics` 状态、`POST {action:'start'|'stop', lines, fontSize}`；设置页「桌面歌词（独立窗口）」卡片可开可关。
- 验证：桌面截图（2880×1800，200% 缩放）确认歌词直接浮在 DSH 窗口上、无黑底；`stop` 后进程与窗口都消失。

### 已知限制
- 桌面窗只支持 Windows（WinForms）；macOS/Linux 需要另写（DSH 内部挂件跨平台）。
- 锁定时文本像素仍会挡住点击（只有透明区穿透）；若要连文字也穿透，需要整窗 `WS_EX_TRANSPARENT`，但那样就无法双击解锁，故保留文字可点。

## 29. 2026-10-24 收尾：悬浮歌词遗留与桌宠参考

用户反馈（当天最后一条）：DSH 内挂件仍然白底不透明；Windows 桌面窗太卡。要求参考 `dsh-pet` 的实现。

### 已查到的桌宠实现（可作为改造模板）
`~/.dsh/profiles/desktop/node_modules/dsh-pet`（v0.3.8）：
- DSH 内：`lib/client.js` 是 React 组件直接注入壳的 slot（不是 iframe），样式用内联 CSS、`pointer-events` 控制命中区 —— 天然没有文档白底。
- 桌面：自带 Electron helper（`runtime/electron-helper/main.js`），`new BrowserWindow({ transparent:true, frame:false, alwaysOnTop:true, skipTaskbar:true, hasShadow:false, enableLargerThanScreen:true })`；`setAlwaysOnTop(true, level)` + `setVisibleOnAllWorkspaces`；**默认整窗点击穿透** `setIgnoreMouseEvents(true,{forward:true})`，渲染端在光标进出身体命中区时 IPC 回来翻转；`topmost-watchdog.js` 定期重新置顶；Electron 由 `scripts/ensure-electron.mjs` 落到 `~/.dsh/electron`（本机已存在 v43.3.0 / electron.exe）。

### 当前实现的两个根因（已定位，未改）
1. **白底**：DSH 内挂件是壳里 `iframe`，`lyric-window?embed=1` 页面自身透明不够，iframe 文档/主题层给了底色；正解是不用 iframe，直接在壳里渲染 DOM。
2. **桌面卡**：WinForms + `TransparencyKey` 整窗重绘 + 700ms 文件轮询（`desktop-lyrics.content.json`），GDI 透明窗口本身开销就大；正解是 Electron 透明窗 + 事件推送 + 命中反转穿透。

### 版本/发布状态
- 0.2.3 已装进 `~/.dsh/profiles/desktop/node_modules/ncm-plugin`，需重启 DSH；`ncm-plugin-0.2.3.tgz`（284,434 B）在工作区根。
- 测试 82/82；GitHub 已通过 REST 同步到 `e85b0c9`（脚本 `%TEMP%\ncm-sync.mjs`，`NODE_OPTIONS=--use-system-ca`）。

## 30. A+B：挂件改壳内 DOM、桌面窗改 Electron（2026-10-25）

用户定案 A+B。两个都换掉，不再修补旧实现。

### A. DSH 内挂件：iframe → 壳内 DOM 组件
`lib/client.js` 的 `mountLyricsWidget()` 重写：
- 直接在壳 `document.body` 里建固定层（纯 DOM，无 iframe、无外链 CSS）。**DOM 天然没有文档底色**，透明不需要再跟 browser 的 iframe 背景打架。
- 文字用 `-webkit-text-shadow` 保证在任意背景上可读；主题跟随 `body[data-ds-dark-theme]`（auto 时深色底给浅色字、浅色底给深色字），也可手动锁定深/浅字。
- 状态来自 `GET /api/state`（1s 轮询，只在挂件打开时跑），歌词按曲目懒加载 `GET /api/lyric`，当前行用 `reported.position + 距上次上报的时间` 推算。
- 交互：顶部 22px 拖动条；悬停出控制条（上一首/播放/下一首/设置/锁定/关闭）；点设置展开字号（14–40）、行数（1/3/5）、背景（透明/毛玻璃/卡片）、文字透明度、深/浅字；参数存 `localStorage('ncm-widget-dom')`。
- 锁定：整层 `pointer-events:none`，点击落到下层页面；只留右上角解锁徽标可点（默认 18% 透明、悬停变亮）。
- 协议不变：面板/浮空岛仍发 `ncm-open-lyrics`，外壳回 `ncm-widget-mounted`（`mode:'dom'`）。

### B. 桌面窗：PowerShell/WinForms → Electron
- 新目录 `lib/desktop-lyrics/`：`main.js`（主进程）、`preload.js`、`index.html`、`package.json`（`type:commonjs`，只作用于该目录）。
- 窗口参数与桌宠一致：`transparent:true`、`frame:false`、`alwaysOnTop:true`（`screen-saver` 层级）、`skipTaskbar:true`、`hasShadow:false`、`resizable:false`、`backgroundColor:'#00000000'`；`setVisibleOnAllWorkspaces`。
- 歌词由主进程每 400ms 拉 `/api/state`（换曲才拉 `/api/lyric`），**只在内容变化时** `webContents.send` 推给渲染进程；渲染端只改文本节点——不再有 700ms 文件轮询 + GDI 整窗重绘。
- 穿透：默认 `setIgnoreMouseEvents(true,{forward:true})`；渲染端在锁定态监听转发进来的 `mousemove`，做解锁徽标命中判定，命中时 `setIgnoreMouseEvents(false)`，移开恢复穿透。解锁后整窗可交互（拖动、按钮）。
- 控制走 IPC（`ncm:control` → 主进程 POST `/api/control`），避免渲染进程跨源 fetch。
- 运行时复用桌宠装的 `$DSH_HOME/electron`（本机 v43.3.0），插件不额外下载；`NCM_ELECTRON` 可覆盖；找不到 Electron 自动回退 WinForms（`NCM_DESKTOP_ENGINE=winforms` 强制）。
- **坑**：DSH 宿主进程带 `ELECTRON_RUN_AS_NODE=1`，直接继承会让 Electron 变成普通 Node、窗口起不来；启动器现在显式剥掉这个变量（以及 `ELECTRON_NO_ATTACH_CONSOLE`）。

### 验证
- DOM 挂件（harness 载入真实 client.js，file:// + 渐变背景）：`background-color: rgba(0,0,0,0)`，无白色方块；悬停控制条正常；点锁定 → `pointer-events:none`、解锁徽标出现；点徽标恢复。截图 `design/shots/mvp/widget-dom-transparent.png`。
- 桌面窗（真实桌面 2880×1800、200% 缩放）：桌面截图里 5 行歌词透明浮在 DSH 窗口上，无黑框；`engine:'electron'`；空闲 6 秒 CPU 0ms、内存约 135MB。截图 `design/shots/mvp/desktop-lyrics-electron.png`。
- `node --check lib/desktop-lyrics.js lib/client.js` 通过；测试仍 82/82（这两处是浏览器/窗口侧，未加 node 单测）。

## 31. 悬浮歌词的两个交互 bug（2026-10-24）

用户截图反馈：DSH 内挂件按钮点不了、底部体型过大与歌词错位、关不掉、拖不动；桌面窗同样。

### DSH 内挂件（`lib/client.js`）
- **命中区**：host 自己 `pointer-events:none`，只有真正可见的部件 opt-in。原先整块 560×190 的透明矩形都在吃点击，所以「看起来是空白，点下去却被挂件接住」。
- **形状贴合内容**：高度按 `行数 × 字号 × 1.42 + 34` 计算（84–360 夹紧），不再固定 190；控制条水平居中，落在歌词下方。
- **拖动**：顶部原来是一条贯穿整宽的 26px 隐形条（同样吃点击），改成 160×22 的居中握把；歌词区不再接收鼠标，页面点击可正常穿透。
- **关闭**：新增常驻 `×`（右上，hover 显示），与解锁徽标分开位置；锁定时 `closeDot` 直接 `display:none`——之前它叠在解锁徽标上，锁定后点到的其实是看不见的关闭键，既解不开锁也关不掉。
- 验证（CDP 真鼠标）：`elementFromPoint` 在空白处返回页面元素而不是挂件；点 `×` 后挂件移除；按住握把拖动 (778,521)→(678,471)。

### 桌面窗（`lib/desktop-lyrics/main.js`）
- **按钮点不了**：renderer 在未锁定态主动 `interactive(false)`，主进程永远忽略鼠标。现在主进程 60ms 轮询真实光标，用窗口几何自己决定 `setIgnoreMouseEvents`（chrome 右下 190×42、拖动条顶部 30、锁定后仅解锁徽标），renderer 的 `ncm:interactive` 只读兼容。
- **坐标对不上**：`getBounds()` 是 DIP，`getCursorScreenPoint()` 在部分 Windows 上给物理像素 → 命中永远算到窗外。`toLocal()` 同时按「point 是 DIP」和「point 是物理」两种解释计算，取落在窗口内的那个（scaleFactor 来自 `getDisplayNearestPoint`）。
- **锁定/解锁**：锁定后只剩右上角 24×24 解锁徽标可点；`Ctrl+Alt+L` 切锁定、`Ctrl+Alt+X` 关窗。
- 验证（DPI-aware PowerShell 真鼠标）：拖动 (240,1012)→(290,972)；点锁定后点 `×` 不关闭（穿透成立）；点解锁徽标后点 `×` 关闭。

### 两个环境坑
- Windows PowerShell 5.1 读无 BOM 的 UTF-8 脚本按 ANSI 解析，中文字符串比较（`MainWindowTitle -eq '桌面歌词'`）永远 false；测试脚本要存成 UTF-8 with BOM。
- `PrintWindow` 在 DPI 虚拟化下截图看起来偏移，容易误判成渲染错位；用 DPI-aware 的 `GetWindowRect` + `CopyFromScreen` 才准。

## 31. 悬浮歌词 0.3.2：命中区、命中反馈、拖动与「两个窗口」（2026-10-24）

用户重启 0.3.0 后反馈：DSH 内挂件是圆角黑卡、按钮点不到、控制条与歌词错位、关不掉、拖不动；桌面端同样拖不动；桌面上像是有两个歌词窗。

- **黑卡**：DOM 挂件把偏好存 `ncm-widget-dom`，其中 `bg:'card'` 是旧版默认 → 升 key 到 `ncm-widget-dom-v2`，旧卡背景不再生效；embed 场景默认 `bg:'none'`。
- **命中区**：host 是 `pointer-events:auto` 的 560×190 矩形，透明区也吃点击 → 改 `pointer-events:none`，只让拖动条/歌词/控制条/关闭点/解锁徽标可交互；高度按 `行数×字号×1.42+34` 紧凑计算（84–360）；控制条水平居中；新增常驻右上 `closeDot`。
- **两个窗**：`lib/panel.html` 与 `lib/ui/mini.js` 请求壳挂件后 280ms 无 ack 就回落 PiP；冷启动时壳里 client.js 挂载慢，于是壳挂件与 PiP 同时出现。回退窗口改为 **1500ms**。
- **桌面拖不动**：Electron 的 app-region 只作用在显式设置的节点，子节点不继承 → `#root/#lines/#lines div` 都设 drag；`#chrome/#unlock` no-drag。主进程未锁定时整窗接受鼠标（原来只认右下 chrome 和顶部 30px），锁定后只认右上 32×32 解锁徽标。
- **坐标/DPI**：`getBounds()` 是 DIP，`getCursorScreenPoint()` 在 200% 缩放下可能给物理像素 → `toLocal()` 同时尝试 DIP 与「物理/scaleFactor」两种解释，取落在窗口内的那个。
- **防重复**：Electron 主进程 `requestSingleInstanceLock()`；启动器在 start 前调用 `lib/desktop-lyrics/kill-stale.ps1`（按窗口标题「桌面歌词」清理上一会话残留的 detached 进程）。
- **快捷键**：`Ctrl+Alt+L` 锁定/解锁、`Ctrl+Alt+X` 关闭。

## 验证
- DOM 挂件（真实 client.js + file:// harness，CDP 真鼠标）：背景 `rgba(0,0,0,0)`、host `pointer-events:none`、空白处 `elementFromPoint` 落在页面上、拖动 (812,590)→(692,510)、点 `closeDot` 可移除、锁定后整层 `pointer-events:none`。
- 桌面窗（DPI-aware PowerShell 真鼠标）：从歌词中部拖动 (366,1012)→(441,1052)；点 × 关闭；锁定后同样拖动位置不变（穿透成立）；点右上 🔓 解锁后拖动恢复；连续 start 两次窗口数恒为 1。

## 32. 悬浮歌词 0.3.3：窗口贴合文字、与浮空岛错开、清掉旧 PiP（2026-10-24）

用户 0.3.2 反馈三件事：桌面窗从「虚拟 — 陈粒」到控制条之间空一大块、看着大且错位；DSH 内歌词挂件和底部浮空岛重叠；音乐页上还留着一份「老歌词」。

- **桌面窗尺寸**：固定 900×174 改成按内容自适应 —— renderer 用每行 `offsetWidth`（`#lines div` 设 `width:max-content; margin:0 auto`）算宽度，按行高之和算高度，通过新 IPC `ncm:resize` 调 `win.setBounds`；宽度夹在 340–900、高度 92–420，窗口左上角锚定、越界会被拉回工作区。
- **与浮空岛重叠**：DOM 挂件默认位置从「右下 72% 高度」改成「水平居中、`innerHeight - height - 132`」，正好落在浮空岛上沿之上；用户拖动过的位置仍按 `ncm-widget-dom-v2` 记忆。
- **旧歌词残留**：`lib/panel.html` 与 `lib/ui/mini.js` 在请求壳挂件前先关闭已有的 Document PiP 窗（`documentPictureInPicture.window.close()`），避免旧版 PiP 浮在壳挂件上面。
- **配套**：`lib/desktop-lyrics/preload.js` 暴露 `resize`；`main.js` 新增 `ncm:resize` 处理器；控制条仍只在悬停时出现。

## 验证
- 桌面窗：720×366 物理像素（200% 缩放下 360×183 CSS）刚好包住 5 行歌词，控制条贴底；`Ctrl+Alt+L` 锁定后穿透、`Ctrl+Alt+X` 关闭仍有效。
- DOM 挂件（1400×820 harness）：位置 (420,538)、高 128，底边 666，浮空岛顶边约 740，两者不再重叠；锁定/解锁、拖动、关闭全部通过。

## 33. 悬浮歌词 0.3.4：先定位根因，再修，并列出回归风险（2026-10-27）

用户要求「先弄清原因，再优化；优化要连带考虑新问题」。三件事的根因与改法：

### 根因
1. **应用端歌词 / 浮空岛重叠**：不是随机错位，是几何算错。浮空岛在 ≥1000px 宽时是单行（实测高 78、距底 18，顶边 = vh-96）；在 <1000px 时换两行（实测高 129，顶边 = vh-147）。挂件默认位置写死 `vh - height - 132`，宽屏下刚好不碰，窄屏就压进岛里 15px。
2. **「老歌词没删」**：不是挂件没更新，是**旧版留下的 Document PiP 窗口**。PiP 是独立 OS 窗口，由旧代码在「壳挂件 280ms 内没确认」时开出来，升级插件不会关掉已存在的窗口；新代码只会在自己再开挂件时关掉本页自有的 PiP。
3. **桌面窗大且错位**：窗口固定 900×174 起步，歌词只占中间；之后虽然按 `offsetWidth` 算过，但 `#lines` 是 flex 容器，子项被拉伸成容器宽，量出来的宽度永远是窗口宽，fit 实际失效；高度用 `scrollHeight` 也吃满窗口。
4. **浮空岛消失/唤不醒**：代码里岛没有隐藏逻辑（`left:50%;bottom:18px` 常驻）；最可能是被旧 PiP 窗口盖住，或页面被切到没有注入 mini.js 的页面。这一条仍缺少「消失时整屏」证据，不硬修。

### 改法
- 挂件默认位置：`vh - height - 172`，按两行岛（129+18+余量）留位；宽屏多留 76px，窄屏留 26px。用户拖过的位置仍记忆，不覆盖。
- 壳内**彻底不再开 PiP / popup**：`lib/panel.html` 与 `lib/ui/mini.js` 的 1.2s 无确认只弹 toast「需要重启 DSH」，不再另开窗；这是重复窗口的根，不是症状。
- 桌面窗：改用 canvas `measureText` 量真实文字宽（不受 flex 拉伸影响），高度按字号×1.42 累加；窗口初始 560×150 起步、首次渲染后 resize 到内容；尺寸写入 `desktop-lyrics.pos.json`，下次直接按上次尺寸开。

### 回归风险（这次先写在这）
- 不再回退 PiP：如果用户没重启 DSH（壳里还是旧 client.js），点「悬浮歌词」只会看到 toast，不会出现任何窗。**这是有意的**：宁可提示重启，也不再制造第二个窗口。
- 旧 PiP 仍在：只能重启 DSH 或手动关一次；新代码不会跨文档去关它。
- canvas 量宽对 emoji/异体字可能偏差 ±10px，所以夹在 320–900 并保留 `max-width:100%` 省略号，不会溢出屏幕。
- 窗口尺寸持久化后，若用户把字号调大再启动，首次渲染会再 resize，可能看到一次轻微跳动（150ms 内）。

## 验证
- 宽度 900 的预览页：岛高 129、顶边 vh-147；挂件默认底边 = vh-172+? → 不相交（实测 820 高时 y=498、底 626，岛顶 724）。
- 桌面窗 5 行 26px：canvas 量得 320×178 CSS（此前固定 900×174 且 fit 失效），控制条贴底，截图 `desktop-lyrics-033.png`。
- `node --test` 82/82；`node scripts/check-panel.mjs` 全过。

## 34. 适配 DSH 0.3.0-rc.2（2026-12-15）

DSH 升级到 0.3.0-rc.2 后用户反馈「插件不兼容新版 dsh」。

- **先定位真因**：profile `desktop` 的 `dsh.profile.bundles` 里不再有 ncm-plugin（`plugin-operations/operations.jsonl` 在 10:10:45Z 记了一次 `enable:false`，版本 0.3.1），侧栏没有音乐入口；而 0.3.0-rc.2 的 host 契约实际仍兼容。重新 `set_bundle enabled:true` 后，Host 的 13 个工具、client 的侧栏 `sidebar.panellist#music` 与主槽 `main#music` 立刻恢复，打开面板可见账号、队列与播放（当前曲目在放）。
- **补兼容声明**：`package.json` 增加 `engines.dsh: ">=0.3.0-rc.2 <0.4.0-0"`（DSH 0.3 用 `engines.dsh` 判定兼容；此前只有 `engines.node`，没有声明兼容范围，插件管理页容易判成未声明/不兼容），版本 0.3.6。
- **webServer 契约**：0.3 的 `webServer` 公开 `getOrigin()`（旧版是裸 `.port`）。`lib/index.js` 新增 `webOrigin(ctx)`：优先 `getOrigin()`，拿不到合法 http(s) 源时回退 `http://127.0.0.1:${port}`；`desktop.baseUrl` 与 `panelUrl()` 都走它。实测 `music_now_playing` 返回 `http://127.0.0.1:57610/music/panel`。
- **踩坑**：曾把 client 的 `panelUrl()` 改成 `streamOrigin()`（`__DSH_TRANSPORT__.streamBaseUrl` 的源，给音频 seek 用的），结果 0.3.0-rc.2 壳里 iframe 变成另一个权威、面板整页 `forbidden`。已回退为文档源 `origin()`，并在注释里写明：面板 iframe 必须与壳同源才带得上会话，音频流源只用于音频字节。
- **测试**：`test/plugin.test.mjs` 加两条——`engines.dsh` 声明存在、仅提供 `getOrigin()` 的假 webServer 下 `panelUrl` 跟随宿主源；全量 **84/84**；`node scripts/check-panel.mjs` 全过。
- **安装**：`npm pack` → `ncm-plugin-0.3.6.tgz`（298 KB），profile `packages/` + 依赖改为 `file:packages/ncm-plugin-0.3.6.tgz`，DSH 自带 node + pnpm `install --prefer-offline` 成功（上次的镜像问题已恢复），`node_modules/ncm-plugin` 为 0.3.6。随后 `set_bundle` 关→开热加载，13 个工具重新出现。
- **实机验证**（0.3.0-rc.2，GUI `http://127.0.0.1:57610`）：侧栏「音乐」存在且可点开；面板正常加载，正在播放、账号 喝水去喝水 VIP、Hi-Res 无损、队列 500；点「悬浮歌词窗」DOM 挂件在新壳上正常浮字。
- **升级后若侧栏又消失**：先到插件管理看 ncm-plugin 是否被停用；停用则重新启用，不必重装。

## 35. 播放列表自己不停滚动（2026-12-15，0.3.7）

用户报「播放列表会自己不停滚动」。根因不在滚动代码，而在**播放失败 → 自动跳下一首**的链条：DSH 0.3 桌面壳把凭据只挂在 `dsh-app://` 转发上，0.3.6 里 `streamOrigin()` 仍取壳给的 `streamBaseUrl`（`http://127.0.0.1:<port>`），裸请求无 cookie → 401 → `<audio>` error → `report(error)` → `player.move(1,{auto:true})` → 下一首，再 401……队列被一路跳穿，面板跟着当前行滚到底。

- `lib/client.js` / `lib/panel.html`：`streamOrigin()` 回归同源（`return ''` / `return origin()`），音频也走 `dsh-app://` 转发带凭据。
- `lib/state.js`：新增失败熔断——`MAX_CONSECUTIVE_FAILURES = 3`、60 秒内同曲只计一次；连续 3 首失败后 `playing=false`、`lastError='连续 N 首播放失败，已暂停自动跳歌：…'`，**不再自动跳**；手动 `play/next/jump` 或真正出声（`playing:true` 且 `position>0`）清零。
- `lib/desktop-bridge.js`：桌面歌词窗不再直连宿主端口（同样 401），改由插件起随机 token 的环回桥提供 `/api/state`、`/api/lyric`、`/api/control`（play/pause/toggle/next/previous），`lib/index.js` 的 desktop.start 使用桥 URL。
- 新增 `test/playback-failure.test.mjs`（5 例）与 `test/desktop-bridge.test.mjs`（2 例），全量 **91/91**。

## 36. 悬浮歌词不显示 / 启动失败（2026-12-15 修复，0.3.8→0.3.9）

### 症状与根因
- 用户 19:13 重启 DSH 后说「悬浮歌词重启依旧不显示」。
- 桌面歌词：设置页点「打开」看似成功但窗口不出现。根因在 `lib/router.js` 的 `POST /api/desktop-lyrics {action:'start'}`：0.3.7 把 `settings.desktop.start()` 改成 async 后这里**漏了 await**，`Promise` 被 `JSON.stringify` 成 `{}`，页面读不到 `running` 还误报「已打开」；同时旧版依赖旧的 `desktop-lyrics.json`（pid 23776 早已不在）导致状态显示也不一致。已改为 `await this.settings.desktop.start(...)`，`lib/index.js` 里桌面桥的端口/令牌由 `settings.desktop.start` 异步拿到后再启 Electron。
- DSH 内挂件：`lib/client.js` 的 `mountLyricsWidget()` 中 `poll()`/`loadLyric()` 不检查 `res.ok`，且取歌词失败一次后 `trackId` 已经记下、**永不重试**，只能停在「正在取歌词…」；另外上次保存的 left/top 在窗口尺寸变化后可能把挂件留在屏幕外/顶栏下面，看起来像没出现。已改为：失败有可见中文提示（HTTP 状态/网络错误），每 4 秒自动重试，成功后才保持；打开时把保存的 left/top 夹回当前视口内。
- 验证：`node --check lib/client.js` 通过；91/91 测试通过；临时独立脚本用真 `Player` + `createDesktopBridge` + `startDesktopLyrics` 启动 Electron 桌面窗成功（PID 53028）；DSH 0.3.0-rc.2 实机重载后 `悬浮歌词窗` 在壳内正常浮出当前歌词（透明 DOM 挂件）。
