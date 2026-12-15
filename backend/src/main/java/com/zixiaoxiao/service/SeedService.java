package com.zixiaoxiao.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import com.zixiaoxiao.repository.WordRepository;
import com.zixiaoxiao.repository.ZoneWordRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import java.io.InputStream;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 词库种子增量同步：每次启动把 seed 里库中尚不存在的词/诗补进去
 * （当前 881 成语 + 1077 词语 + 1132 联诗词 + 986 位历史人物 + 2037 个神州大地词 + 740 个国粹/山河湖海专区词），已有记录不改、不重复插，
 * 后台停用（enabled=false）的记录也不会被重新启用；120 关配置仅空库时导入。
 * 注意：在后台直接删除种子词，下次启动会被重新补回，要下架请用停用。
 */
@Service
public class SeedService implements CommandLineRunner {
    private final WordRepository words;
    private final PoemRepository poems;
    private final LevelConfigRepository levels;
    private final FigureRepository figures;
    private final GeoWordRepository geoWords;
    private final ZoneWordRepository zoneWords;
    private final ObjectMapper mapper = new ObjectMapper();

    public SeedService(WordRepository words, PoemRepository poems, LevelConfigRepository levels,
                       FigureRepository figures, GeoWordRepository geoWords, ZoneWordRepository zoneWords) {
        this.words = words; this.poems = poems; this.levels = levels; this.figures = figures;
        this.geoWords = geoWords; this.zoneWords = zoneWords;
    }

    @Override
    public void run(String... args) throws Exception {
        // 增量同步：先把库中已有词/诗读成集合，只补缺失的，避免扩词库后旧库不更新
        Set<String> existingWords = new HashSet<>();
        words.findAll().forEach(w -> existingWords.add(w.getType() + ":" + w.getText()));
        try (InputStream in = new ClassPathResource("seed/words.json").getInputStream()) {
            Map<String, List<String>> data = mapper.readValue(in, new TypeReference<>() {});
            data.getOrDefault("idioms", List.of()).forEach(t -> saveWord(t, "IDIOM", 2, existingWords));
            data.getOrDefault("words", List.of()).forEach(t -> saveWord(t, "WORD", 1, existingWords));
        }
        Set<String> existingPoems = new HashSet<>();
        poems.findAll().forEach(p -> existingPoems.add(p.getUpperLine() + "|" + p.getLowerLine()));
        try (InputStream in = new ClassPathResource("seed/poems.json").getInputStream()) {
            List<List<Object>> rows = mapper.readValue(in, new TypeReference<>() {});
            for (List<Object> r : rows) {
                String upper = str(r, 0), lower = str(r, 1);
                if (upper == null || lower == null || !existingPoems.add(upper + "|" + lower)) continue;
                Poem p = new Poem();
                p.setUpperLine(upper); p.setLowerLine(lower);
                p.setAuthor(str(r, 2)); p.setDynasty(str(r, 3));
                p.setTitle(str(r, 4)); p.setTheme(str(r, 5));
                p.setFamiliarity(r.size() > 6 && r.get(6) instanceof Number n ? n.intValue() : 1);
                p.setNote(str(r, 7));
                poems.save(p);
            }
        }
        // 历史人物图鉴增量同步：按姓名+朝代判重，只补缺失
        Set<String> existingFigures = new HashSet<>();
        figures.findAll().forEach(f -> existingFigures.add(f.getName() + "|" + f.getDynasty()));
        try (InputStream in = new ClassPathResource("seed/figures.json").getInputStream()) {
            List<List<Object>> rows = mapper.readValue(in, new TypeReference<>() {});
            for (List<Object> r : rows) {
                String name = str(r, 0), dynasty = str(r, 1);
                if (name == null || dynasty == null || !existingFigures.add(name + "|" + dynasty)) continue;
                Figure f = new Figure();
                f.setName(name); f.setDynasty(dynasty);
                f.setIdentity(str(r, 2)); f.setIntro(str(r, 3));
                f.setRarity(str(r, 4)); f.setKeyword(str(r, 5));
                figures.save(f);
            }
        }
        // 神州大地词库增量同步：按省份+词判重，只补缺失
        Set<String> existingGeo = new HashSet<>();
        geoWords.findAll().forEach(g -> existingGeo.add(g.getProvince() + "|" + g.getText()));
        try (InputStream in = new ClassPathResource("seed/geo.json").getInputStream()) {
            List<List<Object>> rows = mapper.readValue(in, new TypeReference<>() {});
            for (List<Object> r : rows) {
                String province = str(r, 0), text = str(r, 2);
                if (province == null || text == null || !existingGeo.add(province + "|" + text)) continue;
                GeoWord g = new GeoWord();
                g.setProvince(province); g.setCategory(str(r, 1)); g.setText(text);
                geoWords.save(g);
            }
        }
        // 国粹/山河湖海专区词库增量同步：按专区+分区+词判重，只补缺失
        Set<String> existingZone = new HashSet<>();
        zoneWords.findAll().forEach(z -> existingZone.add(z.getZone() + "|" + z.getCategory() + "|" + z.getText()));
        try (InputStream in = new ClassPathResource("seed/zone.json").getInputStream()) {
            List<List<Object>> rows = mapper.readValue(in, new TypeReference<>() {});
            for (List<Object> r : rows) {
                String zone = str(r, 0), category = str(r, 1), text = str(r, 2);
                if (zone == null || category == null || text == null ||
                        !existingZone.add(zone + "|" + category + "|" + text)) continue;
                ZoneWord z = new ZoneWord();
                z.setZone(zone); z.setCategory(category); z.setText(text);
                zoneWords.save(z);
            }
        }
        if (levels.count() == 0) {
            String[][] chapters = {
                    {"启蒙", "数字天地,动植物园,山水景色,城市生活,情感心情,家乡风物"},
                    {"进阶", "数字成语,动物成语,山水成语,人物成语,情感成语,综合大考"},
                    {"博学", "李白诗篇,山水田园,送别怀人,登高望远,四季风物,综合大考"},
                    {"大儒", "李白诗篇,山水田园,送别怀人,登高望远,四季风物,综合大考"},
            };
            int no = 1;
            for (int c = 0; c < chapters.length; c++) {
                String[] zones = chapters[c][1].split(",");
                for (String zone : zones) {
                    for (int i = 0; i < 5; i++) {
                        LevelConfig lv = new LevelConfig();
                        lv.setChapter(chapters[c][0]);
                        lv.setZone(zone);
                        lv.setLevelNo(no);
                        lv.setBoardSize(Math.min(8, 4 + (no - 1) / 30));
                        lv.setTargetWords(Math.min(8, 3 + (no - 1) / 24));
                        lv.setTimeLimitSec(Math.max(60, 90 - (no - 1) / 4));
                        lv.setMaxDifficulty(Math.min(5, 1 + c));
                        lv.setExam(zone.contains("大考") && i == 4);
                        levels.save(lv);
                        no++;
                    }
                }
            }
        }
    }

    private void saveWord(String text, String type, int difficulty, Set<String> existing) {
        if (text == null || text.isBlank()) return;
        String trimmed = text.trim();
        if (!existing.add(type + ":" + trimmed)) return;
        Word w = new Word();
        w.setText(trimmed);
        w.setType(type);
        w.setDifficulty(difficulty);
        words.save(w);
    }

    private String str(List<Object> row, int idx) {
        return row.size() > idx && row.get(idx) != null ? row.get(idx).toString() : null;
    }
}
