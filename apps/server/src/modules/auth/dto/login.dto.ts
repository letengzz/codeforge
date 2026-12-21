import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'developer', description: '用户名或邮箱' })
  @IsString()
  @Length(3, 255)
  account!: string;

  @ApiProperty({ example: 'Str0ng_Password', description: '密码' })
  @IsString()
  @Length(1, 72)
  password!: string;
}
