import { Controller, Get, Module, Post, UseGuards } from '@nestjs/common';
import { AdminGuard, CurrentUser, OptionalAuthGuard } from '../src/auth/guards.js';
import type { AuthUser } from '../src/auth/session.service.js';

/** Route chỉ có trong test để kiểm `AdminGuard` / `OptionalAuthGuard` (Yêu cầu 11, design §5.8). */
@Controller()
class PingController {
  @Get('admin/ping')
  @UseGuards(AdminGuard)
  ping(@CurrentUser() user: AuthUser) {
    return { ok: true, role: user.role };
  }

  @Post('admin/ping')
  @UseGuards(AdminGuard)
  write() {
    return { ok: true };
  }

  @Get('optional/ping')
  @UseGuards(OptionalAuthGuard)
  optional(@CurrentUser() user: AuthUser | null) {
    return { signedIn: user !== null };
  }
}

@Module({ controllers: [PingController] })
export class PingModule {}
