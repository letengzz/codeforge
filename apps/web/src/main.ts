import ElementPlus from 'element-plus';
import { createPinia } from 'pinia';
import { createApp } from 'vue';
import 'element-plus/dist/index.css';
import './styles/index.scss';
import App from './App.vue';
import { router } from './router';
import { useAuthStore } from './stores/auth';

const app = createApp(App);
const pinia = createPinia();

// 必须先安装 Pinia，再安装 Router，确保路由守卫中可以访问 Store
app.use(pinia);
app.use(router);
app.use(ElementPlus);

// 登录状态全局过期处理：清理状态并跳转登录页（只注册一次）
window.addEventListener('auth:expired', () => {
  const auth = useAuthStore(pinia);
  auth.clearAuth();
  const current = router.currentRoute.value;
  if (current.name !== 'login') {
    void router.replace({
      name: 'login',
      query: { redirect: current.fullPath },
    });
  }
});

app.mount('#app');
