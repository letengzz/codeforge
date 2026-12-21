import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/permissions.decorator.js';
import { PermissionCode } from '../../common/constants/permission-codes.js';
import { PermissionService } from './permission.service.js';

@ApiTags('管理-权限')
@ApiBearerAuth()
@Controller('admin/permissions')
export class PermissionController {
  constructor(private readonly permissionService: PermissionService) {}

  @Get()
  @RequirePermissions(PermissionCode.PermissionRead)
  @ApiOperation({ summary: '权限列表' })
  list() {
    return this.permissionService.list();
  }
}
