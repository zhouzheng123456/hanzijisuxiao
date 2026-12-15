<template>
  <div v-if="$route.path === '/login'"><router-view /></div>
  <div v-else class="layout">
    <aside>
      <div class="logo">汉字极速消</div>
      <div class="logo-sub">后台管理</div>
      <nav>
        <router-link to="/">数据看板</router-link>
        <router-link to="/words">词库管理</router-link>
        <router-link to="/poems">诗词库</router-link>
        <router-link to="/levels">关卡配置</router-link>
        <router-link to="/figures">历史人物</router-link>
        <router-link to="/geo">山河图词库</router-link>
      </nav>
      <button class="logout" @click="logout">退出登录</button>
    </aside>
    <main><router-view /></main>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { setToken } from './api/http'

const router = useRouter()
function logout() {
  setToken('')
  router.push('/login')
}
</script>
