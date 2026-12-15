package com.zixiaoxiao.entity;

import jakarta.persistence.*;

/** 历史人物图鉴人物 */
@Entity
@Table(name = "figure", indexes = {
        @Index(name = "idx_figure_dynasty", columnList = "dynasty"),
        @Index(name = "idx_figure_name", columnList = "name")
})
public class Figure {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 16)
    private String name;
    /** 朝代分区：商/西周/东周（春秋/战国）/…/近代，共 19 区 */
    @Column(nullable = false, length = 32)
    private String dynasty;
    /** 身份标签：帝王/名臣/名将/思想家… */
    @Column(length = 32)
    private String identity;
    @Column(length = 256)
    private String intro;
    /** 稀有度：普通 / 稀有 / 传说 */
    @Column(length = 16)
    private String rarity;
    /** 代表典故词，如「三顾茅庐」 */
    @Column(length = 32)
    private String keyword;
    private boolean enabled = true;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String v) { this.name = v; }
    public String getDynasty() { return dynasty; }
    public void setDynasty(String v) { this.dynasty = v; }
    public String getIdentity() { return identity; }
    public void setIdentity(String v) { this.identity = v; }
    public String getIntro() { return intro; }
    public void setIntro(String v) { this.intro = v; }
    public String getRarity() { return rarity; }
    public void setRarity(String v) { this.rarity = v; }
    public String getKeyword() { return keyword; }
    public void setKeyword(String v) { this.keyword = v; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean v) { this.enabled = v; }
}
