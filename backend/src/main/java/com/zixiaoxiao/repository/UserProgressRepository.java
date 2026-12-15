package com.zixiaoxiao.repository;
import com.zixiaoxiao.entity.UserProgress;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface UserProgressRepository extends JpaRepository<UserProgress, Long> {
    Optional<UserProgress> findByOpenidAndLevelId(String openid, Long levelId);
    List<UserProgress> findByOpenid(String openid);
}
