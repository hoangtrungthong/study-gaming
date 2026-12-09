import { Body, Controller, Get, HttpCode, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod.pipe.js';
import { AdminGuard, CurrentUser } from '../auth/guards.js';
import type { AuthUser } from '../auth/session.service.js';
import { maskEmail } from '../common/email.js';
import { AdminBillingService, revenueCsv } from './admin-billing.service.js';

/** Ghi chú / lý do bắt buộc cho mọi thao tác đổi trạng thái (Yêu cầu 5.3, 5.5). */
const note = z.string().trim().min(3).max(500);
const id = z.uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const ordersQuery = z.object({
  status: z
    .enum(['pending', 'underpaid', 'overpaid', 'expired', 'paid', 'rejected', 'refunded', 'cancelled'])
    .optional(),
  q: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
const txQuery = z.object({ status: z.enum(['unmatched', 'extra']).optional() });
const approveBody = z.object({ transactionId: id.optional(), note });
const rejectBody = z.object({ reason: note });
const assignBody = z.object({ orderId: id });
const noteBody = z.object({ note });
const grantBody = z.object({ userId: id, note });
const transferBody = z.object({ toUserId: id, note });
const userQuery = z.object({ email: z.string().min(3).max(320) });
const auditQuery = z.object({ targetType: z.string().max(32).optional(), targetId: z.string().max(64).optional() });
const revenueQuery = z.object({
  from: day,
  to: day,
  group: z.enum(['day', 'month']).default('day'),
  format: z.enum(['json', 'csv']).default('json'),
});

/** Trang quản trị (design §3.8, CC-19): mọi route qua `AdminGuard` (phiên quản trị + vai trò + `ADMIN_EMAILS`). */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminBillingController {
  constructor(private readonly admin: AdminBillingService) {}

  /** Quản trị đang đăng nhập (trang quản trị hiện email đã che). */
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return { id: user.id, emailMasked: maskEmail(user.email), role: user.role };
  }

  @Get('billing/orders')
  orders(@Query(new ZodValidationPipe(ordersQuery)) query: z.infer<typeof ordersQuery>) {
    return this.admin.listOrders(query);
  }

  @Get('billing/transactions')
  transactions(@Query(new ZodValidationPipe(txQuery)) query: z.infer<typeof txQuery>) {
    return this.admin.listTransactions(query.status);
  }

  @Post('billing/orders/:id/approve')
  @HttpCode(200)
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id', new ZodValidationPipe(id)) orderId: string,
    @Body(new ZodValidationPipe(approveBody)) body: z.infer<typeof approveBody>,
  ) {
    return this.admin.approve(user.id, orderId, body);
  }

  @Post('billing/orders/:id/reject')
  @HttpCode(200)
  reject(
    @CurrentUser() user: AuthUser,
    @Param('id', new ZodValidationPipe(id)) orderId: string,
    @Body(new ZodValidationPipe(rejectBody)) body: z.infer<typeof rejectBody>,
  ) {
    return this.admin.reject(user.id, orderId, body.reason);
  }

  @Post('billing/orders/:id/refunded')
  @HttpCode(200)
  refunded(
    @CurrentUser() user: AuthUser,
    @Param('id', new ZodValidationPipe(id)) orderId: string,
    @Body(new ZodValidationPipe(noteBody)) body: z.infer<typeof noteBody>,
  ) {
    return this.admin.refunded(user.id, orderId, body.note);
  }

  @Post('billing/transactions/:id/assign')
  @HttpCode(200)
  assign(
    @CurrentUser() user: AuthUser,
    @Param('id', new ZodValidationPipe(id)) transactionId: string,
    @Body(new ZodValidationPipe(assignBody)) body: z.infer<typeof assignBody>,
  ) {
    return this.admin.assign(user.id, transactionId, body.orderId);
  }

  @Post('billing/grants')
  @HttpCode(200)
  grant(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(grantBody)) body: z.infer<typeof grantBody>) {
    return this.admin.grantManual(user.id, body.userId, body.note);
  }

  @Post('billing/store-purchases/:id/transfer')
  @HttpCode(200)
  transfer(
    @CurrentUser() user: AuthUser,
    @Param('id', new ZodValidationPipe(id)) purchaseId: string,
    @Body(new ZodValidationPipe(transferBody)) body: z.infer<typeof transferBody>,
  ) {
    return this.admin.transfer(user.id, purchaseId, body.toUserId, body.note);
  }

  @Get('users')
  users(@Query(new ZodValidationPipe(userQuery)) query: z.infer<typeof userQuery>) {
    return this.admin.findUser(query.email);
  }

  @Get('audit')
  audit(@Query(new ZodValidationPipe(auditQuery)) query: z.infer<typeof auditQuery>) {
    return this.admin.auditTrail(query);
  }

  @Get('billing/revenue')
  async revenue(
    @Query(new ZodValidationPipe(revenueQuery)) query: z.infer<typeof revenueQuery>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rows = await this.admin.revenue(query);
    if (query.format === 'json') return { items: rows };
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="revenue-${query.from}-${query.to}.csv"`);
    return revenueCsv(rows);
  }
}
