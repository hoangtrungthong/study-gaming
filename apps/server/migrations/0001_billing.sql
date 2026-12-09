-- Phần sửa tay sau drizzle-kit generate: COMMENT ON tiếng Việt. Gỡ migration: down/0001_billing.sql (mvp-purchases).
CREATE TABLE "bank_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" varchar(16) NOT NULL,
	"external_id" varchar(64) NOT NULL,
	"amount" integer NOT NULL,
	"content" varchar(140),
	"matched_code" varchar(16),
	"order_id" uuid,
	"status" varchar(16) NOT NULL,
	"bank_ref" varchar(64),
	"transaction_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"assigned_by" uuid,
	CONSTRAINT "bank_transactions_provider_external_key" UNIQUE("provider","external_id"),
	CONSTRAINT "bank_transactions_status_check" CHECK ("bank_transactions"."status" in ('applied', 'unmatched', 'extra', 'ignored'))
);
--> statement-breakpoint
CREATE TABLE "entitlement_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entitlement" varchar(32) DEFAULT 'no_ads' NOT NULL,
	"user_id" uuid,
	"source" varchar(16) NOT NULL,
	"order_id" uuid,
	"store_purchase_id" uuid,
	"status" varchar(16) DEFAULT 'active' NOT NULL,
	"granted_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoke_reason" text,
	CONSTRAINT "entitlement_grants_order_id_key" UNIQUE("order_id"),
	CONSTRAINT "entitlement_grants_store_purchase_id_key" UNIQUE("store_purchase_id"),
	CONSTRAINT "entitlement_grants_source_check" CHECK ("entitlement_grants"."source" in ('web_transfer', 'google_play', 'admin')),
	CONSTRAINT "entitlement_grants_status_check" CHECK ("entitlement_grants"."status" in ('active', 'revoked'))
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(16) NOT NULL,
	"user_id" uuid,
	"product" varchar(32) DEFAULT 'no_ads' NOT NULL,
	"list_price" integer NOT NULL,
	"amount" integer NOT NULL,
	"price_kind" varchar(16) NOT NULL,
	"paid_amount" integer DEFAULT 0 NOT NULL,
	"status" varchar(16) DEFAULT 'pending' NOT NULL,
	"overpaid" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone,
	"decided_by" uuid,
	"decision_note" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "orders_code_key" UNIQUE("code"),
	CONSTRAINT "orders_status_check" CHECK ("orders"."status" in ('pending', 'underpaid', 'paid', 'expired', 'rejected', 'refunded', 'cancelled')),
	CONSTRAINT "orders_price_kind_check" CHECK ("orders"."price_kind" in ('standard', 'launch')),
	CONSTRAINT "orders_amount_check" CHECK ("orders"."amount" > 0 and "orders"."paid_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "store_purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store" varchar(16) DEFAULT 'google_play' NOT NULL,
	"purchase_token" text NOT NULL,
	"product_id" varchar(64) NOT NULL,
	"order_id_store" varchar(64),
	"user_id" uuid,
	"obfuscated_account_id" varchar(64),
	"state" varchar(16) NOT NULL,
	"acknowledged" boolean DEFAULT false NOT NULL,
	"purchase_time" timestamp with time zone,
	"region_code" varchar(4),
	"voided_at" timestamp with time zone,
	"voided_reason" smallint,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "store_purchases_purchase_token_key" UNIQUE("purchase_token"),
	CONSTRAINT "store_purchases_state_check" CHECK ("store_purchases"."state" in ('purchased', 'pending', 'voided'))
);
--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"provider" varchar(16) NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"auth_ok" boolean NOT NULL,
	"external_id" varchar(64),
	"result" varchar(16) NOT NULL,
	"http_status" smallint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bank_transactions" ADD CONSTRAINT "bank_transactions_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlement_grants" ADD CONSTRAINT "entitlement_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlement_grants" ADD CONSTRAINT "entitlement_grants_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlement_grants" ADD CONSTRAINT "entitlement_grants_store_purchase_id_store_purchases_id_fk" FOREIGN KEY ("store_purchase_id") REFERENCES "public"."store_purchases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_purchases" ADD CONSTRAINT "store_purchases_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bank_transactions_status_idx" ON "bank_transactions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "bank_transactions_order_id_idx" ON "bank_transactions" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "entitlement_grants_user_idx" ON "entitlement_grants" USING btree ("user_id","entitlement","status");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_one_open_per_user" ON "orders" USING btree ("user_id") WHERE "orders"."status" in ('pending', 'underpaid');--> statement-breakpoint
