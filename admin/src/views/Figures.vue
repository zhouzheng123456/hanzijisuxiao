<template>
  <h2>历史人物</h2>
  <div class="toolbar">
    <input v-model="keyword" placeholder="搜索姓名/典故/身份" @keyup.enter="load(0)" />
    <select v-model="dynasty" @change="load(0)">
      <option value="">全部朝代</option>
      <option v-for="d in DYNASTIES" :key="d" :value="d">{{ d }}</option>
    </select>
    <button class="btn" @click="load(0)">搜索</button>
    <span style="color:var(--muted)">共 {{ total }} 人</span>
  </div>
  <div class="card" style="margin-bottom:16px">
    <div class="form-grid">
      <label>姓名<input v-model="form.name" placeholder="2-4字" /></label>
      <label>朝代
        <select v-model="form.dynasty">
          <option v-for="d in DYNASTIES" :key="d" :value="d">{{ d }}</option>
        </select></label>
      <label>身份<input v-model="form.identity" placeholder="帝王/名臣/名将…" /></label>
      <label>稀有度
        <select v-model="form.rarity">
          <option value="普通">普通</option>
          <option value="稀有">稀有</option>
          <option value="传说">传说</option>
        </select></label>
      <label>典故词<input v-model="form.keyword" placeholder="如 三顾茅庐" /></label>
      <label>简介<input v-model="form.intro" placeholder="一句话介绍" /></label>
      <label>启用
        <select v-model="form.enabled">
          <option :value="true">启用</option>
          <option :value="false">停用</option>
        </select></label>
    </div>
    <button class="btn" @click="save">{{ form.id ? '保存修改' : '新增人物' }}</button>
    <button v-if="form.id" class="ghost" style="margin-left:8px" @click="reset">取消编辑</button>
    <span class="err" style="margin-left:10px">{{ err }}</span>
  </div>
  <table>
    <thead><tr><th>姓名</th><th>朝代</th><th>身份</th><th>稀有度</th><th>典故词</th><th>简介</th><th>启用</th><th>操作</th></tr></thead>
    <tbody>
      <tr v-for="f in rows" :key="f.id">
        <td style="font-size:17px">{{ f.name }}</td>
        <td>{{ f.dynasty }}</td>
        <td>{{ f.identity || '-' }}</td>
        <td :style="{ color: rarityColor(f.rarity) }">{{ f.rarity || '-' }}</td>
        <td>{{ f.keyword || '-' }}</td>
        <td style="max-width:320px">{{ f.intro || '-' }}</td>
        <td>{{ f.enabled ? '是' : '否' }}</td>
        <td style="white-space:nowrap">
          <button class="ghost" @click="edit(f)">编辑</button>
          <button class="ghost" style="margin-left:6px" @click="toggle(f)">{{ f.enabled ? '停用' : '启用' }}</button>
          <button class="ghost danger" style="margin-left:6px" @click="remove(f)">删除</button>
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
import { request, type Figure, type Page } from '../api/http'

const DYNASTIES = ['商', '西周', '东周（春秋/战国）', '秦', '西汉', '东汉', '三国', '西晋',
  '东晋十六国', '南北朝', '隋', '唐', '五代十国', '宋（北宋/南宋）', '辽金西夏', '元', '明', '清', '近代']

const rows = ref<Figure[]>([])
const keyword = ref(''); const dynasty = ref('')
const page = ref(0); const total = ref(0); const totalPages = ref(1)
const err = ref('')
const form = reactive<Figure>({ name: '', dynasty: '唐', rarity: '普通', enabled: true })

function rarityColor(r?: string) {
  return r === '传说' ? '#f5a623' : r === '稀有' ? '#8b5cf6' : '#8a8fb3'
}
async function load(p: number) {
  page.value = p
  const q = `keyword=${encodeURIComponent(keyword.value)}&dynasty=${encodeURIComponent(dynasty.value)}&page=${p}&size=20`
  const data = await request<Page<Figure>>(`/api/admin/figures?${q}`)
  rows.value = data.content; total.value = data.totalElements; totalPages.value = data.totalPages
}
function reset() {
  Object.assign(form, { id: undefined, name: '', dynasty: '唐', identity: '', rarity: '普通', keyword: '', intro: '', enabled: true })
}
function edit(f: Figure) { Object.assign(form, f) }
async function save() {
  err.value = ''
  if (!form.name.trim()) { err.value = '姓名不能为空'; return }
  try {
    if (form.id) await request(`/api/admin/figures/${form.id}`, { method: 'PUT', body: JSON.stringify(form) })
    else await request('/api/admin/figures', { method: 'POST', body: JSON.stringify(form) })
    reset(); load(page.value)
  } catch (e) { err.value = (e as Error).message }
}
async function toggle(f: Figure) {
  await request(`/api/admin/figures/${f.id}`, {
    method: 'PUT', body: JSON.stringify({ ...f, enabled: !f.enabled })
  })
  load(page.value)
}
async function remove(f: Figure) {
  if (!confirm(`删除「${f.name}」？种子人物删除后重启会被补回，下架请用停用。`)) return
  await request(`/api/admin/figures/${f.id}`, { method: 'DELETE' })
  load(page.value)
}
onMounted(() => load(0))
</script>
