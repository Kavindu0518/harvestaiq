"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Check, ImageOff, Loader2, Sprout, X } from "lucide-react";
import { toast } from "sonner";
import {
  FACILITY_OPTIONS,
  GROWING_SYSTEM_OPTIONS,
  type FacilityType,
  type GrowingSystem,
  type SerializedCropCycle,
} from "@/lib/crop-cycles-constants";
import type { SerializedGreenhouse } from "@/lib/greenhouses";
import { getGreenhouseTypeLabel } from "@/lib/sri-lanka-locations";

interface StartCropCycleDrawerProps {
  open: boolean;
  greenhouse: SerializedGreenhouse;
  onClose: () => void;
  onCreated: (cycle: SerializedCropCycle) => void;
}

interface FacilitySelectionState {
  checked: boolean;
  customName: string;
  notes: string;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

const TEXTAREA_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function createInitialFacilitiesState(): Record<
  FacilityType,
  FacilitySelectionState
> {
  return Object.fromEntries(
    FACILITY_OPTIONS.map((opt) => [
      opt.value,
      { checked: false, customName: "", notes: "" },
    ])
  ) as Record<FacilityType, FacilitySelectionState>;
}

function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function StartCropCycleDrawerInner({
  greenhouse,
  onClose,
  onCreated,
}: {
  greenhouse: SerializedGreenhouse;
  onClose: () => void;
  onCreated: (cycle: SerializedCropCycle) => void;
}) {
  // 1.1 Crop Information
  const [cropName, setCropName] = useState("");
  const [cropVariety, setCropVariety] = useState("");
  const [cropImageUrl, setCropImageUrl] = useState("");
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null);
  const [plantingDate, setPlantingDate] = useState(getTodayDateString);
  const [expectedHarvestDate, setExpectedHarvestDate] = useState("");
  const [expectedEndDate, setExpectedEndDate] = useState("");
  const [description, setDescription] = useState("");

  // 1.2 Growing System
  const [growingSystem, setGrowingSystem] =
    useState<GrowingSystem>("HYDROPONICS");
  const [otherGrowingSystem, setOtherGrowingSystem] = useState("");

  // 1.3 Infrastructure & Facilities
  const [facilities, setFacilities] = useState<
    Record<FacilityType, FacilitySelectionState>
  >(createInitialFacilitiesState);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const trimmedImageUrl = cropImageUrl.trim();
  const hasPreviewUrl = useMemo(
    () => isValidHttpUrl(trimmedImageUrl),
    [trimmedImageUrl]
  );

  const selectedFacilityCount = useMemo(
    () => Object.values(facilities).filter((item) => item.checked).length,
    [facilities]
  );