CREATE INDEX "orders_status_expires_idx" ON "orders" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "orders_user_id_idx" ON "orders" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "store_purchases_user_id_idx" ON "store_purchases" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "webhook_events_received_idx" ON "webhook_events" USING btree ("received_at");--> statement-breakpoint
COMMENT ON TABLE "orders" IS 'Đơn chuyển khoản trên web (gói bỏ quảng cáo); mỗi tài khoản tối đa một đơn chờ';--> statement-breakpoint
COMMENT ON COLUMN "orders"."code" IS 'Mã đơn ghi trong nội dung chuyển khoản (TOMO + 6 ký tự Crockford)';--> statement-breakpoint
COMMENT ON COLUMN "orders"."user_id" IS 'Người mua; null sau khi xoá tài khoản (giữ cho kế toán)';--> statement-breakpoint
COMMENT ON COLUMN "orders"."list_price" IS 'Giá niêm yết lúc tạo đơn, đồng VND';--> statement-breakpoint
COMMENT ON COLUMN "orders"."amount" IS 'Số tiền phải trả (giá ra mắt hoặc giá thường), đồng VND, máy chủ tính';--> statement-breakpoint
COMMENT ON COLUMN "orders"."price_kind" IS 'standard | launch (giá ra mắt)';--> statement-breakpoint
COMMENT ON COLUMN "orders"."paid_amount" IS 'Tổng tiền đã nhận cho đơn, đồng VND';--> statement-breakpoint
COMMENT ON COLUMN "orders"."status" IS 'pending | underpaid | paid | expired | rejected | refunded | cancelled';--> statement-breakpoint
COMMENT ON COLUMN "orders"."overpaid" IS 'Nhận nhiều hơn số phải trả (hoàn phần thừa khi được yêu cầu)';--> statement-breakpoint
COMMENT ON COLUMN "orders"."decided_by" IS 'Quản trị duyệt / từ chối / đánh dấu hoàn tiền';--> statement-breakpoint
COMMENT ON COLUMN "orders"."decision_note" IS 'Ghi chú duyệt hoặc lý do từ chối (người mua thấy lý do từ chối)';--> statement-breakpoint
COMMENT ON TABLE "bank_transactions" IS 'Tiền vào do dịch vụ đọc biến động số dư báo; không lưu tên, số tài khoản người chuyển, số dư';--> statement-breakpoint
COMMENT ON COLUMN "bank_transactions"."external_id" IS 'Mã giao dịch của nhà cung cấp; unique cùng provider để chống trùng';--> statement-breakpoint
COMMENT ON COLUMN "bank_transactions"."content" IS 'Nội dung chuyển khoản cắt 140 ký tự, xoá sau 90 ngày khi đã khớp (CC-23)';--> statement-breakpoint
COMMENT ON COLUMN "bank_transactions"."matched_code" IS 'Mã đơn tìm thấy trong nội dung';--> statement-breakpoint
COMMENT ON COLUMN "bank_transactions"."status" IS 'applied | unmatched (chờ gán tay) | extra (đơn đã xong) | ignored';--> statement-breakpoint
COMMENT ON COLUMN "bank_transactions"."assigned_by" IS 'Quản trị gán giao dịch vào đơn';--> statement-breakpoint
COMMENT ON TABLE "webhook_events" IS 'Nhật ký webhook tối thiểu, không lưu thân yêu cầu; giữ 90 ngày';--> statement-breakpoint
COMMENT ON TABLE "store_purchases" IS 'Giao dịch Google Play; purchase_token là khoá chống trùng';--> statement-breakpoint
COMMENT ON COLUMN "store_purchases"."user_id" IS 'Tài khoản đã gắn; null khi mua lúc chưa đăng nhập';--> statement-breakpoint
COMMENT ON COLUMN "store_purchases"."obfuscated_account_id" IS 'HMAC của users.id do app truyền vào luồng mua';--> statement-breakpoint
COMMENT ON COLUMN "store_purchases"."state" IS 'purchased | pending | voided (hoàn / huỷ)';--> statement-breakpoint
COMMENT ON TABLE "entitlement_grants" IS 'Nguồn cấp quyền bỏ quảng cáo; còn ít nhất một nguồn active là đã bỏ quảng cáo';--> statement-breakpoint
COMMENT ON COLUMN "entitlement_grants"."source" IS 'web_transfer | google_play | admin';--> statement-breakpoint
COMMENT ON COLUMN "entitlement_grants"."user_id" IS 'null khi mua Google Play lúc chưa đăng nhập, hoặc đã xoá tài khoản';--> statement-breakpoint
COMMENT ON COLUMN "entitlement_grants"."status" IS 'active | revoked';
