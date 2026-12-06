import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  constantTimeStringEqual,
  signSessionToken,
} from "@/lib/auth";
import { getSessionSecret } from "@/lib/server-auth";

export async function POST(request: NextRequest) {
  const expectedPassword = process.env.APP_PASSWORD;
  const sessionSecret = getSessionSecret();

  if (!expectedPassword || !sessionSecret) {
    return NextResponse.json(
      { error: "Configuration serveur incomplète (APP_PASSWORD manquant)." },
      { status: 500 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête JSON invalide." }, { status: 400 });
  }

  const password =
    body && typeof body === "object" && "password" in body
      ? String((body as { password: unknown }).password ?? "")
      : "";

  const valid = await constantTimeStringEqual(password, expectedPassword);
  if (!valid) {
    return NextResponse.json(
      { error: "Mot de passe incorrect." },
      { status: 401 }
    );
  }

  const token = await signSessionToken(sessionSecret);
  const response = NextResponse.json({ ok: true });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });

  return response;
}
