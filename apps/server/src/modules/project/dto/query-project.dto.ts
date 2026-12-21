import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ProjectScopeType } from './create-project.dto.js';

export class QueryProjectDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;

  @ApiPropertyOptional({ enum: ProjectScopeType, description: '按项目归属类型筛选' })
  @IsOptional()
  @IsEnum(ProjectScopeType)
  scopeType?: ProjectScopeType;

  @ApiPropertyOptional({ description: '按项目名称或编码模糊搜索' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;
}
