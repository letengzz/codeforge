import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'developer', description: '用户名，3-30 位字母数字下划线' })
  @IsString()
  @Length(3, 30)
  @Matches(/^[a-zA-Z0-9_-]+$/, {
    message: '用户名只能包含字母、数字、下划线和中划线',
  })
  username!: string;

  @ApiProperty({ example: 'Str0ng_Password', description: '密码，10-72 位' })
  @IsString()
  @Length(10, 72)
  password!: string;

  @ApiProperty({ example: 'developer@example.com', description: '邮箱，需唯一' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiPropertyOptional({ example: '开发者', description: '昵称' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  nickname?: string;
}
