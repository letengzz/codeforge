import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { RequirePermissions } from '../../common/decorators/permissions.decorator.js';
import { PermissionCode } from '../../common/constants/permission-codes.js';
import { getRequestMeta, type AuthenticatedUser } from '../../common/types/authenticated-user.js';
import { AdminService } from './admin.service.js';
import { UpdateUserRolesDto } from './dto/update-user-roles.dto.js';

@ApiTags('管理')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('me/permissions')
  @ApiOperation({ summary: '获取当前管理员的权限编码与菜单' })
  getMyPermissions(@CurrentUser() user: AuthenticatedUser) {
    return this.adminService.getMyPermissions(user.id);
  }

  @Put('users/:id/roles')
  @RequirePermissions(PermissionCode.UserUpdate)
  @ApiOperation({ summary: '设置用户角色' })
  updateUserRoles(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUserRolesDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.adminService.updateUserRoles(id, dto, {
      actorId: user.id,
      meta: getRequestMeta(request),
    });
  }
}
