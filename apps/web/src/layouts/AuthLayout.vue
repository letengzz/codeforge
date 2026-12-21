<script setup lang="ts">
import { RouterView } from 'vue-router';
import AppLogo from '@/components/AppLogo.vue';
</script>

<template>
  <div class="auth-layout">
    <div class="auth-layout__glow auth-layout__glow--left" />
    <div class="auth-layout__glow auth-layout__glow--right" />
    <main class="auth-layout__main">
      <div class="auth-layout__brand">
        <AppLogo />
        <p class="auth-layout__tagline">从模板到代码，一站式工程生成平台</p>
      </div>
      <RouterView />
    </main>
  </div>
</template>

<style scoped lang="scss">
.auth-layout {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: 32px 16px;
  overflow: hidden;
  background: var(--cf-bg-page);
}

.auth-layout__glow {
  position: absolute;
  width: 420px;
  height: 420px;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.35;
  pointer-events: none;

  &--left {
    top: -120px;
    left: -80px;
    background: var(--el-color-primary-light-5);
  }

  &--right {
    right: -100px;
    bottom: -140px;
    background: var(--el-color-success-light-5);
  }
}

.auth-layout__main {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 24px;
  width: min(440px, 100%);
}

.auth-layout__brand {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  text-align: center;
}

.auth-layout__tagline {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}
</style>
