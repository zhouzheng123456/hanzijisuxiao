<template>
  <div v-if="$route.path === '/login'"><router-view /></div>
  <div v-else class="layout">
    <aside>
      <div class="brand">
        <div class="seal">消</div>
        <div>
          <div class="logo">汉字极速消</div>
          <div class="logo-sub">后台管理</div>
        </div>
      </div>
      <nav>
        <router-link to="/"><span class="ico">览</span>数据看板</router-link>
        <router-link to="/words"><span class="ico">词</span>词库管理</router-link>
        <router-link to="/poems"><span class="ico">诗</span>诗词库</router-link>
        <router-link to="/levels"><span class="ico">关</span>关卡配置</router-link>
        <router-link to="/figures"><span class="ico">历</span>历史人物</router-link>
        <router-link to="/geo"><span class="ico">州</span>神州大地词库</router-link>
        <router-link to="/zone"><span class="ico">粹</span>国粹·山河湖海词库</router-link>
      </nav>
      <button class="logout" @click="logout">退出登录</button>
    </aside>
    <main>
      <div class="topbar">
        <span class="dot"></span>
        <span class="t">{{ pageTitle }}</span>
        <span class="s">汉字极速消 · 内容运营后台</span>
      </div>
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { setToken } from './api/http'

const router = useRouter()
const route = useRoute()
const titles: Record<string, string> = {
  '/': '数据看板',
  '/words': '词库管理',
  '/poems': '诗词库',
  '/levels': '关卡配置',
  '/figures': '历史人物',
  '/geo': '神州大地词库',
  '/zone': '国粹·山河湖海词库'
}
const pageTitle = computed(() => titles[route.path] ?? '后台管理')
function logout() {
  setToken('')
  router.push('/login')
}
</script>
