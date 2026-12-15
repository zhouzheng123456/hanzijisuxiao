package com.zixiaoxiao.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "poem")
public class Poem {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 32) private String upperLine;
    @Column(nullable = false, length = 32) private String lowerLine;
    @Column(length = 32) private String author;
    @Column(length = 16) private String dynasty;
    @Column(length = 64) private String title;
    @Column(length = 16) private String theme;
    /** 熟悉度 1-3 */
    private int familiarity = 1;
    @Column(length = 256) private String note;
    private boolean enabled = true;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getUpperLine() { return upperLine; }
    public void setUpperLine(String v) { this.upperLine = v; }
    public String getLowerLine() { return lowerLine; }
    public void setLowerLine(String v) { this.lowerLine = v; }
    public String getAuthor() { return author; }
    public void setAuthor(String v) { this.author = v; }
    public String getDynasty() { return dynasty; }
    public void setDynasty(String v) { this.dynasty = v; }
    public String getTitle() { return title; }
    public void setTitle(String v) { this.title = v; }
    public String getTheme() { return theme; }
    public void setTheme(String v) { this.theme = v; }
    public int getFamiliarity() { return familiarity; }
    public void setFamiliarity(int v) { this.familiarity = v; }
    public String getNote() { return note; }
    public void setNote(String v) { this.note = v; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean v) { this.enabled = v; }
}
