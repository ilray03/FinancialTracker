"use client";

import { Download, LogOut, RefreshCw, Smartphone, X } from "lucide-react";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onExportMonth: () => void;
  onExportAll: () => void;
  onSync: () => void;
  onLogout: () => void;
  isOnline: boolean;
  lastSyncAt: string | null;
  pendingSyncCount: number;
  monthLabel: string;
}

export function SettingsModal({
  open,
  onClose,
  onExportMonth,
  onExportAll,
  onSync,
  onLogout,
  isOnline,
  lastSyncAt,
  pendingSyncCount,
  monthLabel,
}: SettingsModalProps) {
  if (!open) return null;

  const formattedSync = lastSyncAt
    ? new Intl.DateTimeFormat("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(lastSyncAt))
    : "Jamais";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-zinc-200 bg-white p-5 shadow-2xl safe-bottom sm:rounded-3xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
            Outils &amp; Export
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 active:scale-95 dark:bg-zinc-800 dark:text-zinc-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3">
          {/* Statut synchronisation */}
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Connexion
              </span>
              <span
                className={`font-semibold ${
                  isOnline
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {isOnline ? "En ligne" : "Hors ligne (lecture)"}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>Dernière synchro</span>
              <span>{formattedSync}</span>
            </div>
            {pendingSyncCount > 0 && (
              <div className="mt-1.5 flex items-center justify-between text-xs font-medium text-amber-600 dark:text-amber-400">
                <span>Modifications en attente</span>
                <span>{pendingSyncCount}</span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              onSync();
              onClose();
            }}
            disabled={!isOnline}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-900 transition active:scale-[0.99] disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Synchroniser maintenant</span>
          </button>

          {/* Exports CSV */}
          <button
            type="button"
            onClick={() => {
              onExportMonth();
              onClose();
            }}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-zinc-950 px-4 text-sm font-semibold text-white transition active:scale-[0.99] dark:bg-zinc-100 dark:text-zinc-950"
          >
            <Download className="h-4 w-4" />
            <span>Exporter CSV ({monthLabel})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onExportAll();
              onClose();
            }}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-900 transition active:scale-[0.99] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
          >
            <Download className="h-4 w-4" />
            <span>Exporter tout l&apos;historique (CSV)</span>
          </button>

          {/* Rappel Apple Pay */}
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-zinc-800 dark:text-zinc-200">
              <Smartphone className="h-4 w-4 text-emerald-500" />
              <span>Endpoint Apple Pay</span>
            </div>
            <p>
              Envoyez vos paiements Wallet vers{" "}
              <code className="rounded bg-zinc-200 px-1 py-0.5 text-[11px] dark:bg-zinc-800">
                POST /api/transactions
              </code>{" "}
              avec le header{" "}
              <code className="rounded bg-zinc-200 px-1 py-0.5 text-[11px] dark:bg-zinc-800">
                Authorization: Bearer VOTRE_TOKEN
              </code>
              .
            </p>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-red-500/10 px-4 text-sm font-semibold text-red-600 transition active:scale-[0.99] dark:text-red-400"
          >
            <LogOut className="h-4 w-4" />
            <span>Verrouiller / Déconnexion</span>
          </button>
        </div>
      </div>
    </div>
  );
}
