import { createRouter, createWebHistory } from 'vue-router'
import Dashboard from '../views/Dashboard.vue'
import Words from '../views/Words.vue'
import Poems from '../views/Poems.vue'
import Levels from '../views/Levels.vue'
import Login from '../views/Login.vue'
import { getToken } from '../api/http'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: Login },
    { path: '/', component: Dashboard },
    { path: '/words', component: Words },
    { path: '/poems', component: Poems },
    { path: '/levels', component: Levels }
  ]
})

router.beforeEach((to) => {
  if (to.path !== '/login' && !getToken()) return '/login'
})

export default router
