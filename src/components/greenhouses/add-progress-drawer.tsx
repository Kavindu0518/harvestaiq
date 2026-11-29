"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import {
  Check,
  ImagePlus,
  Link2,
  Loader2,
  Sprout,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  CROP_STAGE_OPTIONS,
  type CropStage,
  type SerializedCropProgress,
} from "@/lib/crop-progress-constants";

interface AddProgressDrawerProps {
  open: boolean;
  cycleId: string;
  cycleCode: string;
  cropName: string;
  onClose: () => void;
  onCreated: (record: SerializedCropProgress) => void;
}

interface PendingImage {
  localId: string;
  imageUrl: string;
  caption: string;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function isValidImageInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/uploads/progress/")) return !trimmed.includes("..");
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function AddProgressDrawerInner({
  cycleId,
  cycleCode,
  cropName,
  onClose,
  onCreated,
}: Omit<AddProgressDrawerProps, "open">) {
  const [recordDate, setRecordDate] = useState(getTodayDateString);
  const [cropStage, setCropStage] = useState<CropStage>("VEGETATIVE");
  const [notes, setNotes] = useState("");
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [externalUrl, setExternalUrl] = useState("");
  const [uploadingCount, setUploadingCount] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const handleClose = useCallback(() => {
    if (submitting || uploadingCount > 0) return;
    setDrawerOpen(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 220);
  }, [onClose, submitting, uploadingCount]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rafId = window.requestAnimationFrame(() => {
      setDrawerOpen(true);
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting && uploadingCount === 0) {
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
  }, [handleClose, submitting, uploadingCount]);

  async function uploadFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setErrorMessage(null);
    setUploadingCount((c) => c + files.length);

    for (const file of files) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
        toast.error("Unsupported File", {
          description: `${file.name}: Only JPEG, PNG, and WebP images are supported.`,
        });
        setUploadingCount((c) => Math.max(0, c - 1));
        continue;
      }

      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error("File Too Large", {
          description: `${file.name} exceeds the 5MB maximum size.`,
        });
        setUploadingCount((c) => Math.max(0, c - 1));
        continue;
      }

      try {
        const formData = new FormData();
        formData.append("file", file);

        const response = await fetch("/api/upload/progress-image", {
          method: "POST",
          body: formData,
        });

        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
          imageUrl?: string;
        };

