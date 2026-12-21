import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, MaxLength } from 'class-validator';

export class UpdateProjectDto {
  @ApiPropertyOptional({ example: 'demo-system', description: '项目名称，2-100 位' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 100)
  name?: string;

  @ApiPropertyOptional({ example: '基于 Vue3 + NestJS 的示例项目', description: '项目描述' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}
