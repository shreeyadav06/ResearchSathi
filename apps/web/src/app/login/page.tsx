import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";

export const metadata = {
  title: "Log In | ResearchRabbit",
  description: "Sign in to ResearchRabbit to access your academic collections and literature maps.",
};

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-[#fafaf9] flex items-center justify-center p-4">
      <Suspense fallback={<div className="text-xs text-gray-500">Loading authentication...</div>}>
        <AuthCard mode="login" />
      </Suspense>
    </main>
  );
}
