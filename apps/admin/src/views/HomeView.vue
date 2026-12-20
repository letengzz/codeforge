<script setup lang="ts">
import { API_PREFIX } from '@codeforge/api-client';
import type { ApiResponse } from '@codeforge/shared-types';
import { CodeForgeBrand } from '@codeforge/shared-ui';
import { formatDateTime } from '@codeforge/shared-utils';

const welcome: ApiResponse<{ app: string }> = {
  code: 0,
  message: 'ready',
  data: { app: 'CodeForge 管理后台' },
  timestamp: Date.now(),
};
const loadedAt = formatDateTime(new Date());
</script>

<template>
  <main class="home">
    <el-card class="home__card" shadow="never">
      <CodeForgeBrand size="large" />
      <h1 class="home__title">{{ welcome.data.app }}</h1>
      <p class="home__desc">Monorepo 工程已就绪，当前状态：{{ welcome.message }}</p>
      <div class="home__meta">
        <el-tag type="success">API Prefix: {{ API_PREFIX }}</el-tag>
        <el-tag type="info">加载时间：{{ loadedAt }}</el-tag>
      </div>
      <el-button type="primary">进入后台</el-button>
    </el-card>
  </main>
</template>
