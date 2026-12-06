import { formatDateFull, getMonthKey } from "./format";
import { getCategoryMeta, type Transaction } from "./types";

export interface CategoryBreakdownItem {
  category: string;
  color: string;
  emoji: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface MonthlySummary {
  totalBalance: number;
  monthIncome: number;
  monthExpense: number;
  monthRemaining: number;
  pendingCount: number;
  monthPendingCount: number;
  categoryBreakdown: CategoryBreakdownItem[];
}

export function getDisplayTitle(tx: Pick<Transaction, "title" | "merchant">): string {
  const title = tx.title?.trim();
  if (title) return title;
  const merchant = tx.merchant?.trim();
  if (merchant) return merchant;
  return "Transaction";
}

export function filterTransactionsByMonth(
  transactions: Transaction[],
  monthKey: string
): Transaction[] {
  return transactions
    .filter((tx) => getMonthKey(tx.date) === monthKey)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function computeSummary(
  transactions: Transaction[],
  monthKey: string
): MonthlySummary {
  let totalBalance = 0;
  let monthIncome = 0;
  let monthExpense = 0;
  let pendingCount = 0;
  let monthPendingCount = 0;

  const categoryTotals = new Map<string, { amount: number; count: number }>();

  for (const tx of transactions) {
    const amount = Number(tx.amount) || 0;
    const signed = tx.type === "income" ? amount : -amount;
    totalBalance += signed;

    if (tx.status === "pending") {
      pendingCount += 1;
    }

    if (getMonthKey(tx.date) !== monthKey) {
      continue;
    }

    if (tx.status === "pending") {
      monthPendingCount += 1;
    }

    if (tx.type === "income") {
      monthIncome += amount;
    } else {
      monthExpense += amount;
      const cat = tx.category || "Autre";
      const prev = categoryTotals.get(cat) ?? { amount: 0, count: 0 };
      categoryTotals.set(cat, {
        amount: prev.amount + amount,
        count: prev.count + 1,
      });
    }
  }

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(
    categoryTotals.entries()
  )
    .map(([category, stats]) => {
      const meta = getCategoryMeta(category);
      return {
        category,
        color: meta.color,
        emoji: meta.emoji,
        amount: Math.round(stats.amount * 100) / 100,
        percentage:
          monthExpense > 0 ? Math.round((stats.amount / monthExpense) * 1000) / 10 : 0,
        count: stats.count,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  return {
    totalBalance: Math.round(totalBalance * 100) / 100,
    monthIncome: Math.round(monthIncome * 100) / 100,
    monthExpense: Math.round(monthExpense * 100) / 100,
    monthRemaining: Math.round((monthIncome - monthExpense) * 100) / 100,
    pendingCount,
    monthPendingCount,
    categoryBreakdown,
  };
}

function escapeCsvCell(value: string): string {
  const sanitized = value.replace(/\r?\n/g, " ");
  if (sanitized.includes(";") || sanitized.includes('"')) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

export function exportTransactionsToCsv(transactions: Transaction[]): string {
  const headers = [
    "Date",
    "Titre",
    "Commerçant",
    "Type",
    "Catégorie",
    "Montant (EUR)",
    "Statut",
    "Source",
  ];

  const sorted = [...transactions].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  const rows = sorted.map((tx) => {
    const signedAmount = tx.type === "income" ? tx.amount : -tx.amount;
    const formattedAmount = signedAmount.toFixed(2).replace(".", ",");
    const typeLabel = tx.type === "income" ? "Revenu" : "Dépense";
    const statusLabel = tx.status === "pending" ? "À compléter" : "Validée";
    const sourceLabel = tx.source === "apple_pay" ? "Apple Pay" : "Manuel";

    return [
      formatDateFull(tx.date),
      getDisplayTitle(tx),
      tx.merchant ?? "",
      typeLabel,
      tx.category,
      formattedAmount,
      statusLabel,
      sourceLabel,
    ]
      .map(escapeCsvCell)
      .join(";");
  });

  // BOM UTF-8 pour ouverture directe dans Excel / Numbers iOS sans problème d'accents
  return "\uFEFF" + [headers.join(";"), ...rows].join("\r\n");
}
