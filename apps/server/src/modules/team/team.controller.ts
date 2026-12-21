import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { getRequestMeta, type AuthenticatedUser } from '../../common/types/authenticated-user.js';
import { CreateTeamDto } from './dto/create-team.dto.js';
import { DeleteTeamDto } from './dto/delete-team.dto.js';
import { InviteMemberDto } from './dto/invite-member.dto.js';
import { QueryTeamDto } from './dto/query-team.dto.js';
import { TransferTeamOwnershipDto } from './dto/transfer-team-ownership.dto.js';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto.js';
import { UpdateTeamDto } from './dto/update-team.dto.js';
import { TeamInvitationService } from './team-invitation.service.js';
import { TeamMemberService } from './team-member.service.js';
import { TeamService } from './team.service.js';

@ApiTags('团队')
@ApiBearerAuth()
@Controller()
export class TeamController {
  constructor(
    private readonly teamService: TeamService,
    private readonly teamMemberService: TeamMemberService,
    private readonly teamInvitationService: TeamInvitationService,
  ) {}

  @Post('teams')
  @ApiOperation({ summary: '创建团队，创建者自动成为 OWNER' })
  createTeam(
    @Body() dto: CreateTeamDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.teamService.createTeam(user.id, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Get('teams')
  @ApiOperation({ summary: '我加入的团队列表' })
  listMyTeams(@Query() query: QueryTeamDto, @CurrentUser() user: AuthenticatedUser) {
    return this.teamService.listMyTeams(user.id, query);
  }

  @Get('teams/:id')
  @ApiOperation({ summary: '团队详情' })
  getTeam(@Param('id', new ParseUUIDPipe()) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.teamService.getTeam(id, user.id);
  }

  @Patch('teams/:id')
  @ApiOperation({ summary: '修改团队资料' })
  updateTeam(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTeamDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.teamService.updateTeam(id, user.id, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Delete('teams/:id')
  @ApiOperation({ summary: '软删除团队（需提供团队标识二次确认）' })
  deleteTeam(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: DeleteTeamDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.teamService.deleteTeam(id, user.id, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Get('teams/:id/members')
  @ApiOperation({ summary: '团队成员列表' })
  listMembers(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.teamMemberService.listMembers(id, user.id);
  }

  @Patch('teams/:id/members/:userId/role')
  @ApiOperation({ summary: '调整成员角色' })
  updateMemberRole(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('userId', new ParseUUIDPipe()) targetUserId: string,
    @Body() dto: UpdateMemberRoleDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.teamMemberService.updateMemberRole(id, user.id, targetUserId, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Delete('teams/:id/members/:userId')
  @ApiOperation({ summary: '移除团队成员' })
  removeMember(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('userId', new ParseUUIDPipe()) targetUserId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.teamMemberService.removeMember(id, user.id, targetUserId, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Post('teams/:id/transfer-ownership')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '转移团队所有权（需输入当前账号密码确认）' })
  transferOwnership(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: TransferTeamOwnershipDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.teamMemberService.transferOwnership(id, user.id, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Post('teams/:id/invitations')
  @ApiOperation({ summary: '邀请成员加入团队（原始 Token 仅返回一次）' })
  createInvitation(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: InviteMemberDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.teamInvitationService.createInvitation(id, user.id, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Get('teams/:id/invitations')
  @ApiOperation({ summary: '团队邀请列表' })
  listInvitations(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.teamInvitationService.listInvitations(id, user.id);
  }

  @Delete('teams/:id/invitations/:invitationId')
  @ApiOperation({ summary: '撤销邀请' })
  revokeInvitation(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('invitationId', new ParseUUIDPipe()) invitationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.teamInvitationService.revokeInvitation(id, user.id, invitationId, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Post('team-invitations/:token/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '接受团队邀请' })
  acceptInvitation(
    @Param('token') token: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.teamInvitationService.acceptInvitation(token, user.id, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Post('team-invitations/:token/decline')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '拒绝团队邀请' })
  declineInvitation(
    @Param('token') token: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.teamInvitationService.declineInvitation(token, user.id, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }
}
