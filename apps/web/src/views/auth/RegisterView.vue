<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { getApiErrorMessage } from '@/api/http';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const router = useRouter();
const formRef = ref<FormInstance>();
const loading = ref(false);

const form = reactive({
  username: '',
  email: '',
  nickname: '',
  password: '',
  confirmPassword: '',
});

const rules: FormRules<typeof form> = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    {
      pattern: /^[a-zA-Z0-9_-]{3,30}$/,
      message: '用户名需为 3-30 位字母、数字、下划线或中划线',
      trigger: 'blur',
    },
  ],
  email: [
    { required: true, message: '请输入邮箱', trigger: 'blur' },
    { type: 'email', message: '邮箱格式不正确', trigger: 'blur' },
  ],
  nickname: [{ max: 80, message: '昵称最多 80 个字符', trigger: 'blur' }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 10, max: 72, message: '密码长度需为 10-72 位', trigger: 'blur' },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入密码', trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) => {
        if (value !== form.password) {
          callback(new Error('两次输入的密码不一致'));
        } else {
          callback();
        }
      },
      trigger: 'blur',
    },
  ],
};

async function submit() {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;

  loading.value = true;
  try {
    await auth.register({
      username: form.username.trim(),
      email: form.email.trim(),
      password: form.password,
      nickname: form.nickname.trim() || undefined,
    });
    ElMessage.success('注册成功，请登录');
    await router.replace({ name: 'login' });
  } catch (error) {
    ElMessage.error(getApiErrorMessage(error, '注册失败，请检查输入信息'));
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <el-card class="auth-card" shadow="never">
    <h1 class="auth-card__title">创建账号</h1>
    <p class="auth-card__subtitle">注册后即可创建个人项目或加入团队</p>
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-position="top"
      @submit.prevent="submit"
    >
      <el-form-item label="用户名" prop="username">
        <el-input
          v-model="form.username"
          autocomplete="username"
          placeholder="3-30 位字母、数字、下划线或中划线"
          clearable
        />
      </el-form-item>
      <el-form-item label="邮箱" prop="email">
        <el-input
          v-model="form.email"
          autocomplete="email"
          placeholder="用于接收团队邀请与通知"
          clearable
        />
      </el-form-item>
      <el-form-item label="昵称（选填）" prop="nickname">
        <el-input v-model="form.nickname" placeholder="展示名称，默认使用用户名" clearable />
      </el-form-item>
      <el-form-item label="密码" prop="password">
        <el-input
          v-model="form.password"
          type="password"
          show-password
          autocomplete="new-password"
          placeholder="10-72 位密码"
        />
      </el-form-item>
      <el-form-item label="确认密码" prop="confirmPassword">
        <el-input
          v-model="form.confirmPassword"
          type="password"
          show-password
          autocomplete="new-password"
          placeholder="请再次输入密码"
          @keyup.enter="submit"
        />
      </el-form-item>
      <el-button type="primary" :loading="loading" class="auth-card__submit" @click="submit">
        注册
      </el-button>
    </el-form>
    <p class="auth-card__footer">
      已有账号？
      <RouterLink to="/auth/login">返回登录</RouterLink>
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
