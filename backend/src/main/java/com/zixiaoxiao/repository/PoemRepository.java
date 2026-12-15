package com.zixiaoxiao.repository;
import com.zixiaoxiao.entity.Poem;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface PoemRepository extends JpaRepository<Poem, Long> {
    List<Poem> findByEnabledTrue();
}
