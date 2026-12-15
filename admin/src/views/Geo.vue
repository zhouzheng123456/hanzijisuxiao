<template>
  <h2>神州大地词库</h2>
  <div class="toolbar">
    <input v-model="keyword" placeholder="搜索词/类别" @keyup.enter="load(0)" />
    <select v-model="province" @change="load(0)">
      <option value="">全部省份</option>
      <option v-for="p in PROVINCES" :key="p" :value="p">{{ p }}</option>
    </select>
    <button class="btn" @click="load(0)">搜索</button>
    <span style="color:var(--muted)">共 {{ total }} 词</span>
  </div>
  <div class="card" style="margin-bottom:16px">
    <div class="form-grid">
      <label>词<input v-model="form.text" placeholder="2-4字" /></label>
      <label>省份
        <select v-model="form.province">
          <option v-for="p in PROVINCES" :key="p" :value="p">{{ p }}</option>
        </select></label>
      <label>类别
        <select v-model="form.category">
          <option v-for="c in CATEGORIES" :key="c" :value="c">{{ c }}</option>
        </select></label>
      <label>启用
        <select v-model="form.enabled">
          <option :value="true">启用</option>
          <option :value="false">停用</option>
        </select></label>
    </div>
    <button class="btn" @click="save">{{ form.id ? '保存修改' : '新增词条' }}</button>
    <button v-if="form.id" class="ghost" style="margin-left:8px" @click="reset">取消编辑</button>
    <span class="err" style="margin-left:10px">{{ err }}</span>
  </div>
  <table>
    <thead><tr><th>词</th><th>省份</th><th>类别</th><th>启用</th><th>操作</th></tr></thead>
    <tbody>
      <tr v-for="g in rows" :key="g.id">
        <td style="font-size:17px">{{ g.text }}</td>
        <td>{{ g.province }}</td>
        <td>{{ g.category }}</td>
        <td>{{ g.enabled ? '是' : '否' }}</td>
        <td style="white-space:nowrap">
          <button class="ghost" @click="edit(g)">编辑</button>
          <button class="ghost" style="margin-left:6px" @click="toggle(g)">{{ g.enabled ? '停用' : '启用' }}</button>
          <button class="ghost danger" style="margin-left:6px" @click="remove(g)">删除</button>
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
import { request, type GeoWord, type Page } from '../api/http'

const PROVINCES = ['湖北', '四川', '陕西', '江苏', '浙江', '山东', '湖南', '广东']
const CATEGORIES = ['名人', '美食', '风景', '物产', '城市']

const rows = ref<GeoWord[]>([])
const keyword = ref(''); const province = ref('')
const page = ref(0); const total = ref(0); const totalPages = ref(1)
const err = ref('')
const form = reactive<GeoWord>({ text: '', province: '湖北', category: '美食', enabled: true })

async function load(p: number) {
  page.value = p
  const q = `keyword=${encodeURIComponent(keyword.value)}&province=${encodeURIComponent(province.value)}&page=${p}&size=20`
  const data = await request<Page<GeoWord>>(`/api/admin/geo?${q}`)
  rows.value = data.content; total.value = data.totalElements; totalPages.value = data.totalPages
}
function reset() {
  Object.assign(form, { id: undefined, text: '', province: '湖北', category: '美食', enabled: true })
}
function edit(g: GeoWord) { Object.assign(form, g) }
async function save() {
  err.value = ''
  if (!form.text.trim()) { err.value = '词不能为空'; return }
  try {
    if (form.id) await request(`/api/admin/geo/${form.id}`, { method: 'PUT', body: JSON.stringify(form) })
    else await request('/api/admin/geo', { method: 'POST', body: JSON.stringify(form) })
    reset(); load(page.value)
  } catch (e) { err.value = (e as Error).message }
}
async function toggle(g: GeoWord) {
  await request(`/api/admin/geo/${g.id}`, {
    method: 'PUT', body: JSON.stringify({ ...g, enabled: !g.enabled })
  })
  load(page.value)
}
async function remove(g: GeoWord) {
  if (!confirm(`删除「${g.text}」？种子词删除后重启会被补回，下架请用停用。`)) return
  await request(`/api/admin/geo/${g.id}`, { method: 'DELETE' })
  load(page.value)
}
onMounted(() => load(0))
</script>
