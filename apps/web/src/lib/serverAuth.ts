import { NextRequest } from "next/server";
import fs from "fs";
import path from "path";

export interface VerifiedRequestUser {
  uid: string;
  isGuest: boolean;
  authenticated: boolean;
  backendOnline: boolean;
}

const SAFE_PID_RE = /^[a-zA-Z0-9_-]+$/;

function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function decodeUnexpiredGuestTokenOffline(token: string): string | null {
  if (!token.startsWith("rsg.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(Buffer.from(padded, "base64").toString("utf-8")) as {
      uid?: string;
      exp?: number;
    };
    const uid = String(payload?.uid || "");
    const exp = Number(payload?.exp || 0);
    if (!uid.startsWith("guest_") || !Number.isFinite(exp) || exp <= Date.now() / 1000) {
      return null;
    }
    return uid;
  } catch {
    return null;
  }
}

export async function verifyNextRequestUser(request: NextRequest): Promise<VerifiedRequestUser | null> {
  const authHdr = (request.headers.get("authorization") || "").trim();
  const cookieHdr = request.headers.get("cookie");
  const devHdr = request.headers.get("x-device-id");
  const guestCookie = parseCookieValue(cookieHdr, "rs_guest_token");

  const hasBearer = Boolean(
    authHdr &&
      authHdr !== "Bearer" &&
      authHdr !== "Bearer null" &&
      authHdr !== "Bearer undefined"
  );
  const hasGuestCookie = Boolean(guestCookie && guestCookie.startsWith("rsg."));

  if (!hasBearer && !hasGuestCookie) {
    return null;
  }

  const backendUrl = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";
  const fwdHeaders: Record<string, string> = {};
  if (authHdr) fwdHeaders["Authorization"] = authHdr;
  if (cookieHdr) fwdHeaders["Cookie"] = cookieHdr;
  if (devHdr) fwdHeaders["X-Device-Id"] = devHdr;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`${backendUrl}/api/auth/me`, {
      method: "GET",
      headers: fwdHeaders,
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return null;
    }
    const body = (await res.json().catch(() => null)) as {
      authenticated?: boolean;
      data?: { uid?: string; is_guest?: boolean };
    } | null;
    const uid = String(body?.data?.uid || "");
    if (!uid || uid === "guest-user") {
      return null;
    }
    return {
      uid,
      isGuest: Boolean(body?.data?.is_guest ?? !body?.authenticated),
      authenticated: Boolean(body?.authenticated),
      backendOnline: true,
    };
  } catch {
    // Backend offline: fail closed in production or when token is unparseable/expired
    if (process.env.NODE_ENV === "production") {
      return null;
    }
    const rawBearer = hasBearer
      ? (authHdr.startsWith("Bearer ") ? authHdr.slice(7).trim() : authHdr)
      : "";
    const guestUid =
      decodeUnexpiredGuestTokenOffline(rawBearer) ||
      (guestCookie ? decodeUnexpiredGuestTokenOffline(guestCookie) : null);
    if (guestUid) {
      return {
        uid: guestUid,
        isGuest: true,
        authenticated: false,
        backendOnline: false,
      };
    }
    return null;
  }
}

export function sanitizeProjectId(rawPid: string): string | null {
  const pid = (rawPid || "default").trim();
  if (!pid || pid.length > 96 || !SAFE_PID_RE.test(pid)) {
    return null;
  }
  return pid;
}

export function resolveOwnedLocalProjectDir(
  projectsRoot: string,
  rawPid: string,
  uid: string,
  allowClaim: boolean
): { projectDir: string; projectId: string } | { error: string; status: number } {
  const safePid = sanitizeProjectId(rawPid);
  if (!safePid) {
    return { error: "Invalid project identifier.", status: 400 };
  }
  if (
    safePid.startsWith("ws_") &&
    (safePid.endsWith("_default") || safePid.endsWith("_manuscript")) &&
    !safePid.startsWith(`ws_${uid}_`)
  ) {
    return { error: "Forbidden: You do not have access to this project workspace.", status: 403 };
  }
  const resolvedPid = safePid === "default" || safePid === "manuscript" ? `ws_${uid}_${safePid}` : safePid;
  const root = path.resolve(projectsRoot);
  const projectDir = path.resolve(root, resolvedPid);
  if (projectDir !== root && !projectDir.startsWith(root + path.sep)) {
    return { error: "Invalid project path.", status: 400 };
  }

  const ownerFile = path.join(projectDir, "owner.json");
  if (fs.existsSync(ownerFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(ownerFile, "utf-8")) as { owner?: string };
      if (parsed?.owner && parsed.owner !== uid) {
        return { error: "Forbidden: You do not have access to this project workspace.", status: 403 };
      }
    } catch {
      return { error: "Forbidden: Workspace ownership metadata is unreadable.", status: 403 };
    }
  } else if (allowClaim) {
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(ownerFile, JSON.stringify({ owner: uid }), "utf-8");
  }

  return { projectDir, projectId: resolvedPid };
}
