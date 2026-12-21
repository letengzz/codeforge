import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { ProjectMemberAssignableRole } from './add-project-member.dto.js';

export class UpdateProjectMemberDto {
  @ApiProperty({ enum: ProjectMemberAssignableRole, description: '新的项目角色' })
  @IsEnum(ProjectMemberAssignableRole)
  role!: ProjectMemberAssignableRole;
}
