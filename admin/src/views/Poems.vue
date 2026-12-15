<template>
  <h2>诗词库（{{ rows.length }} 联）</h2>
  <div class="card" style="margin-bottom:16px">
    <div class="form-grid">
      <label>上句<input v-model="form.upperLine" /></label>
      <label>下句<input v-model="form.lowerLine" /></label>
      <label>作者<input v-model="form.author" /></label>
      <label>朝代<input v-model="form.dynasty" placeholder="唐/宋" /></label>
      <label>篇名<input v-model="form.title" /></label>
      <label>主题<input v-model="form.theme" placeholder="山水/送别" /></label>
      <label>熟悉度
        <select v-model.number="form.familiarity">
          <option :value="1">L1 必背</option><option :value="2">L2 常见</option><option :value="3">L3 冷门</option>
        </select></label>
      <label>赏析一句<input v-model="form.note" /></label>
    </div>
    <button class="btn" @click="save">新增诗联</button>
    <span class="err" style="margin-left:10px">{{ err }}</span>
  </div>
  <table>
    <thead><tr><th>上句</th><th>下句</th><th>作者</th><th>朝代</th><th>篇名</th><th>主题</th><th>熟悉度</th><th>操作</th></tr></thead>
    <tbody>
      <tr v-for="p in rows" :key="p.id">
        <td>{{ p.upperLine }}</td><td>{{ p.lowerLine }}</td><td>{{ p.author }}</td>
        <td>{{ p.dynasty }}</td><td>{{ p.title }}</td><td>{{ p.theme }}</td><td>{{ p.familiarity }}</td>
        <td><button class="ghost danger" @click="remove(p)">删除</button></td>
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { request, type Poem } from '../api/http'

const rows = ref<Poem[]>([])
const err = ref('')
const form = reactive<Poem>({ upperLine: '', lowerLine: '', familiarity: 1, enabled: true })

async function load() { rows.value = await request<Poem[]>('/api/admin/poems') }
async function save() {
  err.value = ''
  try {
    await request('/api/admin/poems', { method: 'POST', body: JSON.stringify(form) })
    Object.assign(form, { upperLine: '', lowerLine: '', author: '', dynasty: '', title: '', theme: '', note: '' })
    load()
  } catch (e) { err.value = (e as Error).message }
}
async function remove(p: Poem) {
  if (!confirm(`删除「${p.upperLine}」？`)) return
  await request(`/api/admin/poems/${p.id}`, { method: 'DELETE' })
  load()
}
onMounted(load)
</script>
