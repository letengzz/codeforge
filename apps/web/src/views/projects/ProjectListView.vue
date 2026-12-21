<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { Plus, Refresh, Search } from '@element-plus/icons-vue';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import type { ProjectScope, ProjectSummary, TeamOption } from '@codeforge/shared-types';
import { formatDateTime } from '@codeforge/shared-utils';
import { getApiErrorMessage } from '@/api/http';
import { createProjectApi, listProjectsApi } from '@/api/projects';
import { listTeamsApi, toTeamOptions } from '@/api/teams';

type RoleTagType = 'danger' | 'warning' | 'success' | 'info';

const ROLE_LABELS: Record<string, string> = {
  OWNER: '所有者',
  MAINTAINER: '维护者',
  DEVELOPER: '开发者',
  VIEWER: '只读',
};
const ROLE_TAG_TYPES: Record<string, RoleTagType> = {
  OWNER: 'danger',
  MAINTAINER: 'warning',
  DEVELOPER: 'success',
  VIEWER: 'info',
};

const route = useRoute();

const loading = ref(false);
const projects = ref<ProjectSummary[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(10);
const keyword = ref('');
const scopeFilter = ref<'ALL' | ProjectScope>('ALL');

const createVisible = ref(false);
const creating = ref(false);
const teamsLoading = ref(false);
const teamOptions = ref<TeamOption[]>([]);
const createFormRef = ref<FormInstance>();

const createForm = reactive({
  name: '',
  description: '',
  scopeType: 'PERSONAL' as ProjectScope,
  teamId: '',
});

const createRules: FormRules<typeof createForm> = {
  name: [
    { required: true, message: '请输入项目名称', trigger: 'blur' },
    { min: 2, max: 100, message: '项目名称长度需为 2-100 位', trigger: 'blur' },
  ],
  description: [{ max: 1000, message: '项目描述最多 1000 个字符', trigger: 'blur' }],
  teamId: [
    {
      validator: (_rule, value: string, callback) => {
        if (createForm.scopeType === 'TEAM' && !value) {
          callback(new Error('请选择所属团队'));
        } else {
          callback();
        }
      },
      trigger: 'change',
    },
  ],
};

function roleLabel(role: string | null): string {
  if (!role) return '-';
  return ROLE_LABELS[role] ?? role;
}

function roleTagType(role: string | null): RoleTagType {
  if (!role) return 'info';
  return ROLE_TAG_TYPES[role] ?? 'info';
}

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : formatDateTime(date);
}

async function loadProjects() {
  loading.value = true;
  try {
    const data = await listProjectsApi({
      page: page.value,
      pageSize: pageSize.value,
      keyword: keyword.value.trim() || undefined,
      scopeType: scopeFilter.value === 'ALL' ? undefined : scopeFilter.value,
    });
    projects.value = data.list;
    total.value = data.total;
  } catch (error) {
    ElMessage.error(getApiErrorMessage(error, '加载项目列表失败'));
  } finally {
    loading.value = false;
  }
}

function handleSearch() {
  page.value = 1;
  void loadProjects();
}

function handleScopeChange() {
  page.value = 1;
  void loadProjects();
}

function handlePageChange(nextPage: number) {
  page.value = nextPage;
  void loadProjects();
}

async function loadTeamOptions() {
  teamsLoading.value = true;
  try {
    const data = await listTeamsApi({ page: 1, pageSize: 100 });
    teamOptions.value = toTeamOptions(data.list);
  } catch {
    teamOptions.value = [];
  } finally {
    teamsLoading.value = false;
  }
}

function openCreateDialog() {
  Object.assign(createForm, {
    name: '',
    description: '',
    scopeType: 'PERSONAL' as ProjectScope,
    teamId: '',
  });
  createVisible.value = true;
  void loadTeamOptions();
}

function handleScopeTypeChange() {
  if (createForm.scopeType === 'PERSONAL') {
    createForm.teamId = '';
  }
}

async function submitCreate() {
  const valid = await createFormRef.value?.validate().catch(() => false);
  if (!valid) return;

  creating.value = true;
  try {
    await createProjectApi({
      name: createForm.name.trim(),
      description: createForm.description.trim() || undefined,
      scopeType: createForm.scopeType,
      teamId: createForm.scopeType === 'TEAM' ? createForm.teamId : undefined,
    });
    ElMessage.success('项目创建成功');
    createVisible.value = false;
    page.value = 1;
    await loadProjects();
  } catch (error) {
    ElMessage.error(getApiErrorMessage(error, '创建项目失败'));
  } finally {
    creating.value = false;
  }
}

