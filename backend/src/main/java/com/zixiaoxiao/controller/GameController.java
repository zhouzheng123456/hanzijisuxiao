package com.zixiaoxiao.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zixiaoxiao.dto.ApiResult;
import com.zixiaoxiao.entity.*;
import com.zixiaoxiao.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;

/** 小游戏端接口 */
@RestController
@RequestMapping("/api")
public class GameController {
    private final WordRepository words;
    private final PoemRepository poems;
    private final LevelConfigRepository levels;
    private final UserProgressRepository progress;
    private final ScoreRecordRepository scores;
    private final FigureRepository figures;
    private final UserFigureRepository userFigures;
    private final GeoWordRepository geoWords;
    private final ZoneWordRepository zoneWords;

    @Value("${app.wx.appid:}") private String appid;
    @Value("${app.wx.secret:}") private String secret;

    public GameController(WordRepository words, PoemRepository poems,
                          LevelConfigRepository levels, UserProgressRepository progress,
                          ScoreRecordRepository scores, FigureRepository figures,
                          UserFigureRepository userFigures, GeoWordRepository geoWords, ZoneWordRepository zoneWords) {
        this.words = words; this.poems = poems; this.levels = levels;
        this.progress = progress; this.scores = scores;
        this.figures = figures; this.userFigures = userFigures; this.geoWords = geoWords; this.zoneWords = zoneWords;
    }

