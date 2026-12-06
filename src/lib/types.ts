export type TransactionType = "income" | "expense";
export type TransactionStatus = "completed" | "pending";
export type TransactionSource = "manual" | "apple_pay";

export interface Transaction {
  id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  merchant: string | null;
  date: string; // ISO 8601 UTC string
  status: TransactionStatus;
  source: TransactionSource;
  created_at: string;
  updated_at: string;
}

export interface CategoryMeta {
  name: string;
  color: string;
  emoji: string;
}

export const EXPENSE_CATEGORIES: CategoryMeta[] = [
  { name: "Alimentation", color: "#f97316", emoji: "🛒" },
  { name: "Restaurants", color: "#ec4899", emoji: "🍽️" },
  { name: "Transport", color: "#3b82f6", emoji: "🚇" },
  { name: "Logement", color: "#8b5cf6", emoji: "🏠" },
  { name: "Factures", color: "#eab308", emoji: "⚡" },
  { name: "Loisirs", color: "#06b6d4", emoji: "🎬" },
  { name: "Shopping", color: "#f43f5e", emoji: "🛍️" },
  { name: "Santé", color: "#10b981", emoji: "💊" },
  { name: "Abonnements", color: "#6366f1", emoji: "📱" },
  { name: "Autre", color: "#64748b", emoji: "📦" },
];

export const INCOME_CATEGORIES: CategoryMeta[] = [
  { name: "Salaire", color: "#16a34a", emoji: "💼" },
  { name: "Freelance", color: "#059669", emoji: "💻" },
  { name: "Remboursement", color: "#0d9488", emoji: "💸" },
  { name: "Cadeau", color: "#22c55e", emoji: "🎁" },
  { name: "Investissement", color: "#15803d", emoji: "📈" },
  { name: "Autre", color: "#64748b", emoji: "✨" },
];

export const ALL_CATEGORIES: CategoryMeta[] = [
  ...EXPENSE_CATEGORIES,
  ...INCOME_CATEGORIES.filter(
    (inc) => !EXPENSE_CATEGORIES.some((exp) => exp.name === inc.name)
  ),
];

export function getCategoryMeta(name: string): CategoryMeta {
  return (
    ALL_CATEGORIES.find((c) => c.name.toLowerCase() === name.toLowerCase()) ?? {
      name: name || "Autre",
      color: "#64748b",
      emoji: "📦",
    }
  );
}
