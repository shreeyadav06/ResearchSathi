export const APP_CONFIG = {
  appName: "ResearchSathi",
  appTagline: "Your Multilingual Scholarly Research Assistant & Synthesis Platform",
  version: "1.0.0",
  isDemoMode:
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_DEMO_MODE === "true" ||
    process.env.NEXT_PUBLIC_SUPABASE_URL === "https://mock.supabase.local",
  supabase: {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL || "https://mock.supabase.local",
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "mock-anon-key",
  },
  apiBaseUrl: process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000",
  navLinks: [
    { label: "Features", href: "/#features" },
    { label: "Overleaf IDE", href: "/split-academic-workspace" },
    { label: "Corpus Search", href: "/corpus-search" },
    { label: "Benchmarks", href: "/cross-lingual-model-evaluation" },
    { label: "Pricing", href: "/pricing" },
  ],
  stats: {
    indexedPapers: "320M+",
    researchers: "1,000,000+",
    institutions: "1,000+",
  },
};
