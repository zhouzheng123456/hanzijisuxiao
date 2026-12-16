# 汉字极速消 · 云开发排行榜部署说明

环境 ID：`hanzijisuxiao-zz-d7eiuvxab2f0dbe`（代码 `game.js` 里已写好 `wx.cloud.init`，不用改）。

排行榜与用户资料由三个云函数 + 两个数据库集合组成：

- `cloudfunctions/submitScore`：各模式结算时上报成绩（openid 由云端上下文取得，前端伪造不了）
- `cloudfunctions/getRank`：按页签（全部/闯关/每日/PK）查前 50，只回 `mine` 标记，不回传 openid
- `cloudfunctions/saveProfile`：首页玩家卡授权成功后，把昵称头像按 OPENID 同步（upsert）到 `users` 集合。注意云函数本身拿不到头像昵称，必须先经前端 `wx.createUserInfoButton` 用户点击授权拿到，再传云函数存云端
- 集合 `scores`：字段 `openid / nickname / avatarUrl / mode / score / timeSec / createdAt`
- 集合 `users`：字段 `openid / nickname / avatarUrl / createdAt / updatedAt`

## 一、建数据库集合 scores 与 users（云开发控制台）

1. 打开云开发控制台（开发者工具顶部「云开发」按钮，或腾讯云 CloudBase 控制台），确认环境是 `hanzijisuxiao-zz-d7eiuvxab2f0dbe`。
2. 左侧「文档型数据库」→「新建集合」，集合名填 `scores`，确定；同样再新建一个集合 `users`（存授权后的昵称头像）。
3. 分别点开 `scores`、`users` 集合 →「权限设置」，都选**「仅云函数可读写」**（或自定义安全规则里把读/写都设为 `false`）。这样前端无法直连数据库读写，只能走云函数，防刷分、也保护 openid 不外泄。
4. （可选，建议）「索引管理」加复合索引：`mode` 升序 + `score` 降序 + `timeSec` 升序；数据量小的时候不加也能查，量大了查询会变慢。

## 二、部署三个云函数（微信开发者工具）

1. 用开发者工具打开本项目（`minigame_static` 目录）。`project.config.json` 已配 `"cloudfunctionRoot": "cloudfunctions/"`，左侧目录树会出现 `cloudfunctions` 文件夹，展开能看到 `submitScore`、`getRank`、`saveProfile` 三个函数，图标带云朵即识别成功（没识别就右键 `cloudfunctions` →「当前环境」选 `hanzijisuxiao-zz-d7eiuvxab2f0dbe`）。
2. 右键 `submitScore` →「上传并部署：云端安装依赖」，等右下角提示部署成功。
3. 同样右键 `getRank`、`saveProfile` →「上传并部署：云端安装依赖」。
   - 必须选「云端安装依赖」，因为本地没有 `node_modules`，云端会按 `package.json` 自动装 `wx-server-sdk`。

## 三、验证

1. 开发者工具里编译运行，首页玩家卡点「点击授权头像昵称」授权（开发者工具可能只给默认头像昵称，真机预览验真实授权）；授权后回控制台看 `users` 集合应出现一条昵称头像记录。再进任意模式打完一局（闯关/每日/PK 等结算即可）。
2. 回云开发控制台 → 文档型数据库 → `scores`，应出现一条新记录（openid、昵称、分数、模式、时间齐全）。
3. 游戏首页顶部点「排行榜」，应能看到刚上报的成绩，自己的行带「（我）」高亮；切换全部/闯关/每日/PK 页签数据随之过滤。
4. 真机预览再验一遍（云函数在真机和开发者工具走的是同一环境）。

## 四、常见问题

- **排行榜显示「暂时连不上排行榜」/本地成绩**：多半是云函数没部署成功或集合没建。先看开发者工具「云开发」→「云函数」里三个函数是否存在，再看函数日志报错；集合名必须是小写 `scores`、`users`。
- **点玩家卡不弹授权/授权失败**：先确认公众平台《用户隐私保护指引》已声明收集昵称、头像并审核通过；失败时游戏会提示具体原因（如 auth deny / privacy not authorized），也可先手动设置昵称兜底。
- **上报没进库但不报错**：检查集合权限是否误设成「所有用户可读、仅创建者可写」之类——云函数写入不受前端权限限制，但集合不存在会直接失败，日志里会有 `collection not exists`。
- **改了云函数代码后**：重新右键「上传并部署：云端安装依赖」即可覆盖。
- **费用**：当前是微信体验版（免费 6 个月，4 万资源点/月，有效期至 2027-06-16，自动续费未开启）。到期前在控制台评估续费（个人版约 19.9 元/月）；到期不续，排行榜会回退为本地成绩，游戏本体不受影响。续费前建议在控制台导出 `scores` 集合备份。
- **防刷说明**：云函数已做模式白名单、分数 0–100000、用时 0–3600 秒校验；纯前端判定仍可被抓包改分，用户量上来后再加服务端复算/频次限制。
