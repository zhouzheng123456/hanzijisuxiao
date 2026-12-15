# 汉字极速消 · 完整闭环代码

微信小游戏（原生 Canvas）+ Java 后端（Spring Boot）+ 后台管理（Vue3 + TS）

## 目录
- `minigame/` 微信小游戏客户端，用微信开发者工具导入此目录
- `backend/` Spring Boot 3 后端（Java 17，默认连本地 MySQL）
- `admin/` Vue3 + TypeScript 后台管理（Vite）
- `docs/` 注册指南等文档

## 闭环流程
后台维护词库/诗词/关卡 → 小游戏 wx.login 登录 → 拉取关卡与词库组棋盘 →
游玩消除 → 回传进度与成绩 → 排行榜/看板更新。后端未连通时小游戏用离线兜底词库。

## 本地启动
### 1. 后端（需 JDK 17 + Maven + 本地 MySQL）
本地 MySQL：`127.0.0.1:3306`，库名 `hanzijisuxiao`（不存在会自动建），账号 root；
密码不写进代码，从环境变量 `DB_PASSWORD` 读。Redis（`127.0.0.1:6379`）已在
`application.yml` 预留配置，当前未引入 Redis 依赖、暂不生效，后续加依赖即可用。

Windows 一键启动：双击项目根目录 `start-local.bat`（里面已设好 DB_PASSWORD 与
WX_APPID，把 WX_SECRET 填上你的密钥即可；该文件已被 .gitignore 排除，不要提交）。

手动启动：
```bash
cd backend
# Windows PowerShell: $env:DB_PASSWORD="你的MySQL密码"
DB_PASSWORD=你的MySQL密码 mvn spring-boot:run
# 启动时增量同步种子：881 成语 + 1077 词语 + 1132 联诗词 + 986 位历史人物 + 120 关（只补缺失）
# 接口 http://localhost:8080/api/...
```

## 主要接口
| 接口 | 说明 |
|---|---|
| POST /api/auth/wx-login | code 换 openid（未配 appid 返回开发 openid） |
| GET /api/game/levels | 关卡配置 |
| GET /api/game/words?maxDifficulty=2 | 词库下发 |
| GET /api/game/poems | 诗词库 |
| GET /api/game/daily | 每日一题种子 |
| POST /api/game/progress | 保存关卡进度 |
| POST /api/game/score | 提交成绩 |
| GET /api/game/rank?mode=SPRINT | 排行榜 |
| GET /api/game/figures?dynasty=唐 | 历史人物（不传 dynasty 返回全部 986 人） |
| GET /api/game/figures/dynasties | 19 个朝代分区及人数 |
| POST /api/game/figures/collect | 收集人物 {openid, figureId} |
| GET /api/game/figures/collected?openid= | 我的已收集人物 |
| /api/admin/** | 后台 CRUD（需 X-Admin-Token 请求头） |
| GET/POST/PUT/DELETE /api/admin/figures | 后台历史人物管理（分页、朝代筛选、关键词搜索） |

## 上线前必改
- `minigame/project.config.json` 的 appid
- `minigame/js/config.js` 的 API_BASE 改备案 HTTPS 域名，并在公众平台配置合法域名
- 后端环境变量 ADMIN_TOKEN / WX_APPID / WX_SECRET
- 软著、自审自查报告、小游戏备案 + ICP 备案（见 docs/微信小游戏账号注册指南.md）
