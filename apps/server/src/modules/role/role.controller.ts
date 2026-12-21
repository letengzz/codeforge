import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../common/decorators/permissions.decorator.js';
import { PermissionCode } from '../../common/constants/permission-codes.js';
import { getRequestMeta, type AuthenticatedUser } from '../../common/types/authenticated-user.js';
import { CreateRoleDto } from './dto/create-role.dto.js';
import { QueryRoleDto } from './dto/query-role.dto.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto.js';
import { RoleService } from './role.service.js';

@ApiTags('管理-角色')
@ApiBearerAuth()
@Controller('admin/roles')
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @Get()
  @RequirePermissions(PermissionCode.RoleRead)
  @ApiOperation({ summary: '角色列表' })
  list(@Query() query: QueryRoleDto) {
    return this.roleService.list(query);
  }

  @Get(':id')
  @RequirePermissions(PermissionCode.RoleRead)
  @ApiOperation({ summary: '角色详情（含权限）' })
  get(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.roleService.get(id);
  }

  @Post()
  @RequirePermissions(PermissionCode.RoleCreate)
  @ApiOperation({ summary: '创建角色' })
  create(
    @Body() dto: CreateRoleDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.roleService.create(dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Patch(':id')
  @RequirePermissions(PermissionCode.RoleUpdate)
  @ApiOperation({ summary: '更新角色' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.roleService.update(id, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Delete(':id')
  @RequirePermissions(PermissionCode.RoleDelete)
  @ApiOperation({ summary: '删除角色' })
  remove(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.roleService.remove(id, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }

  @Put(':id/permissions')
  @RequirePermissions(PermissionCode.RoleUpdate)
  @ApiOperation({ summary: '设置角色权限' })
  updatePermissions(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.roleService.updatePermissions(id, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }
}
