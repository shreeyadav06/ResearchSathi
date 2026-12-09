"use client";

import React from "react";
import { RouteErrorFallback } from "@/components/common/RouteErrorFallback";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteErrorFallback error={error} reset={reset} />;
}
