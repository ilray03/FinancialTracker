import type {
  TransactionSource,
  TransactionStatus,
  TransactionType,
} from "./types";

/**
 * Parse un montant depuis un nombre ou une chaîne (ex: "12,50 €", "1 234.56", "-14,90").
 * Retourne toujours un nombre positif arrondi à 2 décimales, ou null si invalide.
 */
export function parseAmount(raw: unknown): number | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw === 0) return null;
    return Math.round(Math.abs(raw) * 100) / 100;
  }

  if (typeof raw !== "string") return null;

  // Supprimer devise, espaces classiques et espaces insécables (\u00A0, \u202F)
  let cleaned = raw
    .replace(/[€$£\s\u00A0\u202F]/g, "")
    .trim();

  if (!cleaned) return null;

  // Gérer le format français avec virgule décimale (ex: "12,50" ou "1.234,50")
  if (cleaned.includes(",") && cleaned.includes(".")) {
    // Si la virgule est après le point -> point = séparateur milliers, virgule = décimales
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (cleaned.includes(",")) {
    cleaned = cleaned.replace(",", ".");
  }

  const parsed = Number.parseFloat(cleaned);
  if (!Number.isFinite(parsed) || parsed === 0) return null;

  return Math.round(Math.abs(parsed) * 100) / 100;
}

/**
 * Parse une date issue d'iOS Raccourcis (ISO, DD/MM/YYYY, YYYY-MM-DD, etc.)
 * Retourne une chaîne ISO 8601 valide.
 */
export function parseTransactionDate(raw: unknown): string {
  if (typeof raw !== "string" || !raw.trim()) {
    return new Date().toISOString();
  }

  const trimmed = raw.trim();

  // Format YYYY-MM-DD (depuis <input type="date">): fixer à midi UTC pour éviter le décalage de jour
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (ymdMatch) {
    const [, y, m, d] = ymdMatch;
    return new Date(`${y}-${m}-${d}T12:00:00.000Z`).toISOString();
  }

  // Format français DD/MM/YYYY ou DD/MM/YYYY HH:mm
  const frMatch =
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(trimmed);
  if (frMatch) {
    const day = Number.parseInt(frMatch[1], 10);
    const month = Number.parseInt(frMatch[2], 10) - 1;
    const year = Number.parseInt(frMatch[3], 10);
    const hour = frMatch[4] ? Number.parseInt(frMatch[4], 10) : 12;
    const min = frMatch[5] ? Number.parseInt(frMatch[5], 10) : 0;
    const d = new Date(Date.UTC(year, month, day, hour, min, 0));
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString();
    }
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }

  return new Date().toISOString();
}

export interface NewTransactionInput {
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  merchant: string | null;
  date: string;
  status: TransactionStatus;
  source: TransactionSource;
}

export type ParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/**
 * Parse le payload envoyé par l'automatisation Raccourcis Apple Pay (POST /api/transactions).
 * Accepte indifféremment les clés françaises ou anglaises.
 */
export function parseWebhookPayload(
  body: unknown
): ParseResult<NewTransactionInput> {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Corps JSON invalide." };
  }

  const obj = body as Record<string, unknown>;
  const rawAmount = obj.amount ?? obj.montant;
  const amount = parseAmount(rawAmount);

  if (amount === null) {
    return {
      ok: false,
      error: "Le montant est manquant ou invalide (ex: 12.50 ou \"12,50 €\").",
    };
  }

  const rawMerchant =
    obj.merchant ?? obj.commercant ?? obj["commerçant"] ?? obj.titre ?? obj.title;
  const merchant =
    typeof rawMerchant === "string" && rawMerchant.trim()
      ? rawMerchant.trim().slice(0, 140)
      : "Paiement Apple Pay";

  const rawTitle = obj.title ?? obj.titre;
  const title =
    typeof rawTitle === "string" && rawTitle.trim()
      ? rawTitle.trim().slice(0, 140)
      : "";

  const rawCategory = obj.category ?? obj.categorie ?? obj["catégorie"];
  const category =
    typeof rawCategory === "string" && rawCategory.trim()
      ? rawCategory.trim().slice(0, 60)
      : "Autre";

  const date = parseTransactionDate(obj.date);

  return {
    ok: true,
    data: {
      title,
      amount,
      type: "expense",
      category,
      merchant,
      date,
      status: "pending",
      source: "apple_pay",
    },
  };
}

