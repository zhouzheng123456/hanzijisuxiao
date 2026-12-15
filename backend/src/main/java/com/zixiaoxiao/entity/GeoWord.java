package com.zixiaoxiao.entity;

import jakarta.persistence.*;

/** 山河图省级词条（名人/美食/风景/物产/城市） */
@Entity
@Table(name = "geo_word", indexes = {
        @Index(name = "idx_geo_province", columnList = "province"),
        @Index(name = "idx_geo_text", columnList = "text")
})
public class GeoWord {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    /** 省份：湖北/四川/陕西/江苏/浙江/山东/湖南/广东… */
    @Column(nullable = false, length = 16)
    private String province;
    /** 类别：名人 / 美食 / 风景 / 物产 / 城市 */
    @Column(nullable = false, length = 16)
    private String category;
    @Column(nullable = false, length = 16)
    private String text;
    private boolean enabled = true;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getProvince() { return province; }
    public void setProvince(String v) { this.province = v; }
    public String getCategory() { return category; }
    public void setCategory(String v) { this.category = v; }
    public String getText() { return text; }
    public void setText(String v) { this.text = v; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean v) { this.enabled = v; }
}
