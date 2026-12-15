package com.zixiaoxiao.repository;
import com.zixiaoxiao.entity.GeoWord;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
public interface GeoWordRepository extends JpaRepository<GeoWord, Long> {
    List<GeoWord> findByEnabledTrueOrderByIdAsc();
    List<GeoWord> findByEnabledTrueAndProvinceOrderByIdAsc(String province);
    long countByEnabledTrueAndProvince(String province);

    /** 后台分页搜索：province 为空查全部省份，keyword 匹配词/类别 */
    @Query("select g from GeoWord g where (:province = '' or g.province = :province) " +
           "and (:keyword = '' or g.text like concat('%', :keyword, '%') " +
           "or g.category like concat('%', :keyword, '%')) order by g.id asc")
    Page<GeoWord> search(@Param("province") String province,
                         @Param("keyword") String keyword, Pageable pageable);
}
