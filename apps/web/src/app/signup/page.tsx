import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";

export const metadata = {
  title: "Sign Up Free | ResearchSathi",
  description: "Create your free researcher account and explore interactive academic citation networks.",
};

export default function SignupPage() {
  return (
    <main className="min-h-screen bg-[#D9C9A5] text-[#141413] flex items-center justify-center p-4">
      <Suspense fallback={<div className="text-xs text-gray-500">Loading registration...</div>}>
        <AuthCard mode="signup" />
      </Suspense>
    </main>
  );
}
