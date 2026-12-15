<template>
  <div class="login">
    <div class="box">
      <div class="seal big">消</div>
      <h1>汉字极速消</h1>
      <p>后台管理 · 输入管理令牌</p>
      <input v-model="token" type="password" placeholder="ADMIN_TOKEN（开发默认 dev-admin-token）"
             @keyup.enter="login" />
      <button class="btn" @click="login">进入后台</button>
      <div class="err">{{ err }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { setToken, request } from '../api/http'

const token = ref('')
const err = ref('')
const router = useRouter()

async function login() {
  setToken(token.value.trim())
  try {
    await request('/api/admin/dashboard')
    router.push('/')
  } catch (e) {
    err.value = '令牌不正确或后端未启动：' + (e as Error).message
    setToken('')
  }
}
</script>

<style scoped>
.login { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; }
.box {
  background: var(--card); border: 1px solid var(--border); border-radius: 24px;
  padding: 44px 40px; width: 400px; max-width: 100%; text-align: center;
  box-shadow: 0 18px 48px rgba(35, 38, 77, 0.12);
}
.seal.big { width: 64px; height: 64px; border-radius: 18px; font-size: 38px; margin: 0 auto 18px; }
h1 { font-family: "Songti SC", SimSun, serif; letter-spacing: 8px; font-size: 34px; color: var(--ink); text-indent: 8px; }
p { color: var(--muted); margin: 10px 0 26px; letter-spacing: 2px; font-size: 13.5px; }
input { width: 100%; margin-bottom: 14px; padding: 12px 14px; }
button { width: 100%; padding: 12px; font-size: 15px; }
</style>
