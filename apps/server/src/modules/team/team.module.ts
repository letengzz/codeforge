import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { TeamController } from './team.controller.js';
import { TeamInvitationService } from './team-invitation.service.js';
import { TeamMemberService } from './team-member.service.js';
import { TeamService } from './team.service.js';

@Module({
  imports: [AuditModule],
  controllers: [TeamController],
  providers: [TeamService, TeamMemberService, TeamInvitationService],
  exports: [TeamService],
})
export class TeamModule {}
