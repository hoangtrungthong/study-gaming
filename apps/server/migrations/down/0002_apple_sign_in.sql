-- Gỡ migration 0002_apple_sign_in: xoá cách đăng nhập Apple đã gắn (tài khoản vẫn còn, đăng nhập lại bằng Google / email
-- cùng email), rồi trả check về google / email. Sau khi chạy phải xoá dòng của 0002 trong drizzle.__drizzle_migrations.
DELETE FROM "auth_identities" WHERE "provider" = 'apple';--> statement-breakpoint
ALTER TABLE "auth_identities" DROP CONSTRAINT "auth_identities_provider_check";--> statement-breakpoint
ALTER TABLE "auth_identities" ADD CONSTRAINT "auth_identities_provider_check" CHECK ("auth_identities"."provider" in ('google', 'email'));--> statement-breakpoint
COMMENT ON TABLE "auth_identities" IS 'Cách đăng nhập gắn với tài khoản: google (sub) hoặc email';--> statement-breakpoint
COMMENT ON COLUMN "auth_identities"."subject" IS 'sub của Google, hoặc email đã chuẩn hoá';
