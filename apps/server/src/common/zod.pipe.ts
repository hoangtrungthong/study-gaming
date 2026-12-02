import type { PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { AppError } from './errors.js';

/** Kiểm thân yêu cầu bằng lược đồ zod (CC-3); sai thì 400 `validation_failed` kèm tên trường, không kèm giá trị. */
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const parsed = this.schema.safeParse(value);
    if (parsed.success) return parsed.data;
    const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.') || '(body)'))];
    throw new AppError('validation_failed', 'Dữ liệu gửi lên không hợp lệ.', 400, { fields });
  }
}
