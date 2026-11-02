export const APP_CONFIG = {
  appName: "ResearchRabbit",
  appTagline: "Follow your curiosity into the research rabbit hole",
  version: "1.0.0",
  isDemoMode:
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_DEMO_MODE === "true" ||
    process.env.NEXT_PUBLIC_SUPABASE_URL === "https://mock.supabase.local",
  supabase: {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || "https://mock.supabase.local",
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "mock-anon-key",
  },
  apiBaseUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000",
  navLinks: [
    { label: "Features", href: "/#features" },
    { label: "Pricing", href: "/pricing" },
    { label: "Guides", href: "/#guides" },
    { label: "About", href: "/#about" },
  ],
  stats: {
    indexedPapers: "320M+",
    researchers: "1,000,000+",
    institutions: "1,000+",
  },
};
