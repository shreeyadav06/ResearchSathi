export function getSafeExternalHref(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/api/scraper/pdf/")) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.toString();
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function getSafeDoiHref(doi?: string | null): string | null {
  if (!doi) return null;
  const clean = doi
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
    .trim();
  if (!/^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/.test(clean)) {
    return null;
  }
  return `https://doi.org/${encodeURI(clean)}`;
}
