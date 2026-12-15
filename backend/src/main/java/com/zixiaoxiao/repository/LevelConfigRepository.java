package com.zixiaoxiao.repository;
import com.zixiaoxiao.entity.LevelConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface LevelConfigRepository extends JpaRepository<LevelConfig, Long> {
    List<LevelConfig> findByEnabledTrueOrderByLevelNoAsc();
}
