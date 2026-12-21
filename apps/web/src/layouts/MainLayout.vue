<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowDown, Expand, Fold, Folder, House, SwitchButton } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import AppLogo from '@/components/AppLogo.vue';
import { useAppStore } from '@/stores/app';
import { useAuthStore } from '@/stores/auth';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const app = useAppStore();

const activeMenu = computed(() =>
  route.path.startsWith('/projects') ? '/projects' : '/dashboard',
);
const pageTitle = computed(() =>
  typeof route.meta.title === 'string' ? route.meta.title : 'CodeForge',
);
const displayName = computed(() => auth.user?.nickname || auth.user?.username || '用户');

async function handleCommand(command: string) {
  if (command !== 'logout') return;
  try {
    await auth.logout();
    ElMessage.success('已退出登录');
  } catch {
    // 接口失败时本地登录态已在 store 中清理
  } finally {
    await router.replace('/auth/login');
  }
}
</script>

<template>
  <el-container class="app-shell">
    <el-aside :width="app.sidebarCollapsed ? '64px' : '220px'" class="app-shell__aside">
      <div class="app-shell__brand">
        <AppLogo v-if="!app.sidebarCollapsed" to="/dashboard" />
        <span v-else class="app-shell__brand-mark">CF</span>
      </div>
      <el-menu
        router
        :default-active="activeMenu"
        :collapse="app.sidebarCollapsed"
        :collapse-transition="false"
        class="app-shell__menu"
      >
        <el-menu-item index="/dashboard">
          <el-icon><House /></el-icon>
          <template #title>工作台</template>
        </el-menu-item>
        <el-menu-item index="/projects">
          <el-icon><Folder /></el-icon>
          <template #title>我的项目</template>
        </el-menu-item>
      </el-menu>
    </el-aside>

    <el-container class="app-shell__body">
      <el-header class="app-shell__header">
        <div class="app-shell__header-left">
          <el-button
            text
            circle
            :icon="app.sidebarCollapsed ? Expand : Fold"
            :aria-label="app.sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'"
            @click="app.toggleSidebar"
          />
          <span class="app-shell__page-title">{{ pageTitle }}</span>
        </div>
        <el-dropdown trigger="click" @command="handleCommand">
          <span class="app-shell__user">
            <span class="app-shell__avatar">{{ displayName.slice(0, 1).toUpperCase() }}</span>
            <span class="app-shell__username">{{ displayName }}</span>
            <el-icon><ArrowDown /></el-icon>
          </span>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item disabled>
                {{ auth.user?.email || auth.user?.username }}
              </el-dropdown-item>
              <el-dropdown-item divided command="logout" :icon="SwitchButton">
                退出登录
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </el-header>

      <el-main class="app-shell__main">
        <RouterView />
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped lang="scss">
.app-shell {
  min-height: 100vh;
  background: var(--cf-bg-page);
}

.app-shell__aside {
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--el-border-color-light);
  background: var(--el-bg-color);
  transition: width 0.2s ease;
}

.app-shell__brand {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 64px;
  padding: 0 12px;
}

.app-shell__brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--el-color-primary);
  color: #fff;
  font-size: 14px;
  font-weight: 600;
}

.app-shell__menu {
  flex: 1;
  border-right: none;
}

.app-shell__body {
  min-width: 0;
}

.app-shell__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 64px;
  padding: 0 20px;
  border-bottom: 1px solid var(--el-border-color-light);
  background: var(--el-bg-color);
}

.app-shell__header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.app-shell__page-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.app-shell__user {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--el-text-color-primary);
  cursor: pointer;
  outline: none;
}

.app-shell__avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: var(--el-color-primary-light-8);
  color: var(--el-color-primary);
  font-size: 13px;
  font-weight: 600;
}

.app-shell__username {
  max-width: 140px;
  overflow: hidden;
  font-size: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-shell__main {
  padding: 24px;
}

@media (max-width: 768px) {
  .app-shell__main {
    padding: 16px;
  }

  .app-shell__username {
    display: none;
  }
}
</style>
