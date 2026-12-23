import { createRouter, createWebHashHistory } from 'vue-router'
import Dashboard from '../views/Dashboard.vue'

export default createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: Dashboard },
    { path: '/server/:id', name: 'server', component: () => import('../views/ServerDetail.vue') }
  ],
  scrollBehavior(to, from, saved) {
    return saved || { top: 0 }
  }
})