        if (!response.ok || !data.imageUrl) {
          toast.error("Upload Failed", {
            description: data.error || `Failed to upload ${file.name}.`,
          });
        } else {
          const uploadedUrl = data.imageUrl;
          setPendingImages((prev) => [
            ...prev,
            {
              localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              imageUrl: uploadedUrl,
              caption: "",
            },
          ]);
        }
      } catch {
        toast.error("Network Error", {
          description: `Unable to upload ${file.name}.`,
        });
      } finally {
        setUploadingCount((c) => Math.max(0, c - 1));
      }
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    if (submitting) return;
    if (event.dataTransfer.files?.length) {
      void uploadFiles(event.dataTransfer.files);
    }
  }

  function handleAddExternalUrl() {
    const trimmed = externalUrl.trim();
    if (!isValidImageInput(trimmed)) {
      setErrorMessage(
        "Please enter a valid image URL starting with http:// or https://."
      );
      return;
    }

    setErrorMessage(null);
    setPendingImages((prev) => [
      ...prev,
      {
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        imageUrl: trimmed,
        caption: "",
      },
    ]);
    setExternalUrl("");
  }

  function updateCaption(localId: string, caption: string) {
    setPendingImages((prev) =>
      prev.map((item) =>
        item.localId === localId ? { ...item, caption } : item
      )
    );
  }

  function removePendingImage(localId: string) {
    setPendingImages((prev) =>
      prev.filter((item) => item.localId !== localId)
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!recordDate.trim()) {
      setErrorMessage("Record date is required.");
      return;
    }

    if (uploadingCount > 0) {
      setErrorMessage("Please wait for all selected images to finish uploading.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/crop-cycles/${cycleId}/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordDate: recordDate.trim(),
          cropStage,
          notes: notes.trim() || null,
          images: pendingImages.map((img) => ({
            imageUrl: img.imageUrl,
            caption: img.caption.trim() || null,
          })),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        record?: SerializedCropProgress;
      };

      if (!response.ok || !data.record) {
        const message = data.error || "Unable to save crop progress record.";
        setErrorMessage(message);
        toast.error("Could Not Save Progress", { description: message });
        return;
      }

      onCreated(data.record);
    } catch {
      const message =
        "Network error occurred while saving the progress record.";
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
      aria-labelledby="add-progress-drawer-title"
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
                Crop Progress Log
              </p>
              <h2
                id="add-progress-drawer-title"
                className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                Add Progress Record
              </h2>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={submitting || uploadingCount > 0}
              aria-label="Close add progress drawer"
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
              <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                {cropName}
              </p>
            </div>
            <span className="inline-flex shrink-0 rounded-md border border-emerald-950/[0.08] bg-white px-2.5 py-1 font-mono text-xs font-semibold text-emerald-800 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-300">
              {cycleCode}
            </span>
          </div>
        </div>

        {/* Form Body + Sticky Footer */}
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

            {/* Record Date */}
            <div>
              <label
                htmlFor="progress-record-date"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Record Date <span className="text-rose-600">*</span>
              </label>
              <input
                id="progress-record-date"
                type="date"
                required
                disabled={submitting}
                value={recordDate}
                onChange={(e) => setRecordDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            {/* Crop Stage (English + Sinhala) */}
            <section aria-labelledby="progress-stage-heading" className="space-y-2.5">
              <div className="border-b border-emerald-950/[0.06] pb-2 dark:border-slate-800">
                <h3
                  id="progress-stage-heading"
                  className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-400"
                >
                  Crop Growth Stage <span className="text-rose-600">*</span>
                </h3>
              </div>

              <div
                role="radiogroup"
                aria-label="Crop growth stage"
                className="grid grid-cols-1 gap-2 sm:grid-cols-2"
              >
                {CROP_STAGE_OPTIONS.map((stage) => {
                  const selected = cropStage === stage.value;
                  return (
                    <button
                      key={stage.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={submitting}
                      onClick={() => setCropStage(stage.value)}
                      className={`flex min-h-[60px] flex-col justify-between rounded-xl border p-3 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                        selected
                          ? "border-emerald-600 bg-emerald-50/80 ring-1 ring-emerald-600 dark:border-emerald-500 dark:bg-emerald-950/50 dark:ring-emerald-500"
                          : "border-slate-200 bg-white hover:border-emerald-300 hover:bg-[#F8FAF9] dark:border-slate-700 dark:bg-slate-800/70 dark:hover:border-slate-600"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {stage.label}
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
                      <p className="mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        {stage.sinhalaLabel}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Notes */}
            <div>
              <label
                htmlFor="progress-notes"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Field Observations &amp; Notes{" "}
                <span className="text-xs font-normal text-slate-400">
                  (optional)
                </span>
              </label>
              <textarea
                id="progress-notes"
                rows={3}
                disabled={submitting}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Plant height, foliage vigor, flowering density, pest/disease observations..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm"
              />
            </div>

            {/* Multi-Photo Uploader */}
            <section aria-labelledby="progress-photos-heading" className="space-y-3">
              <div className="flex items-center justify-between border-b border-emerald-950/[0.06] pb-2 dark:border-slate-800">
                <h3
                  id="progress-photos-heading"
                  className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-400"
                >
                  Progress Photos
                </h3>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {pendingImages.length} attached
                </span>
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`rounded-2xl border-2 border-dashed p-4 text-center transition-colors ${
                  dragActive
                    ? "border-emerald-500 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-950/40"
                    : "border-slate-300 bg-[#F8FAF9] dark:border-slate-700 dark:bg-slate-800/50"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={submitting}
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      void uploadFiles(e.target.files);
                      e.target.value = "";
                    }
                  }}
                  className="sr-only"
                />

                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  {uploadingCount > 0 ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>

                <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {uploadingCount > 0
                    ? `Uploading ${uploadingCount} photo(s)...`
                    : "Drag & drop crop photos here, or select files"}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  JPEG, PNG, or WebP up to 5MB each
                </p>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-950/[0.1] bg-white px-4 py-2 text-xs font-semibold text-emerald-800 shadow-2xs transition-colors hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  <span>Select Photos</span>
                </button>
              </div>

              {/* Paste External URL */}
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex flex-1 items-center">
                  <Link2
                    className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400 dark:text-slate-500"
                    aria-hidden="true"
                  />
                  <input
                    type="url"
                    disabled={submitting}
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="Or paste external image URL (https://...)"
                    className={`${INPUT_CLASS} pl-9`}
                  />
                </div>
                <button
                  type="button"
                  disabled={submitting || !externalUrl.trim()}
                  onClick={handleAddExternalUrl}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                >
                  + Add URL
                </button>
              </div>

              {/* Preview Grid */}
              {pendingImages.length > 0 ? (
                <div className="space-y-2.5">
                  {pendingImages.map((img) => (
                    <div
                      key={img.localId}
                      className="flex items-start gap-3 rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-2.5 dark:border-slate-800 dark:bg-slate-800/60"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.imageUrl}
                        alt={img.caption || "Crop progress preview"}
                        className="h-16 w-16 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <input
                          type="text"
                          disabled={submitting}
                          value={img.caption}
                          onChange={(e) =>
                            updateCaption(img.localId, e.target.value)
                          }
                          placeholder="Optional caption (e.g., Canopy Row 2)"
                          className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <p className="truncate text-[10px] text-slate-400 dark:text-slate-500">
                          {img.imageUrl}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => removePendingImage(img.localId)}
                        aria-label="Remove attached photo"
                        className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 flex flex-col-reverse gap-2.5 border-t border-emerald-950/[0.08] bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:flex-row sm:justify-end sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting || uploadingCount > 0}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingCount > 0}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Saving Record...</span>
                </>
              ) : (
                <span>Save Progress Record</span>
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function AddProgressDrawer({
  open,
  cycleId,
  cycleCode,
  cropName,
  onClose,
  onCreated,
}: AddProgressDrawerProps) {
  if (!open) {
    return null;
  }

  return (
    <AddProgressDrawerInner
      key={cycleId}
      cycleId={cycleId}
      cycleCode={cycleCode}
      cropName={cropName}
      onClose={onClose}
      onCreated={onCreated}
    />
  );
}
