# CodeForge

CodeForge 是一个基于 Monorepo 的代码生成平台，包含用户前台、管理后台、API 服务、异步 Worker 以及多个可复用公共包。

## 技术栈

- **运行时**：Node.js 22 LTS
- **包管理器**：pnpm 10（`packageManager: pnpm@10.0.0`）
- **前端**：Vue 3 + TypeScript + Vite + Element Plus + Pinia + Vue Router
- **后端**：NestJS + Prisma + PostgreSQL + JWT/Passport + Pino（Worker 为独立进程）
- **规范**：ESLint + Prettier + TypeScript 严格模式

## 目录结构

```text
codeforge/
├── apps/
│   ├── web/                  # 用户前台（Vue 3，默认端口 5173）
│   ├── admin/                # 管理后台（Vue 3，默认端口 5174）
│   ├── server/               # API 服务（NestJS，默认端口 3000）
│   └── worker/               # 后台 Worker（NestJS 独立应用）
├── packages/
│   ├── shared-types/         # DTO、枚举和跨应用类型
│   ├── shared-utils/         # 不依赖框架的工具函数
│   ├── shared-ui/            # 用户端和管理端可复用组件
│   ├── api-client/           # 统一 HTTP 客户端及 API 类型
│   ├── generator-core/       # 生成上下文、执行器、渲染器
│   └── generator-plugins/    # 内置技术栈插件
├── docs/                     # 项目文档
├── prisma/                   # Prisma Schema 与迁移
├── docker/                   # Docker 与 Compose 配置
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── eslint.config.mjs
├── .env.example
└── .gitignore
```

## 快速开始

### 环境要求

- Node.js 22 LTS
- pnpm 10（可通过 `corepack enable` 启用）
- Git
- Docker Desktop 或 Docker Engine（含 Compose v2，用于本地基础设施）

### 安装依赖

```bash
pnpm install
```

### 环境变量

复制示例文件后按需修改：

```bash
cp .env.example .env
```

`.env` 不会被 Git 跟踪，请勿提交真实密钥。

后端启动时会校验必需环境变量：`DATABASE_URL`、`REDIS_URL`、`JWT_ACCESS_SECRET`、`JWT_REFRESH_SECRET`（两个 JWT 密钥均不少于 32 位且不能相同），可选 `JWT_ACCESS_TTL`（默认 `15m`）、`JWT_REFRESH_TTL_DAYS`（默认 `14`）、`WEB_ORIGIN`、`ADMIN_ORIGIN`。校验失败时进程会直接退出并给出具体字段提示。

### 启动基础服务（Docker）

使用 Docker Compose 启动 PostgreSQL、Redis 和 MinIO：

```bash
cd docker
cp .env.docker.example .env
# 编辑 .env，替换所有 change_me，并保持与根目录 .env 中的密码一致
docker compose --env-file .env up -d
docker compose ps
```

服务地址：

| 服务 | 地址 | 端口 |
| --- | --- | --- |
| PostgreSQL | `localhost` | 5432 |
| Redis（密码认证） | `localhost` | 6379 |
| MinIO API | `http://localhost` | 9000 |
| MinIO Console | `http://localhost` | 9001 |

启动后可访问 `http://localhost:9001`，使用 `docker/.env` 中的账号密码登录并创建 Bucket `codeforge`（开发阶段手动创建，不开放匿名读写）。

常用操作：

```bash
docker compose logs -f postgres   # 查看日志，可替换为 redis / minio
docker compose down               # 停止服务，保留数据卷
docker compose down -v            # 停止并清空本地数据（危险操作）
```

### 初始化数据库（Prisma）

Schema 位于 `prisma/schema.prisma`，已提交初始迁移 `prisma/migrations/*_init_core` 与邀请拒绝状态迁移 `prisma/migrations/*_add_invitation_declined`。在 Docker 基础服务启动后执行：

```bash
pnpm db:generate     # 生成 Prisma Client
pnpm db:migrate      # 开发环境执行迁移（首次会应用 init_core）
pnpm db:seed         # 初始化平台角色、权限与首个管理员（幂等）
```

