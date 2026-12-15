<template>
  <h2>词库管理</h2>
  <div class="toolbar">
    <input v-model="keyword" placeholder="搜索词条" @keyup.enter="load(0)" />
    <button class="btn" @click="load(0)">搜索</button>
    <button class="ghost" @click="showImport = !showImport">批量导入</button>
    <span style="color:var(--muted)">共 {{ total }} 条</span>
  </div>
  <div v-if="showImport" class="card" style="margin-bottom:16px">
    <div class="toolbar">
      <select v-model="importType">
        <option value="WORD">词语</option><option value="IDIOM">成语</option>
        <option value="GEO">神州大地</option><option value="ATLAS">图鉴</option>
      </select>
      <select v-model.number="importDifficulty">
        <option v-for="n in 5" :key="n" :value="n">难度 {{ n }}</option>
      </select>
      <button class="btn" @click="doImport">导入</button>
      <span>{{ importMsg }}</span>
    </div>
    <textarea v-model="importText" rows="6" style="width:100%" placeholder="一行一词，重复自动跳过"></textarea>
  </div>
  <div class="card" style="margin-bottom:16px">
    <div class="form-grid">
      <label>词条<input v-model="form.text" /></label>
      <label>类型
        <select v-model="form.type">
          <option value="WORD">词语</option><option value="IDIOM">成语</option>
          <option value="GEO">神州大地</option><option value="ATLAS">图鉴</option>
        </select></label>
      <label>难度
        <select v-model.number="form.difficulty">
          <option v-for="n in 5" :key="n" :value="n">{{ n }}</option>
        </select></label>
      <label>主题<input v-model="form.theme" placeholder="如 山水/动物" /></label>
      <label>省份<input v-model="form.province" placeholder="神州大地用" /></label>
      <label>类别<input v-model="form.category" placeholder="名人/美食/风景" /></label>
      <label>释义<input v-model="form.meaning" /></label>
    </div>
    <button class="btn" @click="save">{{ form.id ? '保存修改' : '新增词条' }}</button>
    <button v-if="form.id" class="ghost" style="margin-left:8px" @click="reset">取消编辑</button>
    <span class="err" style="margin-left:10px">{{ err }}</span>
  </div>
  <table>
    <thead><tr><th>词条</th><th>类型</th><th>难度</th><th>主题</th><th>省份/类别</th><th>启用</th><th>操作</th></tr></thead>
    <tbody>
      <tr v-for="w in rows" :key="w.id">
        <td style="font-size:17px">{{ w.text }}</td><td>{{ w.type }}</td><td>{{ w.difficulty }}</td>
        <td>{{ w.theme || '-' }}</td><td>{{ w.province || '' }} {{ w.category || '' }}</td>
        <td>{{ w.enabled ? '是' : '否' }}</td>
        <td>
          <button class="ghost" @click="edit(w)">编辑</button>
          <button class="ghost danger" style="margin-left:6px" @click="remove(w)">删除</button>
        </td>
      </tr>
    </tbody>
  </table>
  <div class="toolbar" style="margin-top:14px">
    <button class="ghost" :disabled="page <= 0" @click="load(page - 1)">上一页</button>
    <span>第 {{ page + 1 }} / {{ totalPages }} 页</span>
    <button class="ghost" :disabled="page + 1 >= totalPages" @click="load(page + 1)">下一页</button>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { request, type Page, type Word } from '../api/http'

const rows = ref<Word[]>([])
const keyword = ref(''); const page = ref(0); const total = ref(0); const totalPages = ref(1)
const err = ref(''); const showImport = ref(false)
const importType = ref('IDIOM'); const importDifficulty = ref(2)
const importText = ref(''); const importMsg = ref('')
const form = reactive<Word>({ text: '', type: 'IDIOM', difficulty: 2, enabled: true })

async function load(p: number) {
  page.value = p
  const data = await request<Page<Word>>(
    `/api/admin/words?keyword=${encodeURIComponent(keyword.value)}&page=${p}&size=20`)
  rows.value = data.content; total.value = data.totalElements; totalPages.value = data.totalPages
}
function reset() { Object.assign(form, { id: undefined, text: '', type: 'IDIOM', difficulty: 2, theme: '', province: '', category: '', meaning: '', enabled: true }) }
function edit(w: Word) { Object.assign(form, w) }
async function save() {
  err.value = ''
  try {
    if (form.id) await request(`/api/admin/words/${form.id}`, { method: 'PUT', body: JSON.stringify(form) })
    else await request('/api/admin/words', { method: 'POST', body: JSON.stringify(form) })
    reset(); load(page.value)
  } catch (e) { err.value = (e as Error).message }
}
async function remove(w: Word) {
  if (!confirm(`删除「${w.text}」？`)) return
  await request(`/api/admin/words/${w.id}`, { method: 'DELETE' })
  load(page.value)
}
async function doImport() {
  const lines = importText.value.split('\n').map(s => s.trim()).filter(Boolean)
  const r = await request<{ added: number; total: number }>('/api/admin/words/import', {
    method: 'POST',
    body: JSON.stringify({ type: importType.value, difficulty: importDifficulty.value, lines })
  })
  importMsg.value = `导入 ${r.added}/${r.total} 条`
  load(0)
}
onMounted(() => load(0))
</script>
