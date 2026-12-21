import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum } from 'class-validator';

/**
 * 添加项目成员时允许指定的角色；OWNER 只能通过所有权转移产生。
 */
export enum ProjectMemberAssignableRole {
  MAINTAINER = 'MAINTAINER',
  DEVELOPER = 'DEVELOPER',
  VIEWER = 'VIEWER',
}

export class AddProjectMemberDto {
  @ApiProperty({ example: 'member@example.com', description: '已注册用户的邮箱' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: ProjectMemberAssignableRole, description: '项目角色' })
  @IsEnum(ProjectMemberAssignableRole)
  role!: ProjectMemberAssignableRole;
}
