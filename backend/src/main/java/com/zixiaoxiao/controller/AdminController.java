package com.zixiaoxiao.controller;

import com.zixiaoxiao.dto.ApiResult;
import com.zixiaoxiao.entity.Figure;
import com.zixiaoxiao.entity.GeoWord;
import com.zixiaoxiao.entity.LevelConfig;
import com.zixiaoxiao.entity.Poem;
import com.zixiaoxiao.entity.Word;
import com.zixiaoxiao.entity.ZoneWord;
import com.zixiaoxiao.repository.FigureRepository;
import com.zixiaoxiao.repository.GeoWordRepository;
import com.zixiaoxiao.repository.LevelConfigRepository;
import com.zixiaoxiao.repository.PoemRepository;
import com.zixiaoxiao.repository.ScoreRecordRepository;
import com.zixiaoxiao.repository.WordRepository;
import com.zixiaoxiao.repository.ZoneWordRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** 后台管理接口，需请求头 X-Admin-Token */
@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final WordRepository words;
    private final PoemRepository poems;
    private final LevelConfigRepository levels;
    private final ScoreRecordRepository scores;
    private final FigureRepository figures;
    private final GeoWordRepository geoWords;
    private final ZoneWordRepository zoneWords;

    public AdminController(WordRepository words, PoemRepository poems,
                           LevelConfigRepository levels, ScoreRecordRepository scores,
                           FigureRepository figures, GeoWordRepository geoWords, ZoneWordRepository zoneWords) {
        this.words = words; this.poems = poems; this.levels = levels; this.scores = scores;
        this.figures = figures; this.geoWords = geoWords; this.zoneWords = zoneWords;
    }

    @GetMapping("/dashboard")
    public ApiResult<Map<String, Long>> dashboard() {
        return ApiResult.ok(Map.of(
                "words", words.count(),
                "idioms", words.countByType("IDIOM"),
                "poems", poems.count(),
                "levels", levels.count(),
                "figures", figures.count(),
                "geo", geoWords.count(),
                "zone", zoneWords.count(),
                "scores", scores.count()));
    }

    @GetMapping("/words")
    public ApiResult<Page<Word>> wordPage(@RequestParam(defaultValue = "") String keyword,
                                          @RequestParam(defaultValue = "0") int page,
                                          @RequestParam(defaultValue = "20") int size) {
        return ApiResult.ok(words.findByTextContaining(keyword, PageRequest.of(page, size)));
    }

    @PostMapping("/words")
    public ApiResult<Word> createWord(@RequestBody Word w) {
        w.setId(null);
        w.setText(w.getText());
        return ApiResult.ok(words.save(w));
    }

    @PutMapping("/words/{id}")
    public ApiResult<Word> updateWord(@PathVariable Long id, @RequestBody Word w) {
        w.setId(id);
        w.setText(w.getText());
        return ApiResult.ok(words.save(w));
    }

    @DeleteMapping("/words/{id}")
    public ApiResult<Void> deleteWord(@PathVariable Long id) {
        words.deleteById(id);
        return ApiResult.ok(null);
    }

    /** 批量导入：一行一词 */
    @PostMapping("/words/import")
    public ApiResult<Map<String, Integer>> importWords(@RequestBody Map<String, Object> body) {
        String type = String.valueOf(body.getOrDefault("type", "WORD"));
        int difficulty = body.get("difficulty") instanceof Number n ? n.intValue() : 1;
        @SuppressWarnings("unchecked")
        List<String> lines = (List<String>) body.getOrDefault("lines", List.of());
        int added = 0;
        for (String line : lines) {
            String text = line == null ? "" : line.trim();
            if (text.isEmpty() || words.existsByTextAndType(text, type)) continue;
            Word w = new Word();
            w.setText(text); w.setType(type); w.setDifficulty(difficulty);
            words.save(w); added++;
        }
        return ApiResult.ok(Map.of("added", added, "total", lines.size()));
    }

    @GetMapping("/poems")
    public ApiResult<List<Poem>> poemList() { return ApiResult.ok(poems.findAll()); }

    @PostMapping("/poems")
    public ApiResult<Poem> createPoem(@RequestBody Poem p) {
        p.setId(null);
        return ApiResult.ok(poems.save(p));
    }

    @DeleteMapping("/poems/{id}")
    public ApiResult<Void> deletePoem(@PathVariable Long id) {
        poems.deleteById(id);
        return ApiResult.ok(null);
    }

    // ---------- 历史人物（figure 表，种子 986 人） ----------
    @GetMapping("/figures")
    public ApiResult<Page<Figure>> figurePage(@RequestParam(defaultValue = "") String keyword,
                                              @RequestParam(defaultValue = "") String dynasty,
                                              @RequestParam(defaultValue = "0") int page,
                                              @RequestParam(defaultValue = "20") int size) {
        return ApiResult.ok(figures.search(dynasty, keyword, PageRequest.of(page, size)));
    }

    @PostMapping("/figures")
    public ApiResult<Figure> createFigure(@RequestBody Figure f) {
        f.setId(null);
        return ApiResult.ok(figures.save(f));
    }

    @PutMapping("/figures/{id}")
    public ApiResult<Figure> updateFigure(@PathVariable Long id, @RequestBody Figure f) {
        f.setId(id);
        return ApiResult.ok(figures.save(f));
    }

    @DeleteMapping("/figures/{id}")
    public ApiResult<Void> deleteFigure(@PathVariable Long id) {
        figures.deleteById(id);
        return ApiResult.ok(null);
    }

    // ---------- 神州大地词库（geo_word 表，种子 2037 词） ----------
    @GetMapping("/geo")
    public ApiResult<Page<GeoWord>> geoPage(@RequestParam(defaultValue = "") String keyword,
                                            @RequestParam(defaultValue = "") String province,
                                            @RequestParam(defaultValue = "0") int page,
                                            @RequestParam(defaultValue = "20") int size) {
        return ApiResult.ok(geoWords.search(province, keyword, PageRequest.of(page, size)));
    }

    @PostMapping("/geo")
    public ApiResult<GeoWord> createGeo(@RequestBody GeoWord g) {
        g.setId(null);
        return ApiResult.ok(geoWords.save(g));
    }

    @PutMapping("/geo/{id}")
    public ApiResult<GeoWord> updateGeo(@PathVariable Long id, @RequestBody GeoWord g) {
        g.setId(id);
        return ApiResult.ok(geoWords.save(g));
    }

    @DeleteMapping("/geo/{id}")
    public ApiResult<Void> deleteGeo(@PathVariable Long id) {
        geoWords.deleteById(id);
        return ApiResult.ok(null);
    }

    // ---------- 国粹/山河湖海词库（zone_word 表，种子 740 词） ----------
    @GetMapping("/zone")
    public ApiResult<Page<ZoneWord>> zonePage(@RequestParam(defaultValue = "") String keyword,
                                              @RequestParam(defaultValue = "") String zone,
                                              @RequestParam(defaultValue = "") String category,
                                              @RequestParam(defaultValue = "0") int page,
                                              @RequestParam(defaultValue = "20") int size) {
        return ApiResult.ok(zoneWords.search(zone, category, keyword, PageRequest.of(page, size)));
    }

    @PostMapping("/zone")
    public ApiResult<ZoneWord> createZone(@RequestBody ZoneWord z) {
        z.setId(null);
        return ApiResult.ok(zoneWords.save(z));
    }

    @PutMapping("/zone/{id}")
    public ApiResult<ZoneWord> updateZone(@PathVariable Long id, @RequestBody ZoneWord z) {
        z.setId(id);
        return ApiResult.ok(zoneWords.save(z));
    }

    @DeleteMapping("/zone/{id}")
    public ApiResult<Void> deleteZone(@PathVariable Long id) {
        zoneWords.deleteById(id);
        return ApiResult.ok(null);
    }

    @GetMapping("/levels")
    public ApiResult<List<LevelConfig>> levelList() {
        return ApiResult.ok(levels.findByEnabledTrueOrderByLevelNoAsc());
    }

    @PutMapping("/levels/{id}")
    public ApiResult<LevelConfig> updateLevel(@PathVariable Long id, @RequestBody LevelConfig lv) {
        lv.setId(id);
        return ApiResult.ok(levels.save(lv));
    }
}
