"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, Loader2, Trash2, X } from "lucide-react";
import { toDateInputValue } from "@/lib/format";
import { parseAmount } from "@/lib/parsers";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type Transaction,
  type TransactionType,
} from "@/lib/types";

export interface TransactionFormValues {
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  date: string;
  merchant: string | null;
  status: "completed" | "pending";
}

interface TransactionModalProps {
  open: boolean;
  transaction: Transaction | null; // null = ajout manuel
  onClose: () => void;
  onSave: (values: TransactionFormValues, existingId?: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function TransactionModal({
  open,
  transaction,
  onClose,
  onSave,
  onDelete,
}: TransactionModalProps) {
  const isEditing = Boolean(transaction);
  const isPendingReview = transaction?.status === "pending";

  const [type, setType] = useState<TransactionType>("expense");
  const [amountRaw, setAmountRaw] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Alimentation");
  const [date, setDate] = useState(toDateInputValue());
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDelete(false);
    setSaving(false);

    if (transaction) {
      setType(transaction.type);
      setAmountRaw(String(transaction.amount).replace(".", ","));
      setTitle(transaction.title || "");
      setCategory(
        transaction.category ||
          (transaction.type === "income" ? "Salaire" : "Autre")
      );
      setDate(toDateInputValue(transaction.date));
    } else {
      setType("expense");
      setAmountRaw("");
      setTitle("");
      setCategory("Alimentation");
      setDate(toDateInputValue());
    }
  }, [open, transaction]);

  if (!open) return null;

  const categories =
    type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  function handleTypeChange(nextType: TransactionType) {
    setType(nextType);
    const nextList =
      nextType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!nextList.some((c) => c.name === category)) {
      setCategory(nextList[0].name);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;

    const parsedAmount = parseAmount(amountRaw);
    if (parsedAmount === null) {
      setError("Veuillez saisir un montant valide supérieur à 0.");
      return;
    }

    const finalTitle =
      title.trim() || transaction?.merchant?.trim() || "";
    if (!finalTitle) {
      setError("Veuillez ajouter un titre (ex: Courses, Loyer, Salaire).");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await onSave(
        {
          title: finalTitle,
          amount: parsedAmount,
          type,
          category,
          date,
          merchant: transaction?.merchant ?? null,
          status: "completed",
        },
        transaction?.id
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erreur lors de l'enregistrement."
      );
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!transaction || !onDelete || saving) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onDelete(transaction.id);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erreur lors de la suppression."
      );
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-zinc-200 bg-white p-5 shadow-2xl safe-bottom sm:rounded-3xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
              {isPendingReview
                ? "Compléter le paiement"
                : isEditing
                  ? "Modifier l'opération"
                  : "Nouvelle opération"}
            </h2>
            {transaction?.merchant && (
              <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                Apple Pay · {transaction.merchant}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 active:scale-95 dark:bg-zinc-800 dark:text-zinc-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Sélecteur Revenu / Dépense */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-zinc-100 p-1.5 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => handleTypeChange("expense")}
              className={`h-11 rounded-xl text-sm font-semibold transition ${
                type === "expense"
                  ? "bg-red-600 text-white shadow-xs dark:bg-red-500"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              Dépense
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange("income")}
              className={`h-11 rounded-xl text-sm font-semibold transition ${
                type === "income"
                  ? "bg-emerald-600 text-white shadow-xs dark:bg-emerald-500 dark:text-zinc-950"
                  : "text-zinc-600 dark:text-zinc-400"
              }`}
            >
              Revenu
            </button>
          </div>

          {/* Montant */}
          <div>
            <label
              htmlFor="tx-amount"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Montant (€)
            </label>
            <div className="relative">
              <input
                id="tx-amount"
                type="text"
                inputMode="decimal"
                autoFocus={!isEditing}
                value={amountRaw}
                onChange={(e) => setAmountRaw(e.target.value)}
                placeholder="0,00"
                className={`tabular-nums h-14 w-full rounded-2xl border border-zinc-300 bg-zinc-50 pl-4 pr-12 text-2xl font-bold outline-none transition focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 ${
                  type === "income"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-red-600 dark:text-red-400"
                }`}
              />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xl font-bold text-zinc-400">
                €
              </span>
            </div>
          </div>

          {/* Titre */}
          <div>
            <label
              htmlFor="tx-title"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Titre
            </label>
            <input
              id="tx-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                transaction?.merchant
                  ? `${transaction.merchant} (laisser vide pour garder)`
                  : "Ex: Courses, Loyer, Café..."
              }
              className="h-12 w-full rounded-2xl border border-zinc-300 bg-zinc-50 px-4 text-base text-zinc-950 outline-none transition focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
            />
          </div>

          {/* Catégories tactiles */}
          <div>
            <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Catégorie
            </span>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const selected = category === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setCategory(cat.name)}
                    className={`flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition active:scale-95 ${
                      selected
                        ? "bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950"
                        : "border border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300"
                    }`}
                  >
                    <span>{cat.emoji}</span>
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date */}
          <div>
            <label
              htmlFor="tx-date"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
            >
              Date
            </label>
            <input
              id="tx-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-12 w-full rounded-2xl border border-zinc-300 bg-zinc-50 px-4 text-base text-zinc-950 outline-none transition focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-sm font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          {/* Boutons d'action */}
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 text-base font-semibold text-white transition active:scale-[0.99] disabled:opacity-50 dark:bg-emerald-500 dark:text-zinc-950"
            >
              {saving ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  <Check className="h-5 w-5" />
                  <span>
                    {isPendingReview
                      ? "Valider la transaction"
                      : isEditing
                        ? "Enregistrer"
                        : "Ajouter"}
                  </span>
                </>
              )}
            </button>

            {isEditing && onDelete && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className={`flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold transition active:scale-[0.99] ${
                  confirmDelete
                    ? "bg-red-600 text-white dark:bg-red-500"
                    : "bg-red-500/10 text-red-600 dark:text-red-400"
                }`}
              >
                <Trash2 className="h-4 w-4" />
                <span>
                  {confirmDelete
                    ? "Confirmer la suppression"
                    : "Supprimer cette opération"}
                </span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
