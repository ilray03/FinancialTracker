import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifyApiToken,
  verifySessionToken,
} from "./auth";

export function getSessionSecret(): string | null {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  if (process.env.APP_PASSWORD && process.env.APP_PASSWORD.trim()) {
    return `ft-derived-secret:${process.env.APP_PASSWORD.trim()}`;
  }
  return null;
}

export async function isCookieAuthenticated(): Promise<boolean> {
  const secret = getSessionSecret();
  if (!secret) return false;
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token, secret);
}

export async function isRequestCookieAuthenticated(
  request: NextRequest
): Promise<boolean> {
  const secret = getSessionSecret();
  if (!secret) return false;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token, secret);
}

export async function isApiSecretAuthenticated(
  request: NextRequest
): Promise<boolean> {
  const authHeader = request.headers.get("authorization");
  const customHeader =
    request.headers.get("x-api-token") ?? request.headers.get("x-api-secret");
  return verifyApiToken(authHeader, customHeader, process.env.API_SECRET_TOKEN);
}

export function hasApiTokenHeaders(request: NextRequest): boolean {
  return Boolean(
    request.headers.get("authorization") ||
      request.headers.get("x-api-token") ||
      request.headers.get("x-api-secret")
  );
}
