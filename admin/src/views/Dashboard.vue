<template>
  <h2>数据看板</h2>
  <div class="err">{{ err }}</div>
  <div class="stats">
    <div class="stat"><div class="ico purple">词</div><div><div class="v">{{ d.words ?? '-' }}</div><div class="l">词条总数</div></div></div>
    <div class="stat"><div class="ico red">成</div><div><div class="v">{{ d.idioms ?? '-' }}</div><div class="l">成语</div></div></div>
    <div class="stat"><div class="ico ">诗</div><div><div class="v">{{ d.poems ?? '-' }}</div><div class="l">诗词联数</div></div></div>
    <div class="stat"><div class="ico jade">关</div><div><div class="v">{{ d.levels ?? '-' }}</div><div class="l">关卡</div></div></div>
    <div class="stat"><div class="ico red">历</div><div><div class="v">{{ d.figures ?? '-' }}</div><div class="l">历史人物</div></div></div>
    <div class="stat"><div class="ico jade">州</div><div><div class="v">{{ d.geo ?? '-' }}</div><div class="l">神州大地词</div></div></div>
    <div class="stat"><div class="ico ">粹</div><div><div class="v">{{ d.zone ?? '-' }}</div><div class="l">国粹·山河湖海词</div></div></div>
    <div class="stat"><div class="ico purple">绩</div><div><div class="v">{{ d.scores ?? '-' }}</div><div class="l">成绩记录</div></div></div>
  </div>
  <div class="card" style="margin-top:18px;line-height:1.9;color:var(--ink-soft)">
    闭环说明：后台维护词库与关卡 → 小游戏拉取 /api/game/words、/api/game/levels 组棋盘 →
    玩家成绩回传 /api/game/progress、/api/game/score → 排行榜与看板更新。
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { request } from '../api/http'

const d = ref<Record<string, number>>({})
const err = ref('')
onMounted(async () => {
  try { d.value = await request('/api/admin/dashboard') }
  catch (e) { err.value = (e as Error).message }
})
</script>
