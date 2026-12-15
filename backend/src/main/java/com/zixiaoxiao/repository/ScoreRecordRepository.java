package com.zixiaoxiao.repository;
import com.zixiaoxiao.entity.ScoreRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface ScoreRecordRepository extends JpaRepository<ScoreRecord, Long> {
    List<ScoreRecord> findTop50ByModeOrderByScoreDescTimeSecAsc(String mode);
    List<ScoreRecord> findTop50ByOrderByScoreDescTimeSecAsc();
}
