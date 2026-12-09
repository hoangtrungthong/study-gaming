import { Body, Controller, Delete, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { ZodValidationPipe } from '../common/zod.pipe.js';
import { AuthGuard, CurrentUser } from '../auth/guards.js';
import type { AuthUser } from '../auth/session.service.js';
import { SyncService } from './sync.service.js';

@Controller('sync')
@UseGuards(AuthGuard)
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  /** Thân tới 2 MB (`app.ts`); gói từng hồ sơ ≤ `SYNC_MAX_DOC_BYTES`. */
  @Post('progress')
  @HttpCode(200)
  progress(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    return this.sync.sync(user.id, new ZodValidationPipe(this.sync.envelope).transform(body));
  }

  @Delete('profiles/:profileId')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('profileId') profileId: string): Promise<void> {
    await this.sync.deleteProfile(user.id, profileId);
  }
}
