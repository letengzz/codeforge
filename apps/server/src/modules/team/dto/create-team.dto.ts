import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class CreateTeamDto {
  @ApiProperty({ example: '研发一组', description: '团队名称，2-80 位' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 80)
  name!: string;

  @ApiPropertyOptional({
    example: 'dev-team',
    description: '团队标识（全局唯一），2-50 位小写字母、数字或中划线；不传时自动生成',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Length(2, 50)
  @Matches(/^[a-z0-9-]+$/, { message: '团队标识只能包含小写字母、数字和中划线' })
  slug?: string;

  @ApiPropertyOptional({ example: '负责平台核心模块开发', description: '团队描述' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
}
