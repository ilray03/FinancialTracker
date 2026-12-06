import { describe, expect, it } from "vitest";
import {
  signSessionToken,
  verifyApiToken,
  verifySessionToken,
} from "./auth";
import {
  computeSummary,
  exportTransactionsToCsv,
  getDisplayTitle,
} from "./finance";
import { formatMonthLabel, getMonthKey, shiftMonth } from "./format";
import {
  parseAmount,
  parseManualCreatePayload,
  parseTransactionDate,
  parseWebhookPayload,
} from "./parsers";
import type { Transaction } from "./types";

describe("parsers", () => {
  it("parseAmount gère les formats français, devises et négatifs", () => {
    expect(parseAmount(12.5)).toBe(12.5);
    expect(parseAmount("12,50 €")).toBe(12.5);
    expect(parseAmount("1\u00a0234,56 €")).toBe(1234.56);
    expect(parseAmount("-19,90")).toBe(19.9);
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });

  it("parseTransactionDate gère YYYY-MM-DD, DD/MM/YYYY et ISO", () => {
    expect(parseTransactionDate("2026-12-06")).toBe("2026-12-06T12:00:00.000Z");
    expect(parseTransactionDate("06/12/2026 14:30")).toBe(
      "2026-12-06T14:30:00.000Z"
    );
    expect(parseTransactionDate("2026-12-06T09:15:00Z")).toBe(
      "2026-12-06T09:15:00.000Z"
    );
  });

  it("parseWebhookPayload crée une dépense Apple Pay au statut pending", () => {
    const res = parseWebhookPayload({
      montant: "14,90 €",
      commercant: "Boulangerie Paul",
      date: "06/12/2026 08:30",
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.amount).toBe(14.9);
      expect(res.data.merchant).toBe("Boulangerie Paul");
      expect(res.data.status).toBe("pending");
      expect(res.data.source).toBe("apple_pay");
      expect(res.data.type).toBe("expense");
    }
  });

  it("parseManualCreatePayload valide un revenu manuel", () => {
    const res = parseManualCreatePayload({
      title: "Salaire décembre",
      amount: "2450,00",
      type: "income",
      category: "Salaire",
      date: "2026-12-01",
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.amount).toBe(2450);
      expect(res.data.type).toBe("income");
      expect(res.data.status).toBe("completed");
      expect(res.data.source).toBe("manual");
    }
  });
});

describe("finance & format", () => {
  const sample: Transaction[] = [
    {
      id: "1",
      title: "Salaire",
      amount: 2500,
      type: "income",
      category: "Salaire",
      merchant: null,
      date: "2026-12-01T12:00:00.000Z",
      status: "completed",
      source: "manual",
      created_at: "2026-12-01T12:00:00.000Z",
      updated_at: "2026-12-01T12:00:00.000Z",
    },
    {
      id: "2",
      title: "",
      amount: 42.5,
      type: "expense",
      category: "Alimentation",
      merchant: "Carrefour Market",
      date: "2026-12-05T18:00:00.000Z",
      status: "pending",
      source: "apple_pay",
      created_at: "2026-12-05T18:00:00.000Z",
      updated_at: "2026-12-05T18:00:00.000Z",
    },
    {
      id: "3",
      title: "Ancien mois",
      amount: 100,
      type: "income",
      category: "Autre",
      merchant: null,
      date: "2026-11-15T12:00:00.000Z",
      status: "completed",
      source: "manual",
      created_at: "2026-11-15T12:00:00.000Z",
      updated_at: "2026-11-15T12:00:00.000Z",
    },
  ];

  it("computeSummary calcule solde total, revenus/dépenses/reste du mois et catégories", () => {
    const summary = computeSummary(sample, "2026-12");
    expect(summary.totalBalance).toBe(2557.5);
    expect(summary.monthIncome).toBe(2500);
    expect(summary.monthExpense).toBe(42.5);
    expect(summary.monthRemaining).toBe(2457.5);
    expect(summary.pendingCount).toBe(1);
    expect(summary.categoryBreakdown).toHaveLength(1);
    expect(summary.categoryBreakdown[0].category).toBe("Alimentation");
    expect(summary.categoryBreakdown[0].percentage).toBe(100);
  });

  it("getDisplayTitle utilise le commerçant quand le titre est vide", () => {
    expect(getDisplayTitle(sample[1])).toBe("Carrefour Market");
  });

  it("shiftMonth et formatMonthLabel naviguent correctement entre les mois", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(formatMonthLabel("2026-12")).toBe("Décembre 2026");
    expect(getMonthKey("2026-12-06T22:30:00.000Z")).toBe("2026-12");
  });

  it("exportTransactionsToCsv génère un CSV UTF-8 BOM avec séparateur ;", () => {
    const csv = exportTransactionsToCsv(sample);
    expect(csv.startsWith("\uFEFFDate;Titre;Commerçant;")).toBe(true);
    expect(csv).toContain("Carrefour Market");
    expect(csv).toContain("-42,50");
    expect(csv).toContain("2500,00");
  });
});

describe("auth", () => {
  it("signSessionToken et verifySessionToken valident et rejettent l'expiration", async () => {
    const secret = "super-secret-key-for-testing-only-123456";
    const now = 1_700_000_000_000;
    const token = await signSessionToken(secret, now + 60_000);

    expect(await verifySessionToken(token, secret, now)).toBe(true);
    expect(await verifySessionToken(token, "wrong-secret", now)).toBe(false);
    expect(await verifySessionToken(token, secret, now + 120_000)).toBe(false);
  });

  it("verifyApiToken accepte Bearer et x-api-token", async () => {
    expect(
      await verifyApiToken("Bearer mon-token-secret", null, "mon-token-secret")
    ).toBe(true);
    expect(
      await verifyApiToken(null, "mon-token-secret", "mon-token-secret")
    ).toBe(true);
    expect(
      await verifyApiToken("Bearer mauvais", null, "mon-token-secret")
    ).toBe(false);
  });
});
