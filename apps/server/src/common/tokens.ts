/** Khoá tiêm phụ thuộc không phải lớp. */
export const ENV = Symbol('ENV');
export const DB = Symbol('DB');
export const MAIL_DRIVER = Symbol('MAIL_DRIVER');
export const GOOGLE_VERIFIER = Symbol('GOOGLE_VERIFIER');
export const APPLE_VERIFIER = Symbol('APPLE_VERIFIER');
/** Danh sách `AccountDeletionHook` (mvp-purchases đăng ký để bỏ liên kết dữ liệu mua). */
export const ACCOUNT_DELETION_HOOKS = Symbol('ACCOUNT_DELETION_HOOKS');
