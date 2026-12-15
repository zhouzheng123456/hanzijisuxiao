package com.zixiaoxiao.repository;
import com.zixiaoxiao.entity.Word;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface WordRepository extends JpaRepository<Word, Long> {
    List<Word> findByEnabledTrueAndDifficultyLessThanEqual(int maxDifficulty);
    Page<Word> findByTextContaining(String keyword, Pageable pageable);
    boolean existsByTextAndType(String text, String type);
    long countByType(String type);
}