onMounted(() => {
  void loadProjects();
  if (route.query.create === '1') {
    openCreateDialog();
  }
});
</script>

<template>
  <div class="project-list">
    <el-card shadow="never" class="project-list__toolbar">
      <div class="project-list__filters">
        <el-radio-group v-model="scopeFilter" @change="handleScopeChange">
          <el-radio-button value="ALL">全部</el-radio-button>
          <el-radio-button value="PERSONAL">个人项目</el-radio-button>
          <el-radio-button value="TEAM">团队项目</el-radio-button>
        </el-radio-group>
        <el-input
          v-model="keyword"
          class="project-list__search"
          placeholder="搜索项目名称或编码"
          clearable
          :prefix-icon="Search"
          @keyup.enter="handleSearch"
          @clear="handleSearch"
        />
        <el-button :icon="Search" @click="handleSearch">搜索</el-button>
        <el-button :icon="Refresh" @click="loadProjects">刷新</el-button>
      </div>
      <el-button type="primary" :icon="Plus" @click="openCreateDialog">新建项目</el-button>
    </el-card>

    <el-card shadow="never" class="project-list__table-card">
      <el-table v-loading="loading" :data="projects" stripe>
        <el-table-column label="项目" min-width="240">
          <template #default="{ row }">
            <div class="project-list__name">{{ row.name }}</div>
            <div class="project-list__desc">{{ row.description || '暂无描述' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="归属" min-width="160">
          <template #default="{ row }">
            <el-tag v-if="row.scopeType === 'TEAM'" type="primary" effect="plain">
              团队 · {{ row.team?.name || '已删除团队' }}
            </el-tag>
            <el-tag v-else type="info" effect="plain">个人</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="我的角色" width="120">
          <template #default="{ row }">
            <el-tag :type="roleTagType(row.myRole)" effect="light">
              {{ roleLabel(row.myRole) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="190">
          <template #default="{ row }">{{ formatTime(row.updatedAt) }}</template>
        </el-table-column>
        <template #empty>
          <el-empty description="还没有可访问的项目">
            <el-button type="primary" :icon="Plus" @click="openCreateDialog"
              >创建第一个项目</el-button
            >
          </el-empty>
        </template>
      </el-table>

      <div class="project-list__pagination">
        <el-pagination
          :current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          background
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <el-dialog
      v-model="createVisible"
      title="新建项目"
      width="min(520px, 92vw)"
      :close-on-click-modal="false"
    >
      <el-form ref="createFormRef" :model="createForm" :rules="createRules" label-position="top">
        <el-form-item label="项目名称" prop="name">
          <el-input
            v-model="createForm.name"
            maxlength="100"
            show-word-limit
            placeholder="例如：demo-system"
          />
        </el-form-item>
        <el-form-item label="项目描述" prop="description">
          <el-input
            v-model="createForm.description"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="简单描述项目用途（选填）"
          />
        </el-form-item>
        <el-form-item label="项目归属" prop="scopeType">
          <el-radio-group v-model="createForm.scopeType" @change="handleScopeTypeChange">
            <el-radio-button value="PERSONAL">个人项目</el-radio-button>
            <el-radio-button value="TEAM">团队项目</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="createForm.scopeType === 'TEAM'" label="所属团队" prop="teamId">
          <el-select
            v-model="createForm.teamId"
            :loading="teamsLoading"
            placeholder="请选择你有权限创建项目的团队"
            class="project-list__team-select"
          >
            <el-option
              v-for="team in teamOptions"
              :key="team.id"
              :label="team.name"
              :value="team.id"
            />
          </el-select>
          <div v-if="!teamsLoading && teamOptions.length === 0" class="project-list__hint">
            你还没有加入任何团队，可先创建或加入团队后再创建团队项目。
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">创建项目</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped lang="scss">
.project-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.project-list__toolbar {
  border-radius: var(--cf-radius-lg);

  :deep(.el-card__body) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
}

.project-list__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.project-list__search {
  width: 240px;
}

.project-list__table-card {
  border-radius: var(--cf-radius-lg);
}

.project-list__name {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.project-list__desc {
  margin-top: 4px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  line-height: 1.5;
}

.project-list__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.project-list__team-select {
  width: 100%;
}

.project-list__hint {
  margin-top: 6px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}

@media (max-width: 768px) {
  .project-list__search {
    width: 100%;
  }
}
</style>
