-- Phần sửa tay sau drizzle-kit generate: COMMENT ON tiếng Việt. "Đăng nhập với Apple" (phase-2 việc 20.4, design §9.3).
-- Gỡ migration: down/0002_apple_sign_in.sql.
ALTER TABLE "auth_identities" DROP CONSTRAINT "auth_identities_provider_check";--> statement-breakpoint
ALTER TABLE "auth_identities" ADD CONSTRAINT "auth_identities_provider_check" CHECK ("auth_identities"."provider" in ('google', 'apple', 'email'));--> statement-breakpoint
COMMENT ON TABLE "auth_identities" IS 'Cách đăng nhập gắn với tài khoản: google, apple (sub) hoặc email';--> statement-breakpoint
COMMENT ON COLUMN "auth_identities"."subject" IS 'sub của Google / Apple, hoặc email đã chuẩn hoá';
