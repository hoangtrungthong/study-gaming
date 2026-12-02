import { Body, Controller, Delete, Get, HttpCode, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod.pipe.js';
import { AuthService } from '../auth/auth.service.js';
import { AuthGuard, CurrentSession, CurrentUser, clearSessionCookies } from '../auth/guards.js';
import type { ActiveSession, AuthUser } from '../auth/session.service.js';
import { AccountService } from './account.service.js';

/** Chữ phải gõ để xác nhận xoá tài khoản (CC-16). So sau khi chuẩn hoá NFC (bàn phím có thể gõ dấu tổ hợp). */
const deleteBody = z.object({
  confirm: z
    .string()
    .transform((value) => value.trim().normalize('NFC'))
    .pipe(z.literal('XOÁ')),
});

@Controller('me')
@UseGuards(AuthGuard)
export class AccountController {
  constructor(
    private readonly auth: AuthService,
    private readonly accounts: AccountService,
  ) {}

  @Get()
  me(@CurrentUser() user: AuthUser) {
    return this.auth.publicUser(user.id);
  }

  @Delete()
  @HttpCode(204)
  async remove(
    @Body(new ZodValidationPipe(deleteBody)) _body: z.infer<typeof deleteBody>,
    @CurrentUser() user: AuthUser,
    @CurrentSession() session: ActiveSession,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.accounts.delete(user, session);
    clearSessionCookies(res);
  }
}
