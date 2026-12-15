package com.zixiaoxiao.repository;
import com.zixiaoxiao.entity.ZoneWord;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
public interface ZoneWordRepository extends JpaRepository<ZoneWord, Long> {
    List<ZoneWord> findByEnabledTrueOrderByIdAsc();
    List<ZoneWord> findByEnabledTrueAndZoneOrderByIdAsc(String zone);
    long countByEnabledTrueAndZone(String zone);

    /** 后台分页搜索：zone/category 为空查全部，keyword 匹配词/分区 */
    @Query("select z from ZoneWord z where (:zone = '' or z.zone = :zone) " +
           "and (:category = '' or z.category = :category) " +
           "and (:keyword = '' or z.text like concat('%', :keyword, '%') " +
           "or z.category like concat('%', :keyword, '%')) order by z.id asc")
    Page<ZoneWord> search(@Param("zone") String zone, @Param("category") String category,
                          @Param("keyword") String keyword, Pageable pageable);
}
