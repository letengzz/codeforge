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
import { AddProjectMemberDto } from './dto/add-project-member.dto.js';
import { CreateProjectDto } from './dto/create-project.dto.js';
import { QueryProjectDto } from './dto/query-project.dto.js';
import { TransferProjectOwnershipDto } from './dto/transfer-project-ownership.dto.js';
import { UpdateProjectMemberDto } from './dto/update-project-member.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';
import { ProjectMemberService } from './project-member.service.js';
import { ProjectService } from './project.service.js';

@ApiTags('项目')
@ApiBearerAuth()
@Controller('projects')
export class ProjectController {
  constructor(
    private readonly projectService: ProjectService,
    private readonly projectMemberService: ProjectMemberService,
  ) {}

  @Post()
  @ApiOperation({ summary: '创建个人/团队项目' })
  create(
    @Body() dto: CreateProjectDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.projectService.createProject(user.id, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Get()
  @ApiOperation({ summary: '我参与的项目列表（按权限过滤）' })
  list(@Query() query: QueryProjectDto, @CurrentUser() user: AuthenticatedUser) {
    return this.projectService.listMyProjects(user.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: '项目详情' })
  get(@Param('id', new ParseUUIDPipe()) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.projectService.getProject(id, user.id);
  }

  @Patch(':id')
  @ApiOperation({ summary: '修改项目基本信息' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateProjectDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.projectService.updateProject(id, user.id, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Delete(':id')
  @ApiOperation({ summary: '软删除项目' })
  remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.projectService.deleteProject(id, user.id, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Get(':id/members')
  @ApiOperation({ summary: '项目成员列表' })
  listMembers(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.projectMemberService.listMembers(id, user.id);
  }

  @Post(':id/members')
  @ApiOperation({ summary: '添加项目成员（仅支持已注册用户）' })
  addMember(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AddProjectMemberDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.projectMemberService.addMember(id, user.id, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Patch(':id/members/:userId')
  @ApiOperation({ summary: '调整项目成员角色' })
  updateMemberRole(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('userId', new ParseUUIDPipe()) targetUserId: string,
    @Body() dto: UpdateProjectMemberDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.projectMemberService.updateMemberRole(id, user.id, targetUserId, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Delete(':id/members/:userId')
  @ApiOperation({ summary: '移除项目成员' })
  removeMember(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('userId', new ParseUUIDPipe()) targetUserId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.projectMemberService.removeMember(id, user.id, targetUserId, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Post(':id/transfer-ownership')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '转移项目所有权（需输入当前账号密码确认）' })
  transferOwnership(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: TransferProjectOwnershipDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.projectMemberService.transferOwnership(id, user.id, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }
}
