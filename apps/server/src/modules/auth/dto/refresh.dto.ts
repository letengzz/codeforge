import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class RefreshDto {
  @ApiProperty({ description: 'Refresh Token' })
  @IsString()
  @MinLength(32)
  refreshToken!: string;
}