Seed 通过环境变量 `BOOTSTRAP_ADMIN_USERNAME`、`BOOTSTRAP_ADMIN_EMAIL`、`BOOTSTRAP_ADMIN_PASSWORD` 创建首个管理员，密码使用 Argon2id 哈希保存。管理员创建完成后应从环境中移除 `BOOTSTRAP_ADMIN_PASSWORD`；重复执行 Seed 不会重复创建角色、权限或用户，也不会重置已有管理员密码。

其他数据库脚本：

```bash
pnpm db:deploy       # 生产环境应用迁移（不要在生产执行 migrate dev）
pnpm db:studio       # 打开 Prisma Studio
```

### 启动应用

建议每个应用单独启动，便于定位日志；也可使用 `pnpm dev` 并行启动全部应用。

```bash
pnpm dev:web      # 用户前台  http://localhost:5173
pnpm dev:admin    # 管理后台  http://localhost:5174
pnpm dev:server   # API 服务  http://localhost:3000
pnpm dev:worker   # 后台 Worker（独立进程）
```

API 服务启动后可访问：

| 地址 | 说明 |
| --- | --- |
| `http://localhost:3000/api/v1/health` | 健康检查（校验数据库连通性，公开接口） |
| `http://localhost:3000/api/docs` | Swagger 文档（生产环境自动关闭） |

## 后端 API（认证与 RBAC）

