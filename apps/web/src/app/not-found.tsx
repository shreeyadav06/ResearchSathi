import Link from "next/link";
import { Mascot } from "@/components/mascot/Mascot";

export default function NotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-[#D9C9A5] text-[#141413] p-6 text-center gap-3">
      <Mascot state="error" size={96} alt="Page not found" />
      <h1 className="text-3xl font-extrabold tracking-tight">Page Not Found</h1>
      <p className="text-sm font-medium text-[#47453F] mb-3 max-w-md">
        The requested ResearchSathi workspace or page could not be found.
      </p>
      <Link
        href="/"
        className="nb-btn nb-btn-primary px-5 py-2.5 text-xs"
      >
        Return Home
      </Link>
    </main>
  );
}
