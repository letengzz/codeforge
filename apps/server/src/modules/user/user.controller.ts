import { Controller, Delete, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.js';
import { UserService } from './user.service.js';

@ApiTags('用户')
@ApiBearerAuth()
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('sessions')
  @ApiOperation({ summary: '查看当前用户的有效登录设备' })
  listSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.userService.listSessions(user.id, user.sessionId);
  }

  @Delete('sessions/:id')
  @ApiOperation({ summary: '撤销指定登录会话' })
  revokeSession(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.userService.revokeSession(user.id, id);
  }
}
