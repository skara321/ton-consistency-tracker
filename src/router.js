import { createRouter, createWebHistory } from 'vue-router'
import HomeView from './views/HomeView.vue'
import JsonView from './views/JsonView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/',     name: 'home', component: HomeView },
    { path: '/json', name: 'json', component: JsonView },
  ],
})

export default router