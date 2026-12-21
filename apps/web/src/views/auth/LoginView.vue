<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Lock, User } from '@element-plus/icons-vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { getApiErrorMessage } from '@/api/http';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const formRef = ref<FormInstance>();
const loading = ref(false);

const form = reactive({
  account: '',
  password: '',
});

const rules: FormRules<typeof form> = {
  account: [{ required: true, message: '请输入账号或邮箱', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
};

async function submit() {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;

  loading.value = true;
  try {
    await auth.login(form.account.trim(), form.password);
    ElMessage.success('登录成功');
    const redirect =
      typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
        ? route.query.redirect
        : '/dashboard';
    await router.replace(redirect);
  } catch (error) {
    ElMessage.error(getApiErrorMessage(error, '登录失败，请检查账号和密码'));
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <el-card class="auth-card" shadow="never">
    <h1 class="auth-card__title">欢迎回来</h1>
    <p class="auth-card__subtitle">登录你的 CodeForge 账号继续使用</p>
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-position="top"
      size="large"
      @submit.prevent="submit"
    >
      <el-form-item label="账号或邮箱" prop="account">
        <el-input
          v-model="form.account"
          :prefix-icon="User"
          autocomplete="username"
          placeholder="请输入用户名或邮箱"
          clearable
        />
      </el-form-item>
      <el-form-item label="密码" prop="password">
        <el-input
          v-model="form.password"
          :prefix-icon="Lock"
          type="password"
          show-password
          autocomplete="current-password"
          placeholder="请输入密码"
          @keyup.enter="submit"
        />
      </el-form-item>
      <el-button type="primary" :loading="loading" class="auth-card__submit" @click="submit">
        登录
      </el-button>
    </el-form>
    <p class="auth-card__footer">
      还没有账号？
      <RouterLink to="/auth/register">立即注册</RouterLink>
    </p>
  </el-card>
</template>

<style scoped lang="scss">
.auth-card {
  border-radius: 16px;
  border: 1px solid var(--el-border-color-lighter);

  :deep(.el-card__body) {
    padding: 32px;
  }
}

.auth-card__title {
  margin: 0 0 6px;
  font-size: 24px;
  font-weight: 600;
}

.auth-card__subtitle {
  margin: 0 0 24px;
  color: var(--el-text-color-secondary);
  font-size: 14px;
}

.auth-card__submit {
  width: 100%;
  margin-top: 4px;
}

.auth-card__footer {
  margin: 20px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 14px;
  text-align: center;
}
</style>