所有业务接口统一挂载 `/api/v1`，成功响应为 `{ code: 0, message: "success", data, timestamp }`，错误响应为 `{ code: 4xx/5xx, message, data: null, timestamp, path }`。除标注「公开」的接口外均需 `Authorization: Bearer <accessToken>`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/auth/register` | 注册（公开；邮箱必填，用户名/邮箱唯一） |
| POST | `/auth/login` | 账号或邮箱登录，签发 Access Token 与 Refresh Token |
| POST | `/auth/refresh` | 轮换 Refresh Token；旧令牌重放会撤销会话 |
| POST | `/auth/logout` | 撤销当前会话 |
| POST | `/auth/logout-all` | 撤销当前用户全部会话 |
| GET | `/auth/me` | 当前登录用户 |
| GET | `/users/sessions` | 查看当前用户的有效登录设备 |
| DELETE | `/users/sessions/:id` | 撤销指定会话 |
| GET | `/admin/me/permissions` | 当前用户的权限编码与管理菜单 |
| GET / POST | `/admin/roles` | 角色列表 / 创建角色 |
| GET / PATCH / DELETE | `/admin/roles/:id` | 角色详情 / 更新 / 删除 |
| PUT | `/admin/roles/:id/permissions` | 设置角色权限 |
| GET | `/admin/permissions` | 权限列表 |
| PUT | `/admin/users/:id/roles` | 设置用户角色 |

认证约定：

- Access Token 默认 15 分钟；Refresh Token 默认 14 天，每次刷新都轮换，数据库仅保存其 SHA-256 哈希。
- 密码使用 Argon2id 哈希；登录失败统一返回「账号或密码错误」。
- 用户是否登录由全局 JWT Guard 判断，平台权限由全局 RBAC Guard 判断（`@RequirePermissions()` + `admin:{resource}:{action}` 编码），`SUPER_ADMIN` 自动通过权限校验。
- 系统内置角色 `SUPER_ADMIN` 不允许删除、停用或修改编码；不允许移除最后一个超级管理员；普通管理员不能修改自己的角色，也不能授予超出自身权限范围的角色或权限。
- 登录成功/失败、角色创建/更新/删除、角色权限变更、用户角色变更均写入 `sys_operation_log`，日志不记录密码与 Token。

## 后端 API（团队与项目）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST / GET | `/teams` | 创建团队 / 我加入的团队列表（分页） |
| GET / PATCH / DELETE | `/teams/:id` | 团队详情 / 修改资料 / 软删除（需提交 `confirmCode` 团队标识，仅 OWNER） |
| GET | `/teams/:id/members` | 团队成员列表 |
| PATCH | `/teams/:id/members/:userId/role` | 调整成员角色（不允许直接授予或降级 OWNER） |
| DELETE | `/teams/:id/members/:userId` | 移除成员 |
| POST | `/teams/:id/transfer-ownership` | 转移团队所有权（需再次输入当前账号密码） |
| POST / GET | `/teams/:id/invitations` | 创建邀请（原始 Token 仅返回一次，库中只存哈希）/ 邀请列表 |
| DELETE | `/teams/:id/invitations/:invitationId` | 撤销邀请 |
| POST | `/team-invitations/:token/accept` | 接受邀请（校验邮箱归属、有效期与团队状态） |
| POST | `/team-invitations/:token/decline` | 拒绝邀请 |
| POST / GET | `/projects` | 创建个人/团队项目 / 我参与的项目列表（按权限过滤，支持分页、类型、关键字） |
| GET / PATCH / DELETE | `/projects/:id` | 项目详情 / 修改基本信息 / 软删除 |
| GET / POST | `/projects/:id/members` | 项目成员列表 / 添加成员（仅已注册用户） |
| PATCH / DELETE | `/projects/:id/members/:userId` | 调整项目成员角色 / 移除成员 |
| POST | `/projects/:id/transfer-ownership` | 转移项目所有权（需再次输入当前账号密码） |

团队与项目权限约定：

- 团队角色为 `OWNER / ADMIN / MEMBER / VIEWER`；`ADMIN` 不能修改或移除 `OWNER`，团队始终保留一名 `OWNER`，所有权只能通过转移接口变更。
- 项目角色为 `OWNER / MAINTAINER / DEVELOPER / VIEWER`，统一由 `ProjectAccessService.assertAccess(projectId, userId, action)` 校验；个人项目与团队项目都通过 `gen_project_member` 授权，团队项目还需所属团队未删除且处于 `ACTIVE`。
- 项目创建时自动写入 OWNER 成员关系与初始配置（`gen_project_config`，`configVersion = 1`）；`code` 由服务端生成并在同所有者下唯一。
- 删除团队/项目均为软删除：保留版本、任务与产物关联，删除后相关接口返回 404 或 403；存在运行中生成任务时阻止删除。
- 邀请、成员、角色、所有权转移与删除操作均写入 `sys_operation_log`，不记录密码与邀请 Token。

## 用户前台（Vue）

`apps/web` 已完成登录注册、路由鉴权与会话恢复：

- 路由：`/auth/login`、`/auth/register`、`/dashboard`、`/projects`、`/403`、404。
- Axios 客户端（`src/api/http.ts`）：Access Token 仅保存在内存，遇到 401 时并发请求只触发一次 Refresh；刷新失败清理登录态并跳转登录页。
- 当前后端 Refresh Token 采用 JSON Body 传递，前端将 Refresh Token 保存在 `localStorage` 用于页面刷新后恢复会话；后续改为 HttpOnly Cookie 方案时可移除该持久化逻辑。
- `ProjectListView` 已接入 `GET /projects` 与 `POST /projects`（支持个人/团队项目创建、筛选、搜索与分页）。

## 常用脚本

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 并行启动所有应用的开发模式 |
| `pnpm build` | 构建所有应用与公共包 |
| `pnpm typecheck` | 全仓库 TypeScript 类型检查 |
| `pnpm lint` | 全仓库 ESLint 检查 |
| `pnpm lint:fix` | 自动修复可修复的 ESLint 问题 |
| `pnpm format` | 使用 Prettier 格式化代码 |
| `pnpm format:check` | 检查代码格式 |
| `pnpm db:generate` | 生成 Prisma Client |
| `pnpm db:migrate` | 开发环境创建/应用数据库迁移 |
| `pnpm db:deploy` | 生产环境应用数据库迁移 |
| `pnpm db:seed` | 初始化平台角色、权限与管理员 |
| `pnpm db:studio` | 打开 Prisma Studio |
| `pnpm --filter @codeforge/server test` | 运行后端单元测试 |
| `pnpm --filter @codeforge/server test:e2e` | 运行后端 e2e 测试（使用内存 Prisma 替身，不依赖数据库） |

## 公共包引用

公共包通过 `workspace:*` 被应用引用，例如：

```bash
pnpm --filter @codeforge/server add @codeforge/shared-types@workspace:*
```

公共包统一从 `src/index.ts` 直接导出源码，前端由 Vite 编译，后端按需引用类型与工具。

## 后续规划

已完成第一阶段「工程初始化、Docker 开发环境与 Prisma 数据库设计」、第二阶段「NestJS 后端基础架构、用户认证与 RBAC 权限系统」和第三阶段「团队管理、项目与项目级权限、Vue 前台工程与认证接入」。后续进入文档 10～11：管理后台前端工程与项目配置管理。