    /** 微信登录：wx.login 的 code 换 openid；未配置 appid 时返回开发 openid */
    @PostMapping("/auth/wx-login")
    public ApiResult<Map<String, String>> wxLogin(@RequestBody Map<String, String> body) {
        String code = body.getOrDefault("code", "");
        if (appid == null || appid.isBlank() || secret == null || secret.isBlank()) {
            return ApiResult.ok(Map.of("openid", "dev-" + Math.abs(code.hashCode()), "mode", "dev"));
        }
        String url = "https://api.weixin.qq.com/sns/jscode2session?appid=" + appid
                + "&secret=" + secret + "&js_code=" + code + "&grant_type=authorization_code";
        // 微信接口即使正常返回也带 Content-Type: text/plain，先按字符串读出再解析 JSON
        String raw = new RestTemplate().getForObject(url, String.class);
        Map<String, Object> resp;
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> parsed = new ObjectMapper().readValue(raw, Map.class);
            resp = parsed;
        } catch (Exception e) {
            return ApiResult.fail("wx login failed: " + raw);
        }
        if (resp == null || resp.get("openid") == null) {
            return ApiResult.fail("wx login failed: " + raw);
        }
        return ApiResult.ok(Map.of("openid", resp.get("openid").toString(), "mode", "wx"));
    }

    @GetMapping("/game/levels")
    public ApiResult<List<LevelConfig>> levels() {
        return ApiResult.ok(levels.findByEnabledTrueOrderByLevelNoAsc());
    }

    /** 按难度上限下发词库，小游戏本地组棋盘 */
    @GetMapping("/game/words")
    public ApiResult<List<Word>> words(@RequestParam(defaultValue = "2") int maxDifficulty) {
        return ApiResult.ok(words.findByEnabledTrueAndDifficultyLessThanEqual(maxDifficulty));
    }

    @GetMapping("/game/poems")
    public ApiResult<List<Poem>> poems() {
        return ApiResult.ok(poems.findByEnabledTrue());
    }

    /** 每日一题种子：全服同题 */
    @GetMapping("/game/daily")
    public ApiResult<Map<String, Object>> daily() {
        LocalDate today = LocalDate.now();
        long seed = today.toEpochDay() * 2654435761L % Integer.MAX_VALUE;
        return ApiResult.ok(Map.of("date", today.toString(), "seed", seed));
    }

    public record ProgressReq(String openid, Long levelId, int stars, int timeSec) {}

    @PostMapping("/game/progress")
    public ApiResult<UserProgress> saveProgress(@RequestBody ProgressReq req) {
        UserProgress p = progress.findByOpenidAndLevelId(req.openid(), req.levelId())
                .orElseGet(UserProgress::new);
        p.setOpenid(req.openid());
        p.setLevelId(req.levelId());
        p.setStars(Math.max(p.getStars(), req.stars()));
        if (p.getBestTimeSec() == 0 || req.timeSec() < p.getBestTimeSec()) {
            p.setBestTimeSec(req.timeSec());
        }
        p.setUpdatedAt(LocalDateTime.now());
        return ApiResult.ok(progress.save(p));
    }

    @GetMapping("/game/progress")
    public ApiResult<List<UserProgress>> myProgress(@RequestParam String openid) {
        return ApiResult.ok(progress.findByOpenid(openid));
    }

    public record ScoreReq(String openid, String nickname, String avatarUrl, String mode, int score, int timeSec) {}

    @PostMapping("/game/score")
    public ApiResult<Map<String, Object>> submitScore(@RequestBody ScoreReq req) {
        ScoreRecord s = new ScoreRecord();
        String nickname = req.nickname() == null ? "" : req.nickname().trim();
        String avatarUrl = req.avatarUrl() == null ? "" : req.avatarUrl().trim();
        s.setOpenid(req.openid());
        // 未授权/旧客户端未带昵称时给默认名，排行榜不出现空名
        s.setNickname(nickname.isEmpty() ? "汉字玩家" : nickname.substring(0, Math.min(64, nickname.length())));
        s.setAvatarUrl(avatarUrl.isEmpty() ? null : avatarUrl.substring(0, Math.min(512, avatarUrl.length())));
        s.setMode(req.mode() == null || req.mode().isBlank() ? "SPRINT" : req.mode().trim().toUpperCase());
        s.setScore(req.score()); s.setTimeSec(req.timeSec());
        return ApiResult.ok(rankRow(scores.save(s), req.openid()));
    }

    /** 排行榜：mode=ALL/不传为全部，SPRINT 闯关 / DAILY 每日 / PK 对战；前 50 名。
     *  传 openid 时每行带 mine 标记（不回传 openid 本身）。旧数据无头像/昵称时给默认值。 */
    @GetMapping("/game/rank")
    public ApiResult<List<Map<String, Object>>> rank(
            @RequestParam(name = "mode", defaultValue = "ALL") String mode,
            @RequestParam(name = "openid", required = false) String openid) {
        String m = mode == null ? "ALL" : mode.trim().toUpperCase();
        List<ScoreRecord> rows = (m.isEmpty() || m.equals("ALL"))
                ? scores.findTop50ByOrderByScoreDescTimeSecAsc()
                : scores.findTop50ByModeOrderByScoreDescTimeSecAsc(m);
        return ApiResult.ok(rows.stream().map(s -> rankRow(s, openid)).toList());
    }

    private Map<String, Object> rankRow(ScoreRecord s, String openid) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("id", s.getId());
        row.put("nickname", s.getNickname() == null || s.getNickname().isBlank() ? "汉字玩家" : s.getNickname());
        row.put("avatarUrl", s.getAvatarUrl() == null ? "" : s.getAvatarUrl());
        row.put("score", s.getScore());
        row.put("timeSec", s.getTimeSec());
        row.put("mode", s.getMode());
        row.put("createdAt", s.getCreatedAt() == null ? "" : s.getCreatedAt().toString());
        row.put("mine", openid != null && !openid.isBlank() && openid.equals(s.getOpenid()));
        return row;
    }

    // ---------- 历史人物图鉴 ----------
    /** 19 个朝代分区（按时间顺序） */
    private static final List<String> DYNASTIES = List.of(
            "商", "西周", "东周（春秋/战国）", "秦", "西汉", "东汉", "三国", "西晋",
            "东晋十六国", "南北朝", "隋", "唐", "五代十国", "宋（北宋/南宋）",
            "辽金西夏", "元", "明", "清", "近代");

    /** 图鉴人物列表；dynasty 不传返回全部 986 人 */
    @GetMapping("/game/figures")
    public ApiResult<List<Figure>> figures(
            @RequestParam(required = false) String dynasty) {
        if (dynasty == null || dynasty.isBlank()) {
            return ApiResult.ok(figures.findByEnabledTrueOrderByIdAsc());
        }
        return ApiResult.ok(figures.findByEnabledTrueAndDynastyOrderByIdAsc(dynasty));
    }

    /** 19 分区及各区人数 */
    @GetMapping("/game/figures/dynasties")
    public ApiResult<List<Map<String, Object>>> figureDynasties() {
        return ApiResult.ok(DYNASTIES.stream().map(d -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("dynasty", d);
            row.put("count", figures.countByEnabledTrueAndDynasty(d));
            return row;
        }).toList());
    }

    public record CollectReq(String openid, Long figureId) {}

    /** 收集人物（重复收集返回已有记录） */
    @PostMapping("/game/figures/collect")
    public ApiResult<UserFigure> collectFigure(@RequestBody CollectReq req) {
        if (req.openid() == null || req.openid().isBlank() || req.figureId() == null) {
            return ApiResult.fail("openid/figureId required");
        }
        if (!figures.existsById(req.figureId())) {
            return ApiResult.fail("figure not found");
        }
        UserFigure uf = userFigures.findByOpenidAndFigureId(req.openid(), req.figureId())
                .orElseGet(() -> {
                    UserFigure n = new UserFigure();
                    n.setOpenid(req.openid());
                    n.setFigureId(req.figureId());
                    n.setCollectedAt(LocalDateTime.now());
                    return userFigures.save(n);
                });
        return ApiResult.ok(uf);
    }

    // ---------- 神州大地 ----------
    /** 已开放省份（按顺序） */
    private static final List<String> PROVINCES = List.of(
            "湖北", "四川", "陕西", "江苏", "浙江", "山东", "湖南", "广东");

    /** 神州大地词条；province 不传返回全部 2037 词 */
    @GetMapping("/game/geo")
    public ApiResult<List<GeoWord>> geo(
            @RequestParam(required = false) String province) {
        if (province == null || province.isBlank()) {
            return ApiResult.ok(geoWords.findByEnabledTrueOrderByIdAsc());
        }
        return ApiResult.ok(geoWords.findByEnabledTrueAndProvinceOrderByIdAsc(province));
    }

    /** 已开放省份及各省词数 */
    @GetMapping("/game/geo/provinces")
    public ApiResult<List<Map<String, Object>>> geoProvinces() {
        return ApiResult.ok(PROVINCES.stream().map(p -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("province", p);
            row.put("count", geoWords.countByEnabledTrueAndProvince(p));
            return row;
        }).toList());
    }

    // ---------- 国粹 / 山河湖海专区 ----------
    /** 专区词条；zone=GUOCUI/SHANHE，不传返回全部 740 词 */
    @GetMapping("/game/zone")
    public ApiResult<List<ZoneWord>> zone(
            @RequestParam(required = false) String zone) {
        if (zone == null || zone.isBlank()) {
            return ApiResult.ok(zoneWords.findByEnabledTrueOrderByIdAsc());
        }
        return ApiResult.ok(zoneWords.findByEnabledTrueAndZoneOrderByIdAsc(zone));
    }

    /** 我的已收集人物 */
    @GetMapping("/game/figures/collected")
    public ApiResult<List<UserFigure>> collectedFigures(@RequestParam String openid) {
        return ApiResult.ok(userFigures.findByOpenidOrderByCollectedAtAsc(openid));
    }
}
