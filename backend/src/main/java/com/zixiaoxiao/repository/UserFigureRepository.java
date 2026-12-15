package com.zixiaoxiao.repository;
import com.zixiaoxiao.entity.UserFigure;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface UserFigureRepository extends JpaRepository<UserFigure, Long> {
    Optional<UserFigure> findByOpenidAndFigureId(String openid, Long figureId);
    List<UserFigure> findByOpenidOrderByCollectedAtAsc(String openid);
}
