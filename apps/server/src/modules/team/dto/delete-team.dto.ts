import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class DeleteTeamDto {
  @ApiProperty({ example: 'dev-team', description: '团队标识（slug），用于二次确认删除' })
  @IsString()
  @Length(2, 50)
  confirmCode!: string;
}
