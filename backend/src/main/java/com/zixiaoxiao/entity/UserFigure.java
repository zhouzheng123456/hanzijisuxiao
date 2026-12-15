package com.zixiaoxiao.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** 玩家已收集的历史人物 */
@Entity
@Table(name = "user_figure", uniqueConstraints =
        @UniqueConstraint(columnNames = {"openid", "figureId"}))
public class UserFigure {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 64) private String openid;
    @Column(nullable = false) private Long figureId;
    private LocalDateTime collectedAt = LocalDateTime.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getOpenid() { return openid; }
    public void setOpenid(String v) { this.openid = v; }
    public Long getFigureId() { return figureId; }
    public void setFigureId(Long v) { this.figureId = v; }
    public LocalDateTime getCollectedAt() { return collectedAt; }
    public void setCollectedAt(LocalDateTime v) { this.collectedAt = v; }
}
