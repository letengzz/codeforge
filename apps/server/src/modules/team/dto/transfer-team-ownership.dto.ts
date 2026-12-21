import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUUID, MinLength } from 'class-validator';

export class TransferTeamOwnershipDto {
  @ApiProperty({ description: '新的团队所有者用户 ID（必须是当前团队成员）' })
  @IsUUID()
  userId!: string;

  @ApiProperty({ description: '当前账号密码，用于二次确认' })
  @IsString()
  @MinLength(1)
  password!: string;
}
