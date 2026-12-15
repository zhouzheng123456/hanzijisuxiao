package com.zixiaoxiao.repository;
import com.zixiaoxiao.entity.Figure;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface FigureRepository extends JpaRepository<Figure, Long> {
    List<Figure> findByEnabledTrueOrderByIdAsc();
    List<Figure> findByEnabledTrueAndDynastyOrderByIdAsc(String dynasty);
    long countByEnabledTrueAndDynasty(String dynasty);
}
