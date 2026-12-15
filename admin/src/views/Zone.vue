<template>
  <h2>国粹·山河湖海词库</h2>
  <div class="toolbar">
    <input v-model="keyword" placeholder="搜索词/分区" @keyup.enter="load(0)" />
    <select v-model="zone" @change="onZoneChange">
      <option value="">全部专区</option>
      <option value="GUOCUI">国粹专区</option>
      <option value="SHANHE">山河湖海</option>
    </select>
    <select v-model="category" @change="load(0)">
      <option value="">全部分区</option>
      <option v-for="c in filterCategories" :key="c" :value="c">{{ c }}</option>
    </select>
    <button class="btn" @click="load(0)">搜索</button>
    <span style="color:var(--muted)">共 {{ total }} 词</span>
  </div>
  <div class="card" style="margin-bottom:16px">
    <div class="form-grid">
      <label>词<input v-model="form.text" placeholder="2-4字" /></label>
      <label>专区
        <select v-model="form.zone" @change="onFormZoneChange">
          <option value="GUOCUI">国粹专区</option>
          <option value="SHANHE">山河湖海</option>
        </select></label>
      <label>分区
        <select v-model="form.category">
          <option v-for="c in CATEGORIES[form.zone]" :key="c" :value="c">{{ c }}</option>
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
    <thead><tr><th>词</th><th>专区</th><th>分区</th><th>启用</th><th>操作</th></tr></thead>
    <tbody>
      <tr v-for="z in rows" :key="z.id">
        <td style="font-size:17px">{{ z.text }}</td>
        <td>{{ z.zone === 'GUOCUI' ? '国粹专区' : '山河湖海' }}</td>
        <td>{{ z.category }}</td>
        <td>{{ z.enabled ? '是' : '否' }}</td>
        <td style="white-space:nowrap">
          <button class="ghost" @click="edit(z)">编辑</button>
          <button class="ghost" style="margin-left:6px" @click="toggle(z)">{{ z.enabled ? '停用' : '启用' }}</button>
          <button class="ghost danger" style="margin-left:6px" @click="remove(z)">删除</button>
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
import { computed, onMounted, reactive, ref } from 'vue'
import { request, type Page, type ZoneWord } from '../api/http'

const CATEGORIES: Record<string, string[]> = {
  GUOCUI: ['非遗技艺', '二十四节气', '星宿天文', '传统节日', '草木花卉', '颜色雅称', '戏曲乐器', '茶酒饮食'],
  SHANHE: ['名山', '江河', '湖泊', '海洋']
}

const rows = ref<ZoneWord[]>([])
const keyword = ref(''); const zone = ref(''); const category = ref('')
const page = ref(0); const total = ref(0); const totalPages = ref(1)
const err = ref('')
const form = reactive<ZoneWord>({ text: '', zone: 'GUOCUI', category: '非遗技艺', enabled: true })
const filterCategories = computed(() =>
  zone.value ? CATEGORIES[zone.value] : [...CATEGORIES.GUOCUI, ...CATEGORIES.SHANHE])

async function load(p: number) {
  page.value = p
  const q = `keyword=${encodeURIComponent(keyword.value)}&zone=${encodeURIComponent(zone.value)}&category=${encodeURIComponent(category.value)}&page=${p}&size=20`
  const data = await request<Page<ZoneWord>>(`/api/admin/zone?${q}`)
  rows.value = data.content; total.value = data.totalElements; totalPages.value = data.totalPages
}
function onZoneChange() { category.value = ''; load(0) }
function onFormZoneChange() { form.category = CATEGORIES[form.zone][0] }
function reset() {
  Object.assign(form, { id: undefined, text: '', zone: 'GUOCUI', category: '非遗技艺', enabled: true })
}
function edit(z: ZoneWord) { Object.assign(form, z) }
async function save() {
  err.value = ''
  if (!form.text.trim()) { err.value = '词不能为空'; return }
  try {
    if (form.id) await request(`/api/admin/zone/${form.id}`, { method: 'PUT', body: JSON.stringify(form) })
    else await request('/api/admin/zone', { method: 'POST', body: JSON.stringify(form) })
    reset(); load(page.value)
  } catch (e) { err.value = (e as Error).message }
}
async function toggle(z: ZoneWord) {
  await request(`/api/admin/zone/${z.id}`, {
    method: 'PUT', body: JSON.stringify({ ...z, enabled: !z.enabled })
  })
  load(page.value)
}
async function remove(z: ZoneWord) {
  if (!confirm(`删除「${z.text}」？种子词删除后重启会被补回，下架请用停用。`)) return
  await request(`/api/admin/zone/${z.id}`, { method: 'DELETE' })
  load(page.value)
}
onMounted(() => load(0))
</script>
