package com.zixiaoxiao.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "word", indexes = {
        @Index(name = "idx_word_type", columnList = "type"),
        @Index(name = "idx_word_theme", columnList = "theme")
})
public class Word {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 16)
    private String text;
    /** WORD 词语 / IDIOM 成语 / GEO 山河图 / ATLAS 图鉴 */
    @Column(nullable = false, length = 16)
    private String type;
    private int length;
    @Column(length = 64)
    private String pinyin;
    @Column(length = 512)
    private String meaning;
    /** 难度 1-5 */
    private int difficulty = 1;
    @Column(length = 32)
    private String theme;
    @Column(length = 32)
    private String province;
    @Column(length = 32)
    private String category;
    private boolean enabled = true;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getText() { return text; }
    public void setText(String text) { this.text = text; this.length = text == null ? 0 : text.length(); }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public int getLength() { return length; }
    public void setLength(int length) { this.length = length; }
    public String getPinyin() { return pinyin; }
    public void setPinyin(String pinyin) { this.pinyin = pinyin; }
    public String getMeaning() { return meaning; }
    public void setMeaning(String meaning) { this.meaning = meaning; }
    public int getDifficulty() { return difficulty; }
    public void setDifficulty(int difficulty) { this.difficulty = difficulty; }
    public String getTheme() { return theme; }
    public void setTheme(String theme) { this.theme = theme; }
    public String getProvince() { return province; }
    public void setProvince(String province) { this.province = province; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean enabled) { this.enabled = enabled; }
}
