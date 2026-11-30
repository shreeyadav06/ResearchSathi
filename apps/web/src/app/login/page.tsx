import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";

export const metadata = {
  title: "Log In | ResearchSathi",
  description: "Sign in to ResearchSathi to access your academic collections and literature maps.",
};

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-[#D9C9A5] text-[#141413] flex items-center justify-center p-4">
      <Suspense fallback={<div className="text-xs text-gray-500">Loading authentication...</div>}>
        <AuthCard mode="login" />
      </Suspense>
    </main>
  );
}
