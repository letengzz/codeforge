import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';

export enum ProjectScopeType {
  PERSONAL = 'PERSONAL',
  TEAM = 'TEAM',
}

export class CreateProjectDto {
  @ApiProperty({ example: 'demo-system', description: '项目名称，2-100 位' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 100)
  name!: string;

  @ApiPropertyOptional({ example: '基于 Vue3 + NestJS 的示例项目', description: '项目描述' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ enum: ProjectScopeType, description: '项目归属类型：个人或团队' })
  @IsEnum(ProjectScopeType)
  scopeType!: ProjectScopeType;

  @ApiPropertyOptional({ description: '团队项目必填，个人项目禁止传该字段' })
  @IsOptional()
  @IsUUID()
  teamId?: string;
}
