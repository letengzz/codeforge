import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import {
  getMeApi,
  loginApi,
  logoutApi,
  refreshApi,
  registerApi,
  type RegisterParams,
} from '@/api/auth';
import {
  getStoredRefreshToken,
  setAccessToken,
  setRefreshHandler,
  setStoredRefreshToken,
} from '@/api/http';
import type { LoginUser } from '@/types/api';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<LoginUser | null>(null);
  const initialized = ref(false);
  const isLoggedIn = computed(() => Boolean(user.value));

  setRefreshHandler(refreshApi);

  async function login(account: string, password: string) {
    const result = await loginApi({ account, password });
    user.value = result.user ?? (await getMeApi());
    initialized.value = true;
  }

  async function register(payload: RegisterParams) {
    return registerApi(payload);
  }

  async function initialize() {
    try {
      if (!getStoredRefreshToken()) {
        user.value = null;
        return;
      }
      await refreshApi();
      user.value = await getMeApi();
    } catch {
      user.value = null;
      setAccessToken(null);
      setStoredRefreshToken(null);
    } finally {
      initialized.value = true;
    }
  }

  async function logout() {
    try {
      await logoutApi();
    } finally {
      user.value = null;
      setAccessToken(null);
      setStoredRefreshToken(null);
    }
  }

  function clearAuth() {
    user.value = null;
    setStoredRefreshToken(null);
  }

  return {
    user,
    initialized,
    isLoggedIn,
    login,
    register,
    initialize,
    logout,
    clearAuth,
  };
});
