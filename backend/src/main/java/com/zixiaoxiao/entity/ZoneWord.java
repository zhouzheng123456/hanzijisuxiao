package com.zixiaoxiao.entity;

import jakarta.persistence.*;

/** 国粹/山河湖海专区词条 */
@Entity
@Table(name = "zone_word", indexes = {
        @Index(name = "idx_zone_word_zone_category", columnList = "zone,category"),
        @Index(name = "idx_zone_word_text", columnList = "text")
})
public class ZoneWord {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    /** 专区：GUOCUI 国粹 / SHANHE 山河湖海 */
    @Column(nullable = false, length = 16)
    private String zone;
    /** 分区：非遗技艺/二十四节气/名山/江河 等 */
    @Column(nullable = false, length = 32)
    private String category;
    @Column(nullable = false, length = 16)
    private String text;
    private boolean enabled = true;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getZone() { return zone; }
    public void setZone(String v) { this.zone = v; }
    public String getCategory() { return category; }
    public void setCategory(String v) { this.category = v; }
    public String getText() { return text; }
    public void setText(String v) { this.text = v; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean v) { this.enabled = v; }
}
