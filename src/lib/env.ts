export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  enableGoogleAuth: process.env.NEXT_PUBLIC_ENABLE_GOOGLE_AUTH === "true",
  srnRegex: process.env.SRN_REGEX ?? "^[A-Za-z0-9]{6,20}$",
  allowedCollegeDomain: process.env.ALLOWED_COLLEGE_EMAIL_DOMAIN ?? "",
  socialGithub: process.env.NEXT_PUBLIC_SOCIAL_GITHUB ?? "#",
  socialInstagram: process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM ?? "#",
  socialLinkedin: process.env.NEXT_PUBLIC_SOCIAL_LINKEDIN ?? "#",
};

export function isSupabaseConfigured(): boolean {
  return Boolean(
    env.supabaseUrl &&
      env.supabaseAnonKey &&
      !env.supabaseUrl.includes("your-project-ref") &&
      !env.supabaseAnonKey.includes("your-supabase-anon-key")
  );
}
