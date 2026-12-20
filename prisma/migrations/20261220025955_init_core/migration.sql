-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'DISABLED', 'LOCKED');

-- CreateEnum
CREATE TYPE "TeamStatus" AS ENUM ('ACTIVE', 'DISABLED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TeamMemberRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER', 'VIEWER');

-- CreateEnum
CREATE TYPE "MemberStatus" AS ENUM ('ACTIVE', 'PENDING', 'DISABLED');

-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "PermissionType" AS ENUM ('MENU', 'BUTTON', 'API');

-- CreateEnum
CREATE TYPE "ProjectScopeType" AS ENUM ('PERSONAL', 'TEAM');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('ACTIVE', 'ARCHIVED', 'DELETED');

-- CreateEnum
CREATE TYPE "ProjectMemberRole" AS ENUM ('OWNER', 'MAINTAINER', 'DEVELOPER', 'VIEWER');

-- CreateEnum
CREATE TYPE "PluginCategory" AS ENUM ('FRONTEND', 'BACKEND', 'DATABASE', 'BUILD', 'AUTH', 'OTHER');

-- CreateEnum
CREATE TYPE "PluginStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'DISABLED', 'DEPRECATED');

-- CreateEnum
CREATE TYPE "PackageVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'DEPRECATED', 'DISABLED');

-- CreateEnum
CREATE TYPE "TemplateCategory" AS ENUM ('PROJECT', 'MODULE', 'COMPONENT', 'SNIPPET');

-- CreateEnum
CREATE TYPE "ResourceScope" AS ENUM ('SYSTEM', 'USER', 'TEAM');

-- CreateEnum
CREATE TYPE "TemplateStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'DISABLED', 'DEPRECATED');

-- CreateEnum
CREATE TYPE "TemplateUpdatePolicy" AS ENUM ('FIXED', 'NOTIFY', 'MANUAL');