/**
 * Parse un ajout manuel depuis l'interface PWA.
 */
export function parseManualCreatePayload(
  body: unknown
): ParseResult<NewTransactionInput> {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Corps JSON invalide." };
  }

  const obj = body as Record<string, unknown>;
  const amount = parseAmount(obj.amount ?? obj.montant);
  if (amount === null) {
    return { ok: false, error: "Montant invalide." };
  }

  const type: TransactionType = obj.type === "income" ? "income" : "expense";

  const rawTitle = obj.title ?? obj.titre;
  const title =
    typeof rawTitle === "string" ? rawTitle.trim().slice(0, 140) : "";

  const rawMerchant = obj.merchant ?? obj.commercant;
  const merchant =
    typeof rawMerchant === "string" && rawMerchant.trim()
      ? rawMerchant.trim().slice(0, 140)
      : null;

  if (!title && !merchant) {
    return { ok: false, error: "Le titre est requis." };
  }

  const rawCategory = obj.category ?? obj.categorie;
  const category =
    typeof rawCategory === "string" && rawCategory.trim()
      ? rawCategory.trim().slice(0, 60)
      : "Autre";

  const status: TransactionStatus =
    obj.status === "pending" ? "pending" : "completed";
  const source: TransactionSource =
    obj.source === "apple_pay" ? "apple_pay" : "manual";

  const date = parseTransactionDate(obj.date);

  return {
    ok: true,
    data: {
      title: title || merchant || "Transaction",
      amount,
      type,
      category,
      merchant,
      date,
      status,
      source,
    },
  };
}

export interface UpdateTransactionInput {
  title?: string;
  amount?: number;
  type?: TransactionType;
  category?: string;
  merchant?: string | null;
  date?: string;
  status?: TransactionStatus;
}

export function parseUpdatePayload(
  body: unknown
): ParseResult<UpdateTransactionInput> {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Corps JSON invalide." };
  }

  const obj = body as Record<string, unknown>;
  const update: UpdateTransactionInput = {};

  if (obj.title !== undefined) {
    if (typeof obj.title !== "string") {
      return { ok: false, error: "Titre invalide." };
    }
    update.title = obj.title.trim().slice(0, 140);
  }

  if (obj.amount !== undefined) {
    const parsed = parseAmount(obj.amount);
    if (parsed === null) {
      return { ok: false, error: "Montant invalide." };
    }
    update.amount = parsed;
  }

  if (obj.type !== undefined) {
    if (obj.type !== "income" && obj.type !== "expense") {
      return { ok: false, error: "Type invalide." };
    }
    update.type = obj.type;
  }

  if (obj.category !== undefined) {
    if (typeof obj.category !== "string" || !obj.category.trim()) {
      return { ok: false, error: "Catégorie invalide." };
    }
    update.category = obj.category.trim().slice(0, 60);
  }

  if (obj.merchant !== undefined) {
    update.merchant =
      typeof obj.merchant === "string" && obj.merchant.trim()
        ? obj.merchant.trim().slice(0, 140)
        : null;
  }

  if (obj.date !== undefined) {
    update.date = parseTransactionDate(obj.date);
  }

  if (obj.status !== undefined) {
    if (obj.status !== "completed" && obj.status !== "pending") {
      return { ok: false, error: "Statut invalide." };
    }
    update.status = obj.status;
  }

  if (Object.keys(update).length === 0) {
    return { ok: false, error: "Aucun champ à mettre à jour." };
  }

  return { ok: true, data: update };
}
