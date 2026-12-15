package com.zixiaoxiao.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "level_config")
public class LevelConfig {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    /** 章节：启蒙/进阶/博学/大儒 */
    @Column(length = 16) private String chapter;
    @Column(length = 32) private String zone;
    private int levelNo;
    private int boardSize = 5;
    private int targetWords = 4;
    private int timeLimitSec = 90;
    private int maxDifficulty = 2;
    @Column(length = 32) private String theme;
    private boolean exam = false;
    private boolean enabled = true;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getChapter() { return chapter; }
    public void setChapter(String v) { this.chapter = v; }
    public String getZone() { return zone; }
    public void setZone(String v) { this.zone = v; }
    public int getLevelNo() { return levelNo; }
    public void setLevelNo(int v) { this.levelNo = v; }
    public int getBoardSize() { return boardSize; }
    public void setBoardSize(int v) { this.boardSize = v; }
    public int getTargetWords() { return targetWords; }
    public void setTargetWords(int v) { this.targetWords = v; }
    public int getTimeLimitSec() { return timeLimitSec; }
    public void setTimeLimitSec(int v) { this.timeLimitSec = v; }
    public int getMaxDifficulty() { return maxDifficulty; }
    public void setMaxDifficulty(int v) { this.maxDifficulty = v; }
    public String getTheme() { return theme; }
    public void setTheme(String v) { this.theme = v; }
    public boolean isExam() { return exam; }
    public void setExam(boolean v) { this.exam = v; }
    public boolean isEnabled() { return enabled; }
    public void setEnabled(boolean v) { this.enabled = v; }
}
