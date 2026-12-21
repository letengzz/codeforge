<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { CodeForgeBrand } from '@codeforge/shared-ui';

withDefaults(defineProps<{ to?: string }>(), { to: '/' });
</script>

<template>
  <RouterLink :to="to" class="app-logo" aria-label="CodeForge 首页">
    <CodeForgeBrand />
  </RouterLink>
</template>

<style scoped>
.app-logo {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
}
</style>
