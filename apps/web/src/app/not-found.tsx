import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-white text-gray-900 p-6 text-center">
      <h1 className="text-3xl font-extrabold tracking-tight mb-2">Page Not Found</h1>
      <p className="text-sm text-gray-600 mb-6">
        The requested ResearchSathi workspace or page could not be found.
      </p>
      <Link
        href="/"
        className="px-5 py-2.5 rounded-full bg-black text-white text-xs font-semibold hover:bg-gray-800 transition-colors"
      >
        Return Home
      </Link>
    </main>
  );
}
