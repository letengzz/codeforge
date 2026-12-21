import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

/**
 * 成员角色调整允许设置的角色；OWNER 需通过所有权转移接口变更。
 */
export enum TeamAssignableRole {
  ADMIN = 'ADMIN',
  MEMBER = 'MEMBER',
  VIEWER = 'VIEWER',
}

export class UpdateMemberRoleDto {
  @ApiProperty({ enum: TeamAssignableRole, description: '新的团队角色' })
  @IsEnum(TeamAssignableRole)
  role!: TeamAssignableRole;
}
