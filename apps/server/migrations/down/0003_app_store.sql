-- Gỡ migration 0003_app_store (phase-2 việc 20.5). Chỉ chạy được khi chưa có dòng App Store: xoá / chuyển các dòng
-- `store = 'app_store'` và nguồn quyền `source = 'app_store'` trước (sao lưu trước, docs/deploy.md). Sau khi chạy phải xoá dòng
-- của 0003 trong drizzle.__drizzle_migrations.
ALTER TABLE "store_purchases" DROP CONSTRAINT "store_purchases_store_check";--> statement-breakpoint
ALTER TABLE "entitlement_grants" DROP CONSTRAINT "entitlement_grants_source_check";--> statement-breakpoint
ALTER TABLE "entitlement_grants" ADD CONSTRAINT "entitlement_grants_source_check" CHECK ("entitlement_grants"."source" in ('web_transfer', 'google_play', 'admin'));--> statement-breakpoint
ALTER TABLE "store_purchases" DROP CONSTRAINT "store_purchases_store_purchase_token_key";--> statement-breakpoint
ALTER TABLE "store_purchases" ADD CONSTRAINT "store_purchases_purchase_token_key" UNIQUE("purchase_token");--> statement-breakpoint
ALTER TABLE "store_purchases" DROP COLUMN "environment";
