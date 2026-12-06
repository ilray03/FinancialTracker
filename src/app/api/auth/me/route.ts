import { NextResponse, type NextRequest } from "next/server";
import { isRequestCookieAuthenticated } from "@/lib/server-auth";

export async function GET(request: NextRequest) {
  const authenticated = await isRequestCookieAuthenticated(request);
  return NextResponse.json({ authenticated });
}
