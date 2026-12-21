import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsOptional } from 'class-validator';

/**
 * 邀请成员时允许指定的角色；OWNER 只能通过所有权转移产生。
 */
export enum InviteRole {
  ADMIN = 'ADMIN',
  MEMBER = 'MEMBER',
  VIEWER = 'VIEWER',
}

export class InviteMemberDto {
  @ApiProperty({ example: 'member@example.com', description: '被邀请人邮箱' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ enum: InviteRole, default: InviteRole.MEMBER, description: '团队角色' })
  @IsOptional()
  @IsEnum(InviteRole)
  role?: InviteRole;
}
