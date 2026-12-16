-- Phần sửa tay sau drizzle-kit generate: COMMENT ON tiếng Việt. Gỡ migration: down/0003_app_store.sql (phase-2 việc 20.5).
ALTER TABLE "store_purchases" DROP CONSTRAINT "store_purchases_purchase_token_key";--> statement-breakpoint
ALTER TABLE "entitlement_grants" DROP CONSTRAINT "entitlement_grants_source_check";--> statement-breakpoint
ALTER TABLE "store_purchases" ADD COLUMN "environment" varchar(16);--> statement-breakpoint
ALTER TABLE "store_purchases" ADD CONSTRAINT "store_purchases_store_purchase_token_key" UNIQUE("store","purchase_token");--> statement-breakpoint
ALTER TABLE "entitlement_grants" ADD CONSTRAINT "entitlement_grants_source_check" CHECK ("entitlement_grants"."source" in ('web_transfer', 'google_play', 'app_store', 'admin'));--> statement-breakpoint
ALTER TABLE "store_purchases" ADD CONSTRAINT "store_purchases_store_check" CHECK ("store_purchases"."store" in ('google_play', 'app_store'));--> statement-breakpoint
COMMENT ON COLUMN "store_purchases"."store" IS 'Cửa hàng: google_play hoặc app_store';--> statement-breakpoint
COMMENT ON COLUMN "store_purchases"."purchase_token" IS 'Google Play: token mua; App Store: originalTransactionId. Không ghi ra log';--> statement-breakpoint
COMMENT ON COLUMN "store_purchases"."environment" IS 'Môi trường App Store (Production / Sandbox); null với Google Play';
