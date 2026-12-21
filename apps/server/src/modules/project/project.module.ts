import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { TeamModule } from '../team/team.module.js';
import { ProjectAccessService } from './project-access.service.js';
import { ProjectMemberService } from './project-member.service.js';
import { ProjectController } from './project.controller.js';
import { ProjectService } from './project.service.js';

@Module({
  imports: [AuditModule, TeamModule],
  controllers: [ProjectController],
  providers: [ProjectService, ProjectAccessService, ProjectMemberService],
  exports: [ProjectAccessService],
})
export class ProjectModule {}
