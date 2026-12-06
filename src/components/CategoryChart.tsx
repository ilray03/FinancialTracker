"use client";

import type { CategoryBreakdownItem } from "@/lib/finance";
import { formatEuro } from "@/lib/format";

interface CategoryChartProps {
  items: CategoryBreakdownItem[];
  totalExpense: number;
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
}

export function CategoryChart({
  items,
  totalExpense,
  selectedCategory,
  onSelectCategory,
}: CategoryChartProps) {
  if (items.length === 0 || totalExpense <= 0) {
    return (
      <section className="rounded-3xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
          Dépenses par catégorie
        </h2>
        <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">
          Aucune dépense enregistrée pour ce mois.
        </p>
      </section>
    );
  }

  // Calcul des segments du donut SVG (circonférence = 2 * PI * 42)
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  const segments = items.map((item) => {
    const ratio = item.amount / totalExpense;
    const length = ratio * circumference;
    const offset = -accumulated;
    accumulated += length;
    return {
      ...item,
      strokeDasharray: `${length} ${circumference}`,
      strokeDashoffset: offset,
    };
  });

  return (
    <section className="rounded-3xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
          Dépenses par catégorie
        </h2>
        {selectedCategory && (
          <button
            type="button"
            onClick={() => onSelectCategory(null)}
            className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 active:scale-95 dark:bg-zinc-800 dark:text-zinc-300"
          >
            Tout afficher
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
        {/* Anneau SVG */}
        <div className="relative h-40 w-40 shrink-0">
          <svg
            viewBox="0 0 112 112"
            className="h-full w-full -rotate-90"
            aria-label="Répartition des dépenses par catégorie"
          >
            <circle
              cx="56"
              cy="56"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="16"
              className="text-zinc-100 dark:text-zinc-800"
            />
            {segments.map((seg) => {
              const dimmed =
                selectedCategory !== null && selectedCategory !== seg.category;
              return (
                <circle
                  key={seg.category}
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="16"
                  strokeDasharray={seg.strokeDasharray}
                  strokeDashoffset={seg.strokeDashoffset}
                  strokeLinecap="butt"
                  className="cursor-pointer transition-opacity duration-200"
                  style={{ opacity: dimmed ? 0.28 : 1 }}
                  onClick={() =>
                    onSelectCategory(
                      selectedCategory === seg.category ? null : seg.category
                    )
                  }
                />
              );
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Total
            </span>
            <span className="tabular-nums text-sm font-bold text-red-600 dark:text-red-400">
              {formatEuro(totalExpense)}
            </span>
          </div>
        </div>

        {/* Liste des barres */}
        <div className="w-full flex-1 space-y-2.5">
          {items.map((item) => {
            const active = selectedCategory === item.category;
            return (
              <button
                key={item.category}
                type="button"
                onClick={() =>
                  onSelectCategory(active ? null : item.category)
                }
                className={`w-full rounded-2xl p-2 text-left transition active:scale-[0.99] ${
                  active
                    ? "bg-zinc-100 ring-1 ring-zinc-300 dark:bg-zinc-800 dark:ring-zinc-700"
                    : "hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                }`}
              >
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
                    <span>{item.emoji}</span>
                    <span>{item.category}</span>
                  </span>
                  <span className="tabular-nums font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatEuro(item.amount)}
                    <span className="ml-1.5 text-xs font-normal text-zinc-500 dark:text-zinc-400">
                      {item.percentage}%
                    </span>
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(item.percentage, 3)}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
