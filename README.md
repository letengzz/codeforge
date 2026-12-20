# CodeForge

CodeForge 是一个基于 Monorepo 的代码生成平台，包含用户前台、管理后台、API 服务、异步 Worker 以及多个可复用公共包。

## 技术栈

- **运行时**：Node.js 22 LTS
- **包管理器**：pnpm 10（`packageManager: pnpm@10.0.0`）
- **前端**：Vue 3 + TypeScript + Vite + Element Plus + Pinia + Vue Router
- **后端**：NestJS + TypeScript（Worker 为独立进程）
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

Schema 位于 `prisma/schema.prisma`，已提交初始迁移 `prisma/migrations/*_init_core`。在 Docker 基础服务启动后执行：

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

## 公共包引用

公共包通过 `workspace:*` 被应用引用，例如：

```bash
pnpm --filter @codeforge/server add @codeforge/shared-types@workspace:*
```

公共包统一从 `src/index.ts` 直接导出源码，前端由 Vite 编译，后端按需引用类型与工具。

## 后续规划

当前已完成第一阶段「工程初始化与 Monorepo 搭建」、第二阶段「Docker 开发环境搭建」和第三阶段「数据库设计与 Prisma Schema」，后续依次开展 NestJS 后端基础架构、认证与权限等阶段。
