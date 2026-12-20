import { Injectable } from '@nestjs/common';
import type { ApiResponse } from '@codeforge/shared-types';

@Injectable()
export class AppService {
  getHello(): ApiResponse<{ message: string }> {
    return {
      code: 0,
      message: 'success',
      data: { message: 'Hello CodeForge!' },
      timestamp: Date.now(),
    };
  }
}