  const handleClose = useCallback(() => {
    if (submitting) return;
    setDrawerOpen(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 220);
  }, [onClose, submitting]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rafId = window.requestAnimationFrame(() => {
      setDrawerOpen(true);
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        handleClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleClose, submitting]);

  function toggleFacility(facilityType: FacilityType) {
    setFacilities((prev) => ({
      ...prev,
      [facilityType]: {
        ...prev[facilityType],
        checked: !prev[facilityType].checked,
      },
    }));
  }

  function updateFacilityField(
    facilityType: FacilityType,
    field: "customName" | "notes",
    value: string
  ) {
    setFacilities((prev) => ({
      ...prev,
      [facilityType]: {
        ...prev[facilityType],
        [field]: value,
      },
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (cropName.trim().length < 2) {
      setErrorMessage("Crop name is required (at least 2 characters).");
      return;
    }

    if (!plantingDate.trim()) {
      setErrorMessage("Planting date is required.");
      return;
    }

    if (trimmedImageUrl.length > 0 && !isValidHttpUrl(trimmedImageUrl)) {
      setErrorMessage(
        "Crop image URL must start with http:// or https://."
      );
      return;
    }

    if (growingSystem === "OTHER" && otherGrowingSystem.trim().length === 0) {
      setErrorMessage(
        "Please specify the Other growing system name."
      );
      return;
    }

    const selectedFacilities = FACILITY_OPTIONS.filter(
      (opt) => facilities[opt.value].checked
    ).map((opt) => {
      const entry = facilities[opt.value];
      return {
        facilityType: opt.value,
        customName:
          opt.value === "OTHER" ? entry.customName.trim() || null : null,
        notes: entry.notes.trim() || null,
      };
    });

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/greenhouses/${greenhouse.id}/cycles`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cropName: cropName.trim(),
            cropVariety: cropVariety.trim() || null,
            cropImageUrl: trimmedImageUrl || null,
            plantingDate: plantingDate.trim(),
            expectedHarvestDate: expectedHarvestDate.trim() || null,
            expectedEndDate: expectedEndDate.trim() || null,
            description: description.trim() || null,
            growingSystem,
            otherGrowingSystem:
              growingSystem === "OTHER"
                ? otherGrowingSystem.trim() || null
                : null,
            facilities: selectedFacilities,
          }),
        }
      );

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        cycle?: SerializedCropCycle;
      };

      if (!response.ok || !data.cycle) {
        const message = data.error || "Unable to start crop cycle.";
        setErrorMessage(message);
        toast.error("Could Not Start Cycle", { description: message });
        return;
      }

      onCreated(data.cycle);
    } catch {
      const message = "Network error occurred while starting crop cycle.";
      setErrorMessage(message);
      toast.error("Network Error", { description: message });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="start-cycle-drawer-title"
    >
      {/* Dimmed Backdrop */}
      <div
        aria-hidden="true"
        onClick={handleClose}
        className={`fixed inset-0 bg-slate-950/40 backdrop-blur-[2px] transition-opacity duration-200 ${
          drawerOpen ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Right Slide-Over Drawer */}
      <aside
        className={`fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl transition-transform duration-200 ease-out dark:border-slate-800 dark:bg-slate-900 ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Sticky Drawer Header */}
        <div className="shrink-0 border-b border-emerald-950/[0.08] bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Crop Cycle Onboarding
              </p>
              <h2
                id="start-cycle-drawer-title"
                className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                Start New Crop Cycle
              </h2>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              aria-label="Close crop cycle drawer"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer disabled:opacity-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-3 dark:border-slate-800 dark:bg-slate-800/60">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800"
                aria-hidden="true"
              >
                <Sprout className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                  {greenhouse.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {getGreenhouseTypeLabel(greenhouse.greenhouseType)}
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 rounded-md border border-emerald-950/[0.08] bg-white px-2.5 py-1 font-mono text-xs font-semibold text-emerald-800 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-300">
              {greenhouse.greenhouseCode}
            </span>
          </div>
        </div>

        {/* Scrollable Body + Sticky Footer */}
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
          noValidate
        >
          <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
            {errorMessage ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-200"
              >
                {errorMessage}
              </div>
            ) : null}

            {/* 1.1 Crop Information */}
            <section aria-labelledby="cc-sec-crop" className="space-y-4">
              <div className="border-b border-emerald-950/[0.06] pb-2 dark:border-slate-800">
                <h3
                  id="cc-sec-crop"
                  className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-400"
                >
                  1.1 Crop Information
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="cc-crop-name"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Crop Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="cc-crop-name"
                    type="text"
                    required
                    disabled={submitting}
                    value={cropName}
                    onChange={(e) => setCropName(e.target.value)}
                    placeholder="e.g., Banana Peppers"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="cc-crop-variety"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Crop Variety
                  </label>
                  <input
                    id="cc-crop-variety"
                    type="text"
                    disabled={submitting}
                    value={cropVariety}
                    onChange={(e) => setCropVariety(e.target.value)}
                    placeholder="e.g., Sweet Banana F1"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="cc-image-url"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Crop Image URL{" "}
                  <span className="text-xs font-normal text-slate-400">
                    (optional)
                  </span>
                </label>
                <input
                  id="cc-image-url"
                  type="url"
                  disabled={submitting}
                  value={cropImageUrl}
                  onChange={(e) => setCropImageUrl(e.target.value)}
                  placeholder="https://example.com/crop-photo.jpg"
                  className={INPUT_CLASS}
                />

                {hasPreviewUrl ? (
                  <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                    {failedPreviewUrl !== trimmedImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={trimmedImageUrl}
                        alt={cropName.trim() || "Crop preview"}
                        onError={() => setFailedPreviewUrl(trimmedImageUrl)}
                        className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                        <ImageOff className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {failedPreviewUrl !== trimmedImageUrl
                          ? "Image Preview"
                          : "Preview unavailable"}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {trimmedImageUrl}
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="cc-planting-date"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Planting Date <span className="text-rose-600">*</span>
                </label>
                <input
                  id="cc-planting-date"
                  type="date"
                  required
                  disabled={submitting}
                  value={plantingDate}
                  onChange={(e) => setPlantingDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="cc-harvest-date"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Expected Harvest Date
                  </label>
                  <input
                    id="cc-harvest-date"
                    type="date"
                    disabled={submitting}
                    value={expectedHarvestDate}
                    onChange={(e) => setExpectedHarvestDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="cc-end-date"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Expected End Date
                  </label>
                  <input
                    id="cc-end-date"
                    type="date"
                    disabled={submitting}
                    value={expectedEndDate}
                    onChange={(e) => setExpectedEndDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="cc-description"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Description{" "}
                  <span className="text-xs font-normal text-slate-400">
                    (optional)
                  </span>
                </label>
                <textarea
                  id="cc-description"
                  rows={2}
                  disabled={submitting}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Nursery source, target plant density, or batch notes..."
                  className={TEXTAREA_CLASS}
                />
              </div>
            </section>

            {/* 1.2 Growing System */}
            <section aria-labelledby="cc-sec-system" className="space-y-3">
              <div className="border-b border-emerald-950/[0.06] pb-2 dark:border-slate-800">
                <h3
                  id="cc-sec-system"
                  className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-400"
                >
                  1.2 Growing System
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Selected system applies specifically to this crop cycle.
                </p>
              </div>

              <div
                role="radiogroup"
                aria-label="Growing system selection"
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
              >
                {GROWING_SYSTEM_OPTIONS.map((option) => {
                  const selected = growingSystem === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={submitting}
                      onClick={() => setGrowingSystem(option.value)}
                      className={`flex min-h-[64px] flex-col justify-between rounded-xl border p-3 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                        selected
                          ? "border-emerald-600 bg-emerald-50/80 ring-1 ring-emerald-600 dark:border-emerald-500 dark:bg-emerald-950/50 dark:ring-emerald-500"
                          : "border-slate-200 bg-white hover:border-emerald-300 hover:bg-[#F8FAF9] dark:border-slate-700 dark:bg-slate-800/70 dark:hover:border-slate-600"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {option.label}
                        </span>
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                            selected
                              ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500"
                              : "border-slate-300 dark:border-slate-600"
                          }`}
                          aria-hidden="true"
                        >
                          {selected ? <Check className="h-2.5 w-2.5" /> : null}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {option.description}
                      </p>
                    </button>
                  );
                })}
              </div>

              {growingSystem === "OTHER" ? (
                <div>
                  <label
                    htmlFor="cc-other-system"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Other Growing System Name{" "}
                    <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="cc-other-system"
                    type="text"
                    required
                    disabled={submitting}
                    value={otherGrowingSystem}
                    onChange={(e) => setOtherGrowingSystem(e.target.value)}
                    placeholder="e.g., Aeroponic Mist Towers"
                    className={INPUT_CLASS}
                  />
                </div>
              ) : null}
            </section>

            {/* 1.3 Infrastructure & Facilities */}
            <section aria-labelledby="cc-sec-facilities" className="space-y-3">
              <div className="flex items-center justify-between border-b border-emerald-950/[0.06] pb-2 dark:border-slate-800">
                <div>
                  <h3
                    id="cc-sec-facilities"
                    className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-400"
                  >
                    1.3 Infrastructure &amp; Facilities
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Select equipment and sensors active for this crop cycle.
                  </p>
                </div>
                <span className="inline-flex shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                  {selectedFacilityCount} selected
                </span>
              </div>

              <div className="space-y-2">
                {FACILITY_OPTIONS.map((option) => {
                  const state = facilities[option.value];
                  const checkboxId = `cc-facility-${option.value}`;
                  return (
                    <div
                      key={option.value}
                      className={`rounded-xl border transition-colors ${
                        state.checked
                          ? "border-emerald-500/70 bg-emerald-50/50 dark:border-emerald-700 dark:bg-emerald-950/30"
                          : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/60"
                      }`}
                    >
                      <label
                        htmlFor={checkboxId}
                        className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <input
                            id={checkboxId}
                            type="checkbox"
                            disabled={submitting}
                            checked={state.checked}
                            onChange={() => toggleFacility(option.value)}
                            className="h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600 dark:bg-slate-800"
                          />
                          <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                            {option.label}
                          </span>
                        </div>
                        <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                          {option.category}
                        </span>
                      </label>

                      {state.checked ? (
                        <div className="space-y-2 border-t border-emerald-950/[0.06] px-3.5 pt-2.5 pb-3 dark:border-slate-700/70">
                          {option.value === "OTHER" ? (
                            <input
                              type="text"
                              disabled={submitting}
                              value={state.customName}
                              onChange={(e) =>
                                updateFacilityField(
                                  option.value,
                                  "customName",
                                  e.target.value
                                )
                              }
                              placeholder="Custom facility label (e.g., Rainwater Tank)"
                              className={INPUT_CLASS}
                            />
                          ) : null}
                          <input
                            type="text"
                            disabled={submitting}
                            value={state.notes}
                            onChange={(e) =>
                              updateFacilityField(
                                option.value,
                                "notes",
                                e.target.value
                              )
                            }
                            placeholder="Optional configuration note (e.g., 2,000L, Zone A)..."
                            className={INPUT_CLASS}
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 flex flex-col-reverse gap-2.5 border-t border-emerald-950/[0.08] bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:flex-row sm:justify-end sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Starting Cycle...</span>
                </>
              ) : (
                <span>Start Crop Cycle</span>
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function StartCropCycleDrawer({
  open,
  greenhouse,
  onClose,
  onCreated,
}: StartCropCycleDrawerProps) {
  if (!open) {
    return null;
  }

  return (
    <StartCropCycleDrawerInner
      key={greenhouse.id}
      greenhouse={greenhouse}
      onClose={onClose}
      onCreated={onCreated}
    />
  );
}
