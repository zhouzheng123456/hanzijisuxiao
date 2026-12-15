<template>
  <div class="login">
    <div class="box">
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
.login { min-height: 100vh; display: flex; align-items: center; justify-content: center; }
.box { background: #fffdf6; border: 1px solid #d8c49c; border-radius: 18px; padding: 40px; width: 380px; text-align: center; }
h1 { font-family: "Songti SC", SimSun, serif; letter-spacing: 8px; font-size: 36px; }
p { color: #8a7a63; margin: 8px 0 24px; letter-spacing: 2px; }
input { width: 100%; margin-bottom: 14px; padding: 11px; }
button { width: 100%; padding: 11px; }
</style>
