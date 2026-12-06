import { NextResponse, type NextRequest } from "next/server";
import { parseManualCreatePayload, parseWebhookPayload } from "@/lib/parsers";
import {
  hasApiTokenHeaders,
  isApiSecretAuthenticated,
  isRequestCookieAuthenticated,
} from "@/lib/server-auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { Transaction } from "@/lib/types";

function normalizeRow(row: Record<string, unknown>): Transaction {
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    amount: Number(row.amount),
    type: row.type === "income" ? "income" : "expense",
    category: String(row.category ?? "Autre"),
    merchant: row.merchant ? String(row.merchant) : null,
    date: String(row.date),
    status: row.status === "pending" ? "pending" : "completed",
    source: row.source === "apple_pay" ? "apple_pay" : "manual",
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export async function GET(request: NextRequest) {
  const [cookieOk, tokenOk] = await Promise.all([
    isRequestCookieAuthenticated(request),
    isApiSecretAuthenticated(request),
  ]);

  if (!cookieOk && !tokenOk) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json(
        { error: `Erreur base de données : ${error.message}` },
        { status: 500 }
      );
    }

    const transactions = (data ?? []).map((row) =>
      normalizeRow(row as Record<string, unknown>)
    );

    return NextResponse.json({ transactions });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur serveur.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const hasApiHeader = hasApiTokenHeaders(request);
  let isWebhookCall = false;

  if (hasApiHeader) {
    const tokenOk = await isApiSecretAuthenticated(request);
    if (!tokenOk) {
      return NextResponse.json(
        { error: "Token secret invalide." },
        { status: 401 }
      );
    }
    isWebhookCall = true;
  } else {
    const cookieOk = await isRequestCookieAuthenticated(request);
    if (!cookieOk) {
      return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
    }
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
  }

  const parsed = isWebhookCall
    ? parseWebhookPayload(body)
    : parseManualCreatePayload(body);

  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("transactions")
      .insert(parsed.data)
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: `Impossible d'enregistrer : ${error?.message ?? "inconnu"}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { transaction: normalizeRow(data as Record<string, unknown>) },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur serveur.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
