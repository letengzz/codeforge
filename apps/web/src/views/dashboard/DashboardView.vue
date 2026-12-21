<script setup lang="ts">
import { computed } from 'vue';
import { ArrowRight, Folder, Plus, User } from '@element-plus/icons-vue';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const displayName = computed(() => auth.user?.nickname || auth.user?.username || '开发者');
</script>

<template>
  <div class="dashboard">
    <section class="dashboard__hero">
      <div>
        <h2 class="dashboard__title">你好，{{ displayName }}</h2>
        <p class="dashboard__subtitle">
          欢迎回到 CodeForge，在这里管理你的项目、团队与代码生成任务。
        </p>
      </div>
      <el-icon class="dashboard__hero-icon"><User /></el-icon>
    </section>

    <el-row :gutter="16">
      <el-col :xs="24" :sm="12">
        <el-card shadow="never" class="dashboard__card">
          <div class="dashboard__card-head">
            <el-icon><Folder /></el-icon>
            <span>我的项目</span>
          </div>
          <p class="dashboard__card-desc">查看你参与的个人项目与团队项目，按权限进行配置与协作。</p>
          <RouterLink to="/projects">
            <el-button type="primary" plain>
              进入项目列表
              <el-icon class="el-icon--right"><ArrowRight /></el-icon>
            </el-button>
          </RouterLink>
        </el-card>
      </el-col>
      <el-col :xs="24" :sm="12">
        <el-card shadow="never" class="dashboard__card">
          <div class="dashboard__card-head">
            <el-icon><Plus /></el-icon>
            <span>新建项目</span>
          </div>
          <p class="dashboard__card-desc">
            创建个人项目或团队项目，后续可关联模板、插件并生成工程代码。
          </p>
          <RouterLink to="/projects?create=1">
            <el-button type="primary">
              去创建项目
              <el-icon class="el-icon--right"><ArrowRight /></el-icon>
            </el-button>
          </RouterLink>
        </el-card>
      </el-col>
    </el-row>

    <el-card shadow="never" class="dashboard__account">
      <template #header>账号信息</template>
      <el-descriptions :column="1" border>
        <el-descriptions-item label="用户名">{{ auth.user?.username }}</el-descriptions-item>
        <el-descriptions-item label="昵称">{{ auth.user?.nickname || '-' }}</el-descriptions-item>
        <el-descriptions-item label="邮箱">{{ auth.user?.email || '-' }}</el-descriptions-item>
      </el-descriptions>
    </el-card>
  </div>
</template>

<style scoped lang="scss">
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.dashboard__hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 24px 28px;
  border-radius: var(--cf-radius-lg);
  background: linear-gradient(120deg, var(--el-color-primary-light-8), var(--el-bg-color));
  border: 1px solid var(--el-border-color-lighter);
}

.dashboard__title {
  margin: 0 0 8px;
  font-size: 22px;
  font-weight: 600;
}

.dashboard__subtitle {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 14px;
  line-height: 1.6;
}

.dashboard__hero-icon {
  font-size: 56px;
  color: var(--el-color-primary);
  opacity: 0.6;
}

.dashboard__card {
  height: 100%;
  margin-bottom: 16px;
  border-radius: var(--cf-radius-lg);
}

.dashboard__card-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 16px;
  font-weight: 600;
}

.dashboard__card-desc {
  margin: 0 0 16px;
  color: var(--el-text-color-secondary);
  font-size: 14px;
  line-height: 1.6;
}

.dashboard__account {
  border-radius: var(--cf-radius-lg);
}
</style>
