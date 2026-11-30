"use client";

const INDIVIDUAL_GREENHOUSES = ["GH-01", "GH-02", "GH-03", "GH-04"] as const;

interface GreenhouseSelectorProps {
  selectedGreenhouses: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

export function GreenhouseSelector({
  selectedGreenhouses,
  onChange,
  disabled = false,
}: GreenhouseSelectorProps) {
  const allSelected = selectedGreenhouses.includes("ALL");

  function toggleAll() {
    onChange(allSelected ? [] : ["ALL"]);
  }

  function toggleBay(code: string) {
    const withoutAll = selectedGreenhouses.filter((item) => item !== "ALL");
    if (withoutAll.includes(code)) {
      onChange(withoutAll.filter((item) => item !== code));
      return;
    }
    onChange([...withoutAll, code]);
  }

  return (
    <div>
      <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
        Assigned greenhouses
      </span>
      <div className="flex flex-wrap gap-2">
        <label
          className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors select-none ${
            allSelected
              ? "border-emerald-600 bg-emerald-600 text-white"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          }`}
        >
          <input
            type="checkbox"
            checked={allSelected}
            onChange={toggleAll}
            disabled={disabled}
            className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
          />
          <span>ALL Greenhouses</span>
        </label>

        {INDIVIDUAL_GREENHOUSES.map((gh) => {
          const checked = !allSelected && selectedGreenhouses.includes(gh);
          return (
            <label
              key={gh}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors select-none ${
                allSelected
                  ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-600"
                  : checked
                  ? "cursor-pointer border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "cursor-pointer border-slate-200 bg-white text-slate-700 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled || allSelected}
                onChange={() => toggleBay(gh)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 disabled:opacity-50"
              />
              <span>{gh}</span>
            </label>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
        {allSelected
          ? "ALL grants access across all current and future greenhouses."
          : "Select individual greenhouse bays or choose ALL."}
      </p>
    </div>
  );
}
