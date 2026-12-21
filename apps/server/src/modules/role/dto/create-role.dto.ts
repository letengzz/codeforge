import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class CreateRoleDto {
  @ApiProperty({ example: '内容管理员', description: '角色名称' })
  @IsString()
  @Length(1, 80)
  name!: string;

  @ApiProperty({ example: 'CONTENT_ADMIN', description: '角色编码，唯一' })
  @IsString()
  @Length(2, 80)
  @Matches(/^[A-Z][A-Z0-9_]*$/, {
    message: '角色编码必须以大写字母开头，仅包含大写字母、数字和下划线',
  })
  code!: string;

  @ApiPropertyOptional({ description: '角色描述' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}
