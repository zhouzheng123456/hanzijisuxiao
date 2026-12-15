<template>
  <h2>关卡配置（{{ rows.length }} 关）</h2>
  <div class="err">{{ err }}</div>
  <table>
    <thead><tr><th>关号</th><th>章节</th><th>分区</th><th>棋盘</th><th>目标词数</th><th>时限(秒)</th><th>难度上限</th><th>大考</th><th>操作</th></tr></thead>
    <tbody>
      <tr v-for="lv in rows" :key="lv.id">
        <td>{{ lv.levelNo }}</td><td>{{ lv.chapter }}</td><td>{{ lv.zone }}</td>
        <td><input type="number" v-model.number="lv.boardSize" style="width:60px" /></td>
        <td><input type="number" v-model.number="lv.targetWords" style="width:60px" /></td>
        <td><input type="number" v-model.number="lv.timeLimitSec" style="width:70px" /></td>
        <td><input type="number" v-model.number="lv.maxDifficulty" style="width:60px" /></td>
        <td>{{ lv.exam ? '是' : '-' }}</td>
        <td><button class="ghost" @click="save(lv)">{{ savedId === lv.id ? '已保存' : '保存' }}</button></td>
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { request, type LevelConfig } from '../api/http'

const rows = ref<LevelConfig[]>([])
const err = ref(''); const savedId = ref<number | null>(null)

async function load() {
  try { rows.value = await request<LevelConfig[]>('/api/admin/levels') }
  catch (e) { err.value = (e as Error).message }
}
async function save(lv: LevelConfig) {
  await request(`/api/admin/levels/${lv.id}`, { method: 'PUT', body: JSON.stringify(lv) })
  savedId.value = lv.id
}
onMounted(load)
</script>
