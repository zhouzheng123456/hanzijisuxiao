package com.zixiaoxiao.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "user_progress", uniqueConstraints =
        @UniqueConstraint(columnNames = {"openid", "levelId"}))
public class UserProgress {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 64) private String openid;
    private Long levelId;
    private int stars;
    private int bestTimeSec;
    private LocalDateTime updatedAt = LocalDateTime.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getOpenid() { return openid; }
    public void setOpenid(String v) { this.openid = v; }
    public Long getLevelId() { return levelId; }
    public void setLevelId(Long v) { this.levelId = v; }
    public int getStars() { return stars; }
    public void setStars(int v) { this.stars = v; }
    public int getBestTimeSec() { return bestTimeSec; }
    public void setBestTimeSec(int v) { this.bestTimeSec = v; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime v) { this.updatedAt = v; }
}
