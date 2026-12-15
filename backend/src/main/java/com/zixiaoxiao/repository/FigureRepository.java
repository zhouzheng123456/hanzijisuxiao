package com.zixiaoxiao.repository;
import com.zixiaoxiao.entity.Figure;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
public interface FigureRepository extends JpaRepository<Figure, Long> {
    List<Figure> findByEnabledTrueOrderByIdAsc();
    List<Figure> findByEnabledTrueAndDynastyOrderByIdAsc(String dynasty);
    long countByEnabledTrueAndDynasty(String dynasty);

    /** 后台分页搜索：dynasty 为空查全部朝代，keyword 匹配姓名/典故词/身份 */
    @Query("select f from Figure f where (:dynasty = '' or f.dynasty = :dynasty) " +
           "and (:keyword = '' or f.name like concat('%', :keyword, '%') " +
           "or f.keyword like concat('%', :keyword, '%') " +
           "or f.identity like concat('%', :keyword, '%')) order by f.id asc")
    Page<Figure> search(@Param("dynasty") String dynasty,
                        @Param("keyword") String keyword, Pageable pageable);
}
