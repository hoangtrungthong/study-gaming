-- Gỡ migration 0001_billing (mvp-purchases): xoá các bảng mua hàng, theo thứ tự khoá ngoại. Mất dữ liệu đơn / giao dịch:
-- sao lưu trước (docs/deploy.md). Sau khi chạy phải xoá dòng của 0001 trong drizzle.__drizzle_migrations.
DROP TABLE IF EXISTS "entitlement_grants";--> statement-breakpoint
DROP TABLE IF EXISTS "bank_transactions";--> statement-breakpoint
DROP TABLE IF EXISTS "webhook_events";--> statement-breakpoint
DROP TABLE IF EXISTS "store_purchases";--> statement-breakpoint
DROP TABLE IF EXISTS "orders";
