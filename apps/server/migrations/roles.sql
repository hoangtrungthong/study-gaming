-- Quyền của người dùng CSDL của ứng dụng (design §4). Chạy sau mỗi lần migrate bằng người dùng chủ sở hữu; chạy lại không lỗi.
-- tomo_app: chỉ DML; audit_logs chỉ INSERT / SELECT (không sửa, không xoá nhật ký).
-- Mật khẩu của tomo_app đặt ở docker/postgres/initdb.sh; ở đây chỉ tạo vai trò nếu chưa có (vd. DB thử trong CI).
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'tomo_app') THEN
    CREATE ROLE tomo_app LOGIN;
  END IF;
END
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO tomo_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO tomo_app;
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM tomo_app;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO tomo_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO tomo_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO tomo_app;
