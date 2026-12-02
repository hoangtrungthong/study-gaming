-- Phần sửa tay sau drizzle-kit generate: extension citext (email không phân biệt hoa thường), COMMENT ON tiếng Việt.
CREATE EXTENSION IF NOT EXISTS citext;
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"actor" varchar(64) NOT NULL,
	"action" varchar(64) NOT NULL,
	"target_type" varchar(32) NOT NULL,
	"target_id" varchar(64) NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_identities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" varchar(16) NOT NULL,
	"subject" varchar(255) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "auth_identities_provider_subject_key" UNIQUE("provider","subject"),
	CONSTRAINT "auth_identities_provider_check" CHECK ("auth_identities"."provider" in ('google', 'email'))
);
--> statement-breakpoint
CREATE TABLE "email_otps" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email_hmac" "bytea" NOT NULL,
	"code_hmac" "bytea" NOT NULL,
	"ip_hmac" "bytea" NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "progress_docs" (
	"user_id" uuid NOT NULL,
	"profile_id" uuid NOT NULL,
	"schema" integer NOT NULL,
	"doc" jsonb,
	"doc_bytes" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "progress_docs_pkey" PRIMARY KEY("user_id","profile_id"),
	CONSTRAINT "progress_docs_deleted_check" CHECK (("progress_docs"."deleted_at" is null) = ("progress_docs"."doc" is not null))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" "bytea" NOT NULL,
	"client" varchar(16) NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"idle_expires_at" timestamp with time zone NOT NULL,
	"absolute_expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "sessions_token_hash_key" UNIQUE("token_hash"),
	CONSTRAINT "sessions_client_check" CHECK ("sessions"."client" in ('web', 'android', 'admin'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" "citext" NOT NULL,
	"role" varchar(16) DEFAULT 'user' NOT NULL,
	"consent_at" timestamp with time zone,
	"consent_version" varchar(16),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_login_at" timestamp with time zone,
	CONSTRAINT "users_email_key" UNIQUE("email"),
	CONSTRAINT "users_role_check" CHECK ("users"."role" in ('user', 'admin'))
);
--> statement-breakpoint
ALTER TABLE "auth_identities" ADD CONSTRAINT "auth_identities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "progress_docs" ADD CONSTRAINT "progress_docs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_created_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "auth_identities_user_id_idx" ON "auth_identities" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "email_otps_email_created_idx" ON "email_otps" USING btree ("email_hmac","created_at");--> statement-breakpoint
CREATE INDEX "email_otps_created_idx" ON "email_otps" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
COMMENT ON TABLE "users" IS 'Tài khoản người chơi / phụ huynh; mỗi email một tài khoản. Không lưu tên, ảnh, số điện thoại';--> statement-breakpoint
COMMENT ON COLUMN "users"."email" IS 'Email đã chuẩn hoá (chữ thường, NFC)';--> statement-breakpoint
COMMENT ON COLUMN "users"."role" IS 'user | admin; admin chỉ gán bằng CLI (admin:grant)';--> statement-breakpoint
COMMENT ON COLUMN "users"."consent_at" IS 'Lúc người lớn tích đồng ý Chính sách quyền riêng tư';--> statement-breakpoint
COMMENT ON COLUMN "users"."consent_version" IS 'Phiên bản chính sách đã đồng ý (CONSENT_VERSION)';--> statement-breakpoint
COMMENT ON TABLE "auth_identities" IS 'Cách đăng nhập gắn với tài khoản: google (sub) hoặc email';--> statement-breakpoint
COMMENT ON COLUMN "auth_identities"."subject" IS 'sub của Google, hoặc email đã chuẩn hoá';--> statement-breakpoint
COMMENT ON TABLE "email_otps" IS 'Thử thách mã OTP email; id là challengeId. Chỉ lưu HMAC, xoá sau 24 giờ';--> statement-breakpoint
COMMENT ON COLUMN "email_otps"."email_hmac" IS 'HMAC-SHA256(OTP_PEPPER, email), không lưu email gốc';--> statement-breakpoint
COMMENT ON COLUMN "email_otps"."code_hmac" IS 'HMAC-SHA256(OTP_PEPPER, challengeId:mã), không lưu mã gốc';--> statement-breakpoint
COMMENT ON COLUMN "email_otps"."ip_hmac" IS 'HMAC của IP người xin mã (chống lạm dụng), không lưu IP gốc';--> statement-breakpoint
COMMENT ON COLUMN "email_otps"."attempts" IS 'Số lần nhập sai; đủ OTP_MAX_ATTEMPTS thì mã bị huỷ';--> statement-breakpoint
COMMENT ON TABLE "sessions" IS 'Phiên đăng nhập; chỉ lưu SHA-256 của mã phiên. Hết hạn / thu hồi xoá sau 30 ngày';--> statement-breakpoint
COMMENT ON COLUMN "sessions"."client" IS 'web (cookie tomo_sid) | android (Bearer) | admin (cookie tomo_admin_sid, 12 giờ)';--> statement-breakpoint
COMMENT ON COLUMN "sessions"."idle_expires_at" IS 'Hết hạn khi không dùng; gia hạn trượt tối đa mỗi giờ một lần (trừ admin)';--> statement-breakpoint
COMMENT ON TABLE "progress_docs" IS 'Gói tiến độ ProgressDocV1 của một hồ sơ; dòng đã xoá (deleted_at) giữ 180 ngày để không sống lại';--> statement-breakpoint
COMMENT ON COLUMN "progress_docs"."doc" IS 'Gói đã gộp (mergeProgress); null khi hồ sơ đã xoá';--> statement-breakpoint
COMMENT ON COLUMN "progress_docs"."doc_bytes" IS 'Cỡ JSON của gói (byte)';--> statement-breakpoint
COMMENT ON TABLE "audit_logs" IS 'Nhật ký thao tác quan trọng (dùng chung mvp-purchases); người dùng app chỉ INSERT/SELECT; giữ 2 năm';--> statement-breakpoint
COMMENT ON COLUMN "audit_logs"."actor" IS 'user:<id> | admin:<id> | system:cli | system:<việc>; không chứa email';