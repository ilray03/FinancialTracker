"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  WifiOff,
} from "lucide-react";
import {
  computeSummary,
  exportTransactionsToCsv,
  filterTransactionsByMonth,
  getDisplayTitle,
} from "@/lib/finance";
import {
  formatDateShort,
  formatEuro,
  formatMonthLabel,
  getCurrentMonthKey,
  shiftMonth,
} from "@/lib/format";
import {
  clearOfflineCache,
  enqueueOutboxOp,
  listOutboxOps,
  loadTransactionsCache,
  removeOutboxOp,
  saveTransactionsCache,
} from "@/lib/offline-db";
import { getCategoryMeta, type Transaction } from "@/lib/types";
import { CategoryChart } from "./CategoryChart";
import { LoginScreen } from "./LoginScreen";
import { SettingsModal } from "./SettingsModal";
import {
  TransactionModal,
  type TransactionFormValues,
} from "./TransactionModal";

interface BudgetAppProps {
  initialAuthenticated: boolean;
}

type TypeFilter = "all" | "expense" | "income";

export function BudgetApp({ initialAuthenticated }: BudgetAppProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [booting, setBooting] = useState(true);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [monthKey, setMonthKey] = useState(() => getCurrentMonthKey());
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const [isOnline, setIsOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const flushOutboxAndFetch = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setIsOnline(false);
      return;
    }

    setSyncing(true);
    setBannerError(null);

    try {
      // 1. Envoyer les éventuelles modifications faites hors ligne
      const ops = await listOutboxOps();
      const tempIdMap = new Map<string, string>();

      for (const op of ops) {
        if (op.kind === "create") {
          const res = await fetch("/api/transactions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(op.payload),
          });
          if (res.status === 401) {
            setAuthenticated(false);
            setSyncing(false);
            return;
          }
          if (res.ok) {
            const data = await res.json();
            if (data.transaction?.id) {
              tempIdMap.set(op.tempId, data.transaction.id);
            }
            await removeOutboxOp(op.id);
          }
        } else if (op.kind === "update") {
          const realId = tempIdMap.get(op.targetId) ?? op.targetId;
          const res = await fetch(`/api/transactions/${realId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(op.payload),
          });
          if (res.ok || res.status === 404) {
            await removeOutboxOp(op.id);
          }
        } else if (op.kind === "delete") {
          const realId = tempIdMap.get(op.targetId) ?? op.targetId;
          const res = await fetch(`/api/transactions/${realId}`, {
            method: "DELETE",
          });
          if (res.ok || res.status === 404) {
            await removeOutboxOp(op.id);
          }
        }
      }

      const remainingOps = await listOutboxOps();
      setPendingSyncCount(remainingOps.length);

      // 2. Récupérer l'état frais depuis Supabase
      const res = await fetch("/api/transactions", { cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        setSyncing(false);
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error ?? "Erreur de synchronisation.");
      }

      const data = await res.json();
      const list = (data.transactions ?? []) as Transaction[];
      setTransactions(list);
      await saveTransactionsCache(list);
      setLastSyncAt(new Date().toISOString());
    } catch (err) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setIsOnline(false);
      } else {
        setBannerError(
          err instanceof Error ? err.message : "Synchronisation impossible."
        );
      }
    } finally {
      setSyncing(false);
    }
  }, []);

  // Chargement initial : cache IndexedDB + synchro réseau
  useEffect(() => {
    let active = true;

    async function init() {
      const online = typeof navigator !== "undefined" ? navigator.onLine : true;
      setIsOnline(online);

      try {
        const [cached, outbox] = await Promise.all([
          loadTransactionsCache(),
          listOutboxOps(),
        ]);

        if (!active) return;

        setPendingSyncCount(outbox.length);
        if (cached.transactions.length > 0) {
          setTransactions(cached.transactions);
          setLastSyncAt(cached.lastSyncAt);
        }

        // Si hors ligne mais déjà déverrouillé sur cet iPhone, autoriser la lecture
        if (!initialAuthenticated && !online && cached.unlocked) {
          setAuthenticated(true);
        }
      } catch {
        // Ignorer si IndexedDB est bloqué
      } finally {
        if (active) setBooting(false);
      }

      if (initialAuthenticated && online) {
        await flushOutboxAndFetch();
      }
    }

    init();
    return () => {
      active = false;
    };
  }, [initialAuthenticated, flushOutboxAndFetch]);

  // Détection retour réseau et retour au premier plan sur iOS
  useEffect(() => {
    function handleOnline() {
      setIsOnline(true);
      if (authenticated) {
        flushOutboxAndFetch();
      }
    }

    function handleOffline() {
      setIsOnline(false);
    }

    function handleVisibility() {
      if (
        document.visibilityState === "visible" &&
        navigator.onLine &&
        authenticated
      ) {
        flushOutboxAndFetch();
      }
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [authenticated, flushOutboxAndFetch]);

  const summary = useMemo(
    () => computeSummary(transactions, monthKey),
    [transactions, monthKey]
  );

  const pendingTransactions = useMemo(
    () =>
      transactions
        .filter((tx) => tx.status === "pending")
        .sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        ),
    [transactions]
  );

  const monthTransactions = useMemo(() => {
    const inMonth = filterTransactionsByMonth(transactions, monthKey);
    return inMonth.filter((tx) => {
      if (typeFilter !== "all" && tx.type !== typeFilter) return false;
      if (selectedCategory && tx.category !== selectedCategory) return false;
      return true;
    });
  }, [transactions, monthKey, typeFilter, selectedCategory]);

  const currentMonthKey = getCurrentMonthKey();
  const isCurrentMonth = monthKey === currentMonthKey;

  async function handleLoginSuccess() {
    setAuthenticated(true);
    await flushOutboxAndFetch();
  }

  async function handleLogout() {
    setSettingsOpen(false);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    await clearOfflineCache().catch(() => {});
    setTransactions([]);
    setAuthenticated(false);
  }

  async function handleSaveTransaction(
    values: TransactionFormValues,
    existingId?: string
  ) {
    const payload = {
      title: values.title,
      amount: values.amount,
      type: values.type,
      category: values.category,
      date: values.date,
      merchant: values.merchant,
      status: values.status,
    };

    if (!navigator.onLine) {
      const nowIso = new Date().toISOString();
      if (existingId) {
        const updatedList = transactions.map((tx) =>
          tx.id === existingId
            ? {
                ...tx,
                ...payload,
                date: `${values.date}T12:00:00.000Z`,
                updated_at: nowIso,
              }
            : tx
        );
        setTransactions(updatedList);
        await saveTransactionsCache(updatedList);
        await enqueueOutboxOp({
          id: crypto.randomUUID(),
          kind: "update",
          targetId: existingId,
          payload,
          createdAt: Date.now(),
        });
      } else {
        const tempId = `offline-${crypto.randomUUID()}`;
        const optimistic: Transaction = {
          id: tempId,
          title: values.title,
          amount: values.amount,
          type: values.type,
          category: values.category,
          merchant: null,
          date: `${values.date}T12:00:00.000Z`,
          status: "completed",
          source: "manual",
          created_at: nowIso,
          updated_at: nowIso,
        };
        const updatedList = [optimistic, ...transactions];
        setTransactions(updatedList);
        await saveTransactionsCache(updatedList);
        await enqueueOutboxOp({
          id: crypto.randomUUID(),
          kind: "create",
          tempId,
          payload,
          createdAt: Date.now(),
        });
      }
      const ops = await listOutboxOps();
      setPendingSyncCount(ops.length);
      return;
    }

    const url = existingId
      ? `/api/transactions/${existingId}`
      : "/api/transactions";
    const method = existingId ? "PATCH" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.status === 401) {
      setAuthenticated(false);
      throw new Error("Session expirée. Veuillez vous reconnecter.");
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error ?? "Impossible d'enregistrer l'opération.");
    }

    const saved = data.transaction as Transaction;
    const nextList = existingId
      ? transactions.map((tx) => (tx.id === existingId ? saved : tx))
      : [saved, ...transactions];

    setTransactions(nextList);
    await saveTransactionsCache(nextList);
  }

  async function handleQuickConfirm(tx: Transaction) {
    const resolvedTitle = getDisplayTitle(tx);
    await handleSaveTransaction(
      {
        title: resolvedTitle,
        amount: tx.amount,
        type: tx.type,
        category: tx.category || "Autre",
        date: tx.date.slice(0, 10),
        merchant: tx.merchant,
        status: "completed",
      },
      tx.id
    );
  }

  async function handleDeleteTransaction(id: string) {
    if (!navigator.onLine) {
      const nextList = transactions.filter((tx) => tx.id !== id);
      setTransactions(nextList);
      await saveTransactionsCache(nextList);
      await enqueueOutboxOp({
        id: crypto.randomUUID(),
        kind: "delete",
        targetId: id,
        createdAt: Date.now(),
      });
      const ops = await listOutboxOps();
      setPendingSyncCount(ops.length);
      return;
    }

    const res = await fetch(`/api/transactions/${id}`, {
      method: "DELETE",
    });

    if (res.status === 401) {
      setAuthenticated(false);
      throw new Error("Session expirée.");
    }

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error ?? "Impossible de supprimer.");
    }

    const nextList = transactions.filter((tx) => tx.id !== id);
    setTransactions(nextList);
    await saveTransactionsCache(nextList);
  }

  function downloadCsv(list: Transaction[], filename: string) {
    const csv = exportTransactionsToCsv(list);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  if (booting) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg items-center justify-center px-6">
        <div className="flex flex-col items-center gap-3 text-zinc-500">
          <RefreshCw className="h-6 w-6 animate-spin" />
          <span className="text-sm font-medium">Chargement du budget...</span>
        </div>
      </main>
    );
  }

  if (!authenticated) {
    return <LoginScreen onSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-dvh pb-28">
      {/* En-tête */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-zinc-100/90 backdrop-blur-md safe-top dark:border-zinc-800/80 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 pb-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Mon Budget
            </h1>
            {!isOnline ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                <WifiOff className="h-3 w-3" />
                Hors ligne
              </span>
            ) : pendingSyncCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                {pendingSyncCount} à synchro
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => flushOutboxAndFetch()}
              disabled={!isOnline || syncing}
              aria-label="Synchroniser"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-zinc-700 shadow-2xs ring-1 ring-zinc-200 transition active:scale-95 disabled:opacity-40 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800"
            >
              <RefreshCw
                className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Outils et export"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-zinc-700 shadow-2xs ring-1 ring-zinc-200 transition active:scale-95 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation entre les mois */}
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 pb-3">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory(null);
              setMonthKey((m) => shiftMonth(m, -1));
            }}
            aria-label="Mois précédent"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-zinc-800 ring-1 ring-zinc-200 transition active:scale-95 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-800"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedCategory(null);
              setMonthKey(currentMonthKey);
            }}
            className="flex flex-col items-center px-4 py-1"
          >
            <span className="text-base font-bold text-zinc-950 dark:text-zinc-50">
              {formatMonthLabel(monthKey)}
            </span>
            {!isCurrentMonth && (
              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                Revenir à ce mois
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedCategory(null);
              setMonthKey((m) => shiftMonth(m, 1));
            }}
            aria-label="Mois suivant"
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-zinc-800 ring-1 ring-zinc-200 transition active:scale-95 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-zinc-800"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-lg space-y-5 px-4 pt-4">
        {bannerError && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-300">
            {bannerError}
          </div>
        )}

        {/* 1. Tableau de bord */}
        <section className="space-y-3">
          {/* Solde total + Reste du mois */}
          <div className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Solde total
                </p>
                <p
                  className={`tabular-nums mt-1 text-3xl font-extrabold tracking-tight ${
                    summary.totalBalance >= 0
                      ? "text-zinc-950 dark:text-zinc-50"
                      : "text-red-600 dark:text-red-400"
                  }`}
                >
                  {formatEuro(summary.totalBalance)}
                </p>
              </div>

              <div className="text-right">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Reste du mois
                </p>
                <p
                  className={`tabular-nums mt-1 inline-flex rounded-full px-3 py-1 text-base font-bold ${
                    summary.monthRemaining >= 0
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                      : "bg-red-500/15 text-red-700 dark:text-red-400"
                  }`}
                >
                  {formatEuro(summary.monthRemaining, true)}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <div className="rounded-2xl bg-emerald-500/10 p-3.5">
                <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  Revenus du mois
                </p>
                <p className="tabular-nums mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                  +{formatEuro(summary.monthIncome)}
                </p>
              </div>

              <div className="rounded-2xl bg-red-500/10 p-3.5">
                <p className="text-xs font-medium text-red-800 dark:text-red-300">
                  Dépenses du mois
                </p>
                <p className="tabular-nums mt-1 text-lg font-bold text-red-600 dark:text-red-400">
                  -{formatEuro(summary.monthExpense)}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Section « À compléter » (paiements Apple Pay reçus automatiquement) */}
        {pendingTransactions.length > 0 && (
          <section className="rounded-3xl border border-amber-500/30 bg-amber-500/10 p-4 dark:border-amber-400/25 dark:bg-amber-500/10">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <h2 className="text-sm font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">
                  À compléter ({pendingTransactions.length})
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                <Smartphone className="h-3.5 w-3.5" />
                Apple Pay
              </span>
            </div>

            <div className="space-y-2.5">
              {pendingTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-2xl border border-amber-500/20 bg-white p-3.5 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-zinc-950 dark:text-zinc-50">
                        {getDisplayTitle(tx)}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {formatDateShort(tx.date)} · {tx.category || "Autre"}
                      </p>
                    </div>
                    <p className="tabular-nums shrink-0 text-base font-bold text-red-600 dark:text-red-400">
                      -{formatEuro(tx.amount)}
                    </p>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickConfirm(tx)}
                      className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-sm font-semibold text-white transition active:scale-[0.98] dark:bg-emerald-500 dark:text-zinc-950"
                    >
                      <Check className="h-4 w-4" />
                      <span>Confirmer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTx(tx);
                        setModalOpen(true);
                      }}
                      className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-zinc-100 text-sm font-semibold text-zinc-900 transition active:scale-[0.98] dark:bg-zinc-800 dark:text-zinc-100"
                    >
                      <Pencil className="h-4 w-4" />
                      <span>Compléter</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 4. Graphique simple des dépenses par catégorie */}
        <CategoryChart
          items={summary.categoryBreakdown}
          totalExpense={summary.monthExpense}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
        />

        {/* 2. Liste des transactions du mois */}
        <section className="rounded-3xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Transactions ({monthTransactions.length})
            </h2>

            <div className="flex gap-1 rounded-full bg-zinc-100 p-1 dark:bg-zinc-950">
              {(
                [
                  { id: "all", label: "Tout" },
                  { id: "expense", label: "Dépenses" },
                  { id: "income", label: "Revenus" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTypeFilter(tab.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    typeFilter === tab.id
                      ? "bg-white text-zinc-950 shadow-2xs dark:bg-zinc-800 dark:text-zinc-50"
                      : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {monthTransactions.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Aucune transaction pour cette sélection.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-zinc-100 dark:divide-zinc-800">
              {monthTransactions.map((tx) => {
                const cat = getCategoryMeta(tx.category);
                const isIncome = tx.type === "income";
                return (
                  <li key={tx.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTx(tx);
                        setModalOpen(true);
                      }}
                      className="flex w-full items-center justify-between gap-3 py-3.5 text-left transition active:bg-zinc-50 dark:active:bg-zinc-800/50"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-lg"
                          style={{ backgroundColor: `${cat.color}20` }}
                        >
                          {cat.emoji}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                              {getDisplayTitle(tx)}
                            </p>
                            {tx.status === "pending" && (
                              <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                                À compléter
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
                            {tx.category} · {formatDateShort(tx.date)}
                            {tx.source === "apple_pay" ? " · Apple Pay" : ""}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`tabular-nums shrink-0 text-sm font-bold ${
                          isIncome
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400"
                        }`}
                      >
                        {isIncome ? "+" : "-"}
                        {formatEuro(tx.amount)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>

      {/* Barre d'action fixe en bas pour le pouce */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200/80 bg-white/95 backdrop-blur-md safe-bottom dark:border-zinc-800/80 dark:bg-zinc-950/95">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3 px-4 pt-2.5">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                filterTransactionsByMonth(transactions, monthKey),
                `budget-${monthKey}.csv`
              )
            }
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 px-3 text-sm font-semibold text-zinc-800 transition active:scale-95 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <Download className="h-4 w-4" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setModalOpen(true);
            }}
            className="flex h-13 flex-[2] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 text-base font-bold text-white shadow-lg shadow-emerald-600/20 transition active:scale-[0.98] dark:bg-emerald-500 dark:text-zinc-950"
          >
            <Plus className="h-5 w-5 stroke-[2.5]" />
            <span>Ajouter</span>
          </button>
        </div>
      </nav>

      {/* Modal ajout / édition / complétion */}
      <TransactionModal
        open={modalOpen}
        transaction={editingTx}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveTransaction}
        onDelete={handleDeleteTransaction}
      />

      {/* Modal outils & export */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onExportMonth={() =>
          downloadCsv(
            filterTransactionsByMonth(transactions, monthKey),
            `budget-${monthKey}.csv`
          )
        }
        onExportAll={() => downloadCsv(transactions, "budget-complet.csv")}
        onSync={() => flushOutboxAndFetch()}
        onLogout={handleLogout}
        isOnline={isOnline}
        lastSyncAt={lastSyncAt}
        pendingSyncCount={pendingSyncCount}
        monthLabel={formatMonthLabel(monthKey)}
      />
    </div>
  );
}
