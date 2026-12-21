-- 团队邀请支持被邀请人拒绝（文档 07 定义的状态集合）
ALTER TYPE "InvitationStatus" ADD VALUE IF NOT EXISTS 'DECLINED';
