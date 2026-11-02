import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";

export const metadata = {
  title: "Reset Password | ResearchRabbit",
  description: "Reset your ResearchRabbit password to recover your account.",
};

export default function ForgotPasswordPage() {
  return (
    <main className="min-h-screen bg-[#fafaf9] flex items-center justify-center p-4">
      <Suspense fallback={<div className="text-xs text-gray-500">Loading...</div>}>
        <AuthCard mode="forgot" />
      </Suspense>
    </main>
  );
}

