import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class UpdateRoleDto {
  @ApiPropertyOptional({ description: '角色名称' })
  @IsOptional()
  @IsString()
  @Length(1, 80)
  name?: string;

  @ApiPropertyOptional({ description: '角色编码，唯一' })
  @IsOptional()
  @IsString()
  @Length(2, 80)
  @Matches(/^[A-Z][A-Z0-9_]*$/, {
    message: '角色编码必须以大写字母开头，仅包含大写字母、数字和下划线',
  })
  code?: string;

  @ApiPropertyOptional({ description: '角色描述' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  status?: boolean;
}