-- CreateEnum
CREATE TYPE "TaskType" AS ENUM ('INIT_PROJECT', 'GENERATE_MODULE', 'UPDATE_TEMPLATE', 'REGENERATE', 'EXPORT_PROJECT');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('PENDING', 'QUEUED', 'RUNNING', 'SUCCESS', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OperationResult" AS ENUM ('SUCCESS', 'FAILURE');

-- CreateTable
CREATE TABLE "sys_user" (
    "id" UUID NOT NULL,
    "username" VARCHAR(64) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "nickname" VARCHAR(80),
    "avatar" VARCHAR(500),
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "sys_user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sys_user_session" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(255) NOT NULL,
    "device_info" JSONB,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sys_user_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sys_role" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "description" VARCHAR(500),
    "status" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sys_role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sys_permission" (
    "id" UUID NOT NULL,
    "parent_id" UUID,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(150) NOT NULL,
    "type" "PermissionType" NOT NULL,
    "path" VARCHAR(500),
    "method" VARCHAR(16),
    "sort" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sys_permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sys_role_permission" (
    "id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "sys_role_permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sys_user_role" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,

    CONSTRAINT "sys_user_role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "owner_id" UUID NOT NULL,
    "description" VARCHAR(1000),
    "avatar" VARCHAR(500),
    "status" "TeamStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_member" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "TeamMemberRole" NOT NULL DEFAULT 'MEMBER',
    "status" "MemberStatus" NOT NULL DEFAULT 'ACTIVE',
    "joined_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_invitation" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "inviter_id" UUID NOT NULL,
    "invitee_email" VARCHAR(254) NOT NULL,
    "invite_code_hash" VARCHAR(255) NOT NULL,
    "role" "TeamMemberRole" NOT NULL DEFAULT 'MEMBER',
    "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "accepted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "team_invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gen_project" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "description" VARCHAR(2000),
    "owner_id" UUID NOT NULL,
    "scope_type" "ProjectScopeType" NOT NULL,
    "team_id" UUID,
    "status" "ProjectStatus" NOT NULL DEFAULT 'ACTIVE',
    "current_version_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "gen_project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gen_project_member" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "ProjectMemberRole" NOT NULL DEFAULT 'DEVELOPER',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gen_project_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gen_project_config" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "config_version" INTEGER NOT NULL,
    "frontend_config" JSONB NOT NULL DEFAULT '{}',
    "backend_config" JSONB NOT NULL DEFAULT '{}',
    "database_config" JSONB NOT NULL DEFAULT '{}',
    "build_config" JSONB NOT NULL DEFAULT '{}',
    "extra_config" JSONB NOT NULL DEFAULT '{}',
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gen_project_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gen_plugin" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "category" "PluginCategory" NOT NULL,
    "description" VARCHAR(2000),
    "icon" VARCHAR(500),
    "status" "PluginStatus" NOT NULL DEFAULT 'DRAFT',
    "latest_version_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "gen_plugin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gen_plugin_version" (
    "id" UUID NOT NULL,
    "plugin_id" UUID NOT NULL,
    "version" VARCHAR(50) NOT NULL,
    "framework_range" JSONB NOT NULL DEFAULT '{}',
    "config_schema" JSONB NOT NULL DEFAULT '{}',
    "dependencies" JSONB NOT NULL DEFAULT '[]',
    "compatibility" JSONB NOT NULL DEFAULT '{}',
    "package_uri" VARCHAR(1000) NOT NULL,
    "checksum" VARCHAR(128) NOT NULL,
    "status" "PackageVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "changelog" VARCHAR(2000),
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gen_plugin_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gen_project_plugin" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "plugin_id" UUID NOT NULL,
    "plugin_version_id" UUID NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "gen_project_plugin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gen_template" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "category" "TemplateCategory" NOT NULL,
    "description" VARCHAR(2000),
    "scope" "ResourceScope" NOT NULL DEFAULT 'SYSTEM',
    "owner_id" UUID,
    "team_id" UUID,
    "status" "TemplateStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "gen_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gen_template_version" (
    "id" UUID NOT NULL,
    "template_id" UUID NOT NULL,
    "version" VARCHAR(50) NOT NULL,
    "plugin_requirements" JSONB NOT NULL DEFAULT '[]',
    "variables_schema" JSONB NOT NULL DEFAULT '{}',
    "storage_uri" VARCHAR(1000) NOT NULL,
    "checksum" VARCHAR(128) NOT NULL,
    "changelog" VARCHAR(2000),
    "status" "PackageVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gen_template_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gen_project_template" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "template_id" UUID NOT NULL,
    "template_version_id" UUID NOT NULL,
    "update_policy" "TemplateUpdatePolicy" NOT NULL DEFAULT 'FIXED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gen_project_template_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gen_task" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "task_type" "TaskType" NOT NULL,
    "status" "TaskStatus" NOT NULL DEFAULT 'PENDING',
    "config_id" UUID,
    "plugin_snapshot" JSONB NOT NULL DEFAULT '[]',
    "template_snapshot" JSONB NOT NULL DEFAULT '[]',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "gen_task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gen_project_version" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "version" VARCHAR(50) NOT NULL,
    "config_snapshot" JSONB NOT NULL,
    "template_snapshot" JSONB NOT NULL DEFAULT '[]',
    "plugin_snapshot" JSONB NOT NULL DEFAULT '[]',
    "storage_uri" VARCHAR(1000) NOT NULL,
    "checksum" VARCHAR(128) NOT NULL,
    "changelog" VARCHAR(2000),
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gen_project_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gen_file" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "file_path" VARCHAR(1000) NOT NULL,
    "file_type" VARCHAR(80),
    "checksum" VARCHAR(128) NOT NULL,
    "size" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gen_file_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sys_operation_log" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "resource_type" VARCHAR(80) NOT NULL,
    "resource_id" UUID,
    "action" VARCHAR(100) NOT NULL,
    "result" "OperationResult" NOT NULL,
    "ip" VARCHAR(64),
    "user_agent" VARCHAR(500),
    "detail" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sys_operation_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sys_user_username_key" ON "sys_user"("username");

-- CreateIndex
CREATE UNIQUE INDEX "sys_user_email_key" ON "sys_user"("email");

-- CreateIndex
CREATE INDEX "sys_user_status_created_at_idx" ON "sys_user"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "sys_user_session_refresh_token_hash_key" ON "sys_user_session"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "sys_user_session_user_id_expires_at_idx" ON "sys_user_session"("user_id", "expires_at");

-- CreateIndex
CREATE INDEX "sys_user_session_revoked_at_idx" ON "sys_user_session"("revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "sys_role_code_key" ON "sys_role"("code");

-- CreateIndex
CREATE UNIQUE INDEX "sys_permission_code_key" ON "sys_permission"("code");

-- CreateIndex
CREATE INDEX "sys_permission_parent_id_sort_idx" ON "sys_permission"("parent_id", "sort");

-- CreateIndex
CREATE INDEX "sys_permission_type_idx" ON "sys_permission"("type");

-- CreateIndex
CREATE INDEX "sys_role_permission_permission_id_idx" ON "sys_role_permission"("permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "sys_role_permission_role_id_permission_id_key" ON "sys_role_permission"("role_id", "permission_id");

-- CreateIndex
CREATE INDEX "sys_user_role_role_id_idx" ON "sys_user_role"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "sys_user_role_user_id_role_id_key" ON "sys_user_role"("user_id", "role_id");

-- CreateIndex
CREATE UNIQUE INDEX "team_code_key" ON "team"("code");

-- CreateIndex
CREATE INDEX "team_owner_id_status_idx" ON "team"("owner_id", "status");

-- CreateIndex
CREATE INDEX "team_status_created_at_idx" ON "team"("status", "created_at");

-- CreateIndex
CREATE INDEX "team_member_user_id_status_idx" ON "team_member"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "team_member_team_id_user_id_key" ON "team_member"("team_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "team_invitation_invite_code_hash_key" ON "team_invitation"("invite_code_hash");

-- CreateIndex
CREATE INDEX "team_invitation_team_id_status_idx" ON "team_invitation"("team_id", "status");

-- CreateIndex
CREATE INDEX "team_invitation_invitee_email_status_idx" ON "team_invitation"("invitee_email", "status");

-- CreateIndex
CREATE INDEX "team_invitation_expires_at_idx" ON "team_invitation"("expires_at");

-- CreateIndex
CREATE INDEX "gen_project_team_id_status_idx" ON "gen_project"("team_id", "status");

-- CreateIndex
CREATE INDEX "gen_project_owner_id_scope_type_status_idx" ON "gen_project"("owner_id", "scope_type", "status");

-- CreateIndex
CREATE INDEX "gen_project_updated_at_idx" ON "gen_project"("updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "gen_project_owner_id_code_key" ON "gen_project"("owner_id", "code");

-- CreateIndex
CREATE INDEX "gen_project_member_user_id_idx" ON "gen_project_member"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "gen_project_member_project_id_user_id_key" ON "gen_project_member"("project_id", "user_id");

-- CreateIndex
CREATE INDEX "gen_project_config_project_id_created_at_idx" ON "gen_project_config"("project_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "gen_project_config_project_id_config_version_key" ON "gen_project_config"("project_id", "config_version");

-- CreateIndex
CREATE UNIQUE INDEX "gen_plugin_code_key" ON "gen_plugin"("code");

-- CreateIndex
CREATE INDEX "gen_plugin_category_status_idx" ON "gen_plugin"("category", "status");

-- CreateIndex
CREATE INDEX "gen_plugin_version_plugin_id_status_idx" ON "gen_plugin_version"("plugin_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "gen_plugin_version_plugin_id_version_key" ON "gen_plugin_version"("plugin_id", "version");

-- CreateIndex
CREATE INDEX "gen_project_plugin_plugin_version_id_idx" ON "gen_project_plugin"("plugin_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "gen_project_plugin_project_id_plugin_id_key" ON "gen_project_plugin"("project_id", "plugin_id");

-- CreateIndex
CREATE UNIQUE INDEX "gen_template_code_key" ON "gen_template"("code");

-- CreateIndex
CREATE INDEX "gen_template_scope_status_idx" ON "gen_template"("scope", "status");

-- CreateIndex
CREATE INDEX "gen_template_owner_id_idx" ON "gen_template"("owner_id");

-- CreateIndex
CREATE INDEX "gen_template_team_id_idx" ON "gen_template"("team_id");

-- CreateIndex
CREATE INDEX "gen_template_version_template_id_status_idx" ON "gen_template_version"("template_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "gen_template_version_template_id_version_key" ON "gen_template_version"("template_id", "version");

-- CreateIndex
CREATE INDEX "gen_project_template_template_version_id_idx" ON "gen_project_template"("template_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "gen_project_template_project_id_template_id_key" ON "gen_project_template"("project_id", "template_id");

-- CreateIndex
CREATE INDEX "gen_task_project_id_created_at_idx" ON "gen_task"("project_id", "created_at");

-- CreateIndex
CREATE INDEX "gen_task_user_id_status_idx" ON "gen_task"("user_id", "status");

-- CreateIndex
CREATE INDEX "gen_task_status_created_at_idx" ON "gen_task"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "gen_project_version_task_id_key" ON "gen_project_version"("task_id");

-- CreateIndex
CREATE INDEX "gen_project_version_project_id_created_at_idx" ON "gen_project_version"("project_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "gen_project_version_project_id_version_key" ON "gen_project_version"("project_id", "version");

-- CreateIndex
CREATE INDEX "gen_file_project_id_version_id_idx" ON "gen_file"("project_id", "version_id");

-- CreateIndex
CREATE UNIQUE INDEX "gen_file_version_id_file_path_key" ON "gen_file"("version_id", "file_path");

-- CreateIndex
CREATE INDEX "sys_operation_log_actor_id_created_at_idx" ON "sys_operation_log"("actor_id", "created_at");

-- CreateIndex
CREATE INDEX "sys_operation_log_resource_type_resource_id_idx" ON "sys_operation_log"("resource_type", "resource_id");

-- CreateIndex
CREATE INDEX "sys_operation_log_action_created_at_idx" ON "sys_operation_log"("action", "created_at");

-- AddForeignKey
ALTER TABLE "sys_user_session" ADD CONSTRAINT "sys_user_session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "sys_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sys_permission" ADD CONSTRAINT "sys_permission_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "sys_permission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sys_role_permission" ADD CONSTRAINT "sys_role_permission_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "sys_role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sys_role_permission" ADD CONSTRAINT "sys_role_permission_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "sys_permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sys_user_role" ADD CONSTRAINT "sys_user_role_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "sys_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sys_user_role" ADD CONSTRAINT "sys_user_role_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "sys_role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team" ADD CONSTRAINT "team_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "sys_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_member" ADD CONSTRAINT "team_member_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_member" ADD CONSTRAINT "team_member_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "sys_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_invitation" ADD CONSTRAINT "team_invitation_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_invitation" ADD CONSTRAINT "team_invitation_inviter_id_fkey" FOREIGN KEY ("inviter_id") REFERENCES "sys_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project" ADD CONSTRAINT "gen_project_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "sys_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project" ADD CONSTRAINT "gen_project_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project" ADD CONSTRAINT "gen_project_current_version_id_fkey" FOREIGN KEY ("current_version_id") REFERENCES "gen_project_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_member" ADD CONSTRAINT "gen_project_member_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "gen_project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_member" ADD CONSTRAINT "gen_project_member_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "sys_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_config" ADD CONSTRAINT "gen_project_config_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "gen_project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_config" ADD CONSTRAINT "gen_project_config_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "sys_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_plugin_version" ADD CONSTRAINT "gen_plugin_version_plugin_id_fkey" FOREIGN KEY ("plugin_id") REFERENCES "gen_plugin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_plugin" ADD CONSTRAINT "gen_project_plugin_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "gen_project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_plugin" ADD CONSTRAINT "gen_project_plugin_plugin_id_fkey" FOREIGN KEY ("plugin_id") REFERENCES "gen_plugin"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_plugin" ADD CONSTRAINT "gen_project_plugin_plugin_version_id_fkey" FOREIGN KEY ("plugin_version_id") REFERENCES "gen_plugin_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_template" ADD CONSTRAINT "gen_template_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_template_version" ADD CONSTRAINT "gen_template_version_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "gen_template"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_template" ADD CONSTRAINT "gen_project_template_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "gen_project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_template" ADD CONSTRAINT "gen_project_template_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "gen_template"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_template" ADD CONSTRAINT "gen_project_template_template_version_id_fkey" FOREIGN KEY ("template_version_id") REFERENCES "gen_template_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_task" ADD CONSTRAINT "gen_task_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "gen_project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_task" ADD CONSTRAINT "gen_task_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "sys_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_version" ADD CONSTRAINT "gen_project_version_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "gen_project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_version" ADD CONSTRAINT "gen_project_version_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "gen_task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_project_version" ADD CONSTRAINT "gen_project_version_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "sys_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_file" ADD CONSTRAINT "gen_file_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "gen_project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gen_file" ADD CONSTRAINT "gen_file_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "gen_project_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sys_operation_log" ADD CONSTRAINT "sys_operation_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "sys_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 项目归属一致性：PERSONAL 不允许 team_id，TEAM 必须指定 team_id
ALTER TABLE "gen_project"
ADD CONSTRAINT "chk_project_scope_team"
CHECK (
  ("scope_type" = 'PERSONAL' AND "team_id" IS NULL)
  OR
  ("scope_type" = 'TEAM' AND "team_id" IS NOT NULL)
);
