package com.zixiaoxiao.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "score_record")
public class ScoreRecord {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(length = 64) private String openid;
    @Column(length = 64) private String nickname;
    @Column(length = 512) private String avatarUrl;
    /** SPRINT 闯关 / DAILY 每日一题 / PK 对战 */
    @Column(length = 16) private String mode;
    private int score;
    private int timeSec;
    private LocalDateTime createdAt = LocalDateTime.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getOpenid() { return openid; }
    public void setOpenid(String v) { this.openid = v; }
    public String getNickname() { return nickname; }
    public void setNickname(String v) { this.nickname = v; }
    public String getAvatarUrl() { return avatarUrl; }
    public void setAvatarUrl(String v) { this.avatarUrl = v; }
    public String getMode() { return mode; }
    public void setMode(String v) { this.mode = v; }
    public int getScore() { return score; }
    public void setScore(int v) { this.score = v; }
    public int getTimeSec() { return timeSec; }
    public void setTimeSec(int v) { this.timeSec = v; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime v) { this.createdAt = v; }
}
