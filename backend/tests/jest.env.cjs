if (!process.env.SUPABASE_URL) {
  process.env.SUPABASE_URL = "https://test-project.supabase.co";
}
if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
  process.env.SUPABASE_SERVICE_ROLE_KEY =
    "test-service-role-key-for-jest-only-min-length";
}
if (!process.env.RESEND_API_KEY) {
  process.env.RESEND_API_KEY = "re_test_jest_placeholder_key";
}
if (!process.env.STRIPE_SECRET_KEY) {
  process.env.STRIPE_SECRET_KEY =
    "sk_test_01234567890123456789012345678901234567890123456789012";
}
process.env.NODE_ENV ??= "test";
