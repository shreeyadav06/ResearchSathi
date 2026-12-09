"use client";

import React from "react";
import { RouteErrorFallback } from "@/components/common/RouteErrorFallback";

export default function SplitWorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteErrorFallback
      error={error}
      reset={reset}
      title="LaTeX IDE Workspace Recovery"
      backHref="/projects"
      backLabel="Back to Projects"
    />
  );
}
