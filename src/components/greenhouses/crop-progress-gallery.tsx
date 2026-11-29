"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Link2,
  Loader2,
  Lock,
  Plus,
  Trash2,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Role } from "@prisma/client";
import { formatCycleDate } from "@/lib/crop-cycles-constants";
import {
  CROP_STAGE_OPTIONS,
  getCropStageMeta,
  type CropStage,
  type SerializedCropProgress,
  type SerializedCropProgressImage,
} from "@/lib/crop-progress-constants";
import { AddProgressDrawer } from "./add-progress-drawer";

type StageFilter = "ALL" | CropStage;

interface LightboxPhoto {
  id: string;
  imageUrl: string;
  caption: string | null;
  recordDate: string;
  cropStage: string;
  recordedByName: string;
}

interface CropProgressGalleryProps {
  cycleId: string;
  cycleCode: string;
  cropName: string;
  cycleStatus: string;
  initialRecords: SerializedCropProgress[];
  currentUserId: string;
  currentUserRole: Role;
  onRecordsCountChange?: (count: number) => void;
}

export function CropProgressGallery({
  cycleId,
  cycleCode,
  cropName,
  cycleStatus,
  initialRecords,
  currentUserId,
  currentUserRole,
  onRecordsCountChange,
}: CropProgressGalleryProps) {
  const router = useRouter();
  const isCompleted = cycleStatus === "COMPLETED";

  const [records, setRecords] =
    useState<SerializedCropProgress[]>(initialRecords);
  const [stageFilter, setStageFilter] = useState<StageFilter>("ALL");
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Quick "+ Add Photo" inline state per record
  const [addingPhotoRecordId, setAddingPhotoRecordId] = useState<string | null>(
    null
  );
  const [quickUrl, setQuickUrl] = useState("");
  const [quickCaption, setQuickCaption] = useState("");
  const [busyRecordId, setBusyRecordId] = useState<string | null>(null);
  const [deletingImageId, setDeletingImageId] = useState<string | null>(null);
  const [confirmDeleteRecordId, setConfirmDeleteRecordId] = useState<
    string | null
  >(null);
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);

  // Full-screen Lightbox state
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const filteredRecords = useMemo(() => {
    if (stageFilter === "ALL") return records;
    return records.filter((rec) => rec.cropStage === stageFilter);
  }, [records, stageFilter]);

  const lightboxPhotos = useMemo<LightboxPhoto[]>(() => {
    const items: LightboxPhoto[] = [];
    for (const rec of filteredRecords) {
      for (const img of rec.images) {
        items.push({
          id: img.id,
          imageUrl: img.imageUrl,
          caption: img.caption,
          recordDate: rec.recordDate,
          cropStage: rec.cropStage,
          recordedByName: rec.recordedByName,
        });
      }
    }
    return items;
  }, [filteredRecords]);

  useEffect(() => {
    if (lightboxIndex === null) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setLightboxIndex(null);
      } else if (event.key === "ArrowLeft") {
        setLightboxIndex((prev) =>
          prev === null || lightboxPhotos.length === 0
            ? null
            : (prev - 1 + lightboxPhotos.length) % lightboxPhotos.length
        );
      } else if (event.key === "ArrowRight") {
        setLightboxIndex((prev) =>
          prev === null || lightboxPhotos.length === 0
            ? null
            : (prev + 1) % lightboxPhotos.length
        );
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxIndex, lightboxPhotos.length]);

  useEffect(() => {
    onRecordsCountChange?.(records.length);
  }, [records.length, onRecordsCountChange]);

  function canModifyRecord(record: SerializedCropProgress): boolean {
    if (isCompleted) return false;
    return (
      currentUserRole === "OWNER_ADMIN" ||
      currentUserRole === "FARM_MANAGER" ||
      record.recordedById === currentUserId
    );
  }

  function handleRecordCreated(created: SerializedCropProgress) {
    setRecords((prev) =>
      [created, ...prev].sort(
        (a, b) =>
          new Date(b.recordDate).getTime() - new Date(a.recordDate).getTime()
      )
    );
    setDrawerOpen(false);
    toast.success("Progress Record Added", {
      description: `${getCropStageMeta(created.cropStage).label} logged for ${formatCycleDate(created.recordDate)}.`,
    });
    router.refresh();
  }

  async function attachImagesToRecord(
    progressId: string,
    images: { imageUrl: string; caption?: string | null }[]
  ) {
    setBusyRecordId(progressId);
    try {
      const response = await fetch(`/api/crop-progress/${progressId}/images`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        images?: SerializedCropProgressImage[];
      };

      if (!response.ok || !data.images) {
        toast.error("Could Not Attach Photo", {
          description: data.error || "Unable to add image to progress record.",
        });
        return;
      }

      const added = data.images;
      setRecords((prev) =>
        prev.map((rec) =>
          rec.id === progressId
            ? { ...rec, images: [...rec.images, ...added] }
            : rec
        )
      );
      setQuickUrl("");
      setQuickCaption("");
      setAddingPhotoRecordId(null);
      toast.success("Photo Attached", {
        description: `Added ${added.length} photo(s) to timeline entry.`,
      });
      router.refresh();
    } catch {
      toast.error("Network Error", {
        description: "Unable to attach photo right now.",
      });
    } finally {
      setBusyRecordId(null);
    }
  }

  async function handleQuickFilesUpload(progressId: string, files: FileList) {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    setBusyRecordId(progressId);
    const uploaded: { imageUrl: string; caption?: string | null }[] = [];

    try {
      for (const file of fileArray) {
        const formData = new FormData();
        formData.append("file", file);

        const uploadRes = await fetch("/api/upload/progress-image", {
          method: "POST",
          body: formData,
        });
        const uploadData = (await uploadRes.json().catch(() => ({}))) as {
          error?: string;
          imageUrl?: string;
        };

        if (!uploadRes.ok || !uploadData.imageUrl) {
          toast.error("Upload Failed", {
            description: uploadData.error || `Failed to upload ${file.name}.`,
          });
        } else {
          uploaded.push({
            imageUrl: uploadData.imageUrl,
            caption: quickCaption.trim() || null,
          });
        }
      }

      if (uploaded.length > 0) {
        await attachImagesToRecord(progressId, uploaded);
      }
    } finally {
      setBusyRecordId(null);
    }
  }

  async function handleQuickUrlSubmit(progressId: string) {
    const trimmed = quickUrl.trim();
    if (!trimmed) return;
    await attachImagesToRecord(progressId, [
      { imageUrl: trimmed, caption: quickCaption.trim() || null },
    ]);
  }

  async function handleDeleteImage(progressId: string, imageId: string) {
    setDeletingImageId(imageId);
    try {
      const response = await fetch(`/api/crop-progress/images/${imageId}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        toast.error("Delete Failed", {
          description: data.error || "Unable to delete photo.",
        });
        return;
      }

      setRecords((prev) =>
        prev.map((rec) =>
          rec.id === progressId
            ? {
                ...rec,
                images: rec.images.filter((img) => img.id !== imageId),
              }
            : rec
        )
      );
      toast.success("Photo Removed");
      router.refresh();
    } catch {
      toast.error("Network Error", {
        description: "Unable to delete photo right now.",
      });
    } finally {
      setDeletingImageId(null);
    }
  }

  async function handleDeleteRecord(progressId: string) {
    setBusyRecordId(progressId);
    try {
      const response = await fetch(`/api/crop-progress/${progressId}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        toast.error("Delete Failed", {
          description: data.error || "Unable to delete progress record.",
        });
        return;
      }

      setRecords((prev) => prev.filter((rec) => rec.id !== progressId));
      setConfirmDeleteRecordId(null);
      toast.success("Progress Record Deleted");
      router.refresh();
    } catch {
      toast.error("Network Error", {
        description: "Unable to delete progress record.",
      });
    } finally {
      setBusyRecordId(null);
    }
  }

  function openLightboxByImageId(imageId: string) {
    const idx = lightboxPhotos.findIndex((item) => item.id === imageId);
    if (idx >= 0) {
      setLightboxIndex(idx);
    }
  }

  const activeLightboxPhoto =
    lightboxIndex !== null && lightboxPhotos[lightboxIndex]
      ? lightboxPhotos[lightboxIndex]
      : null;

  return (
    <div className="space-y-4">
      {/* Stage Filter Bar + CTA */}
      <section className="rounded-2xl border border-white/70 bg-white/85 p-3.5 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filter progress records by crop stage"
            className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pb-0"
          >
            <button
              type="button"
              onClick={() => setStageFilter("ALL")}
              aria-pressed={stageFilter === "ALL"}
              className={`inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                stageFilter === "ALL"
                  ? "border-emerald-600 bg-emerald-600 text-white shadow-2xs"
                  : "border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-600 hover:bg-emerald-50/70 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              All Stages
            </button>
            {CROP_STAGE_OPTIONS.map((stage) => {
              const selected = stageFilter === stage.value;
              return (
                <button
                  key={stage.value}
                  type="button"
                  onClick={() => setStageFilter(stage.value)}
                  aria-pressed={selected}
                  className={`inline-flex min-h-[36px] shrink-0 whitespace-nowrap items-center rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    selected
                      ? "border-emerald-600 bg-emerald-600 text-white shadow-2xs"
                      : "border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-600 hover:bg-emerald-50/70 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  {stage.stepLabel}
                </button>
              );
            })}
          </div>

          <div className="shrink-0">
            {isCompleted ? (
              <span className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Completed Cycle (Read-Only)</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer sm:w-auto"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Add Progress Record</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Chronological Timeline */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-2xl border border-white/70 bg-white/85 p-8 text-center shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800">
            <Camera className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
            {records.length === 0
              ? "No progress records yet"
              : "No records match this stage filter"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {records.length === 0
              ? `Start logging visual growth checkpoints, crop stage updates, and field photos for ${cycleCode}.`
              : "Switch back to All Stages or log a new progress record for this stage."}
          </p>
          {!isCompleted && records.length === 0 ? (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add First Progress Record</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredRecords.map((record) => {
            const stageMeta = getCropStageMeta(record.cropStage);
            const modifiable = canModifyRecord(record);
            const isAddingHere = addingPhotoRecordId === record.id;
            const isBusy = busyRecordId === record.id;

            return (
              <article
                key={record.id}
                className="rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none sm:p-5"
              >
                {/* Timeline Header */}
                <div className="flex flex-col gap-3 border-b border-emerald-950/[0.06] pb-3 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-950/[0.08] bg-[#F8FAF9] px-2.5 py-1 text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                      <Calendar
                        className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      {formatCycleDate(record.recordDate)}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold ${stageMeta.badgeClass}`}
                    >
                      <span>{stageMeta.label}</span>
                      {stageMeta.sinhalaLabel ? (
                        <span className="opacity-75">
                          ({stageMeta.sinhalaLabel})
                        </span>
                      ) : null}
                    </span>

                    <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                      <User className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{record.recordedByName}</span>
                    </span>
                  </div>

                  {modifiable ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setAddingPhotoRecordId(
                            isAddingHere ? null : record.id
                          );
                          setQuickUrl("");
                          setQuickCaption("");
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] px-3 py-1.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-300 dark:hover:bg-emerald-950/60 cursor-pointer"
                      >
                        <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isAddingHere ? "Close" : "+ Add Photo"}</span>
                      </button>

                      {confirmDeleteRecordId === record.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteRecord(record.id)}
                            className="inline-flex min-h-[38px] items-center rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer disabled:opacity-60"
                          >
                            {isBusy ? "Deleting..." : "Confirm Delete"}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteRecordId(null)}
                            className="inline-flex min-h-[38px] items-center rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteRecordId(record.id)}
                          aria-label="Delete progress record"
                          className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-transparent text-slate-400 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:hover:border-rose-900 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>

                {/* Notes */}
                {record.notes ? (
                  <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    {record.notes}
                  </p>
                ) : null}

                {/* Inline Quick Add Photo Panel */}
                {isAddingHere && modifiable ? (
                  <div className="mt-3 space-y-2.5 rounded-xl border border-emerald-200/80 bg-[#F8FAF9] p-3 dark:border-emerald-800/80 dark:bg-slate-800/70">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        type="text"
                        disabled={isBusy}
                        value={quickCaption}
                        onChange={(e) => setQuickCaption(e.target.value)}
                        placeholder="Optional caption for added photo(s)"
                        className="w-full min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <input
                        ref={quickFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={(e) => {
                          if (e.target.files?.length) {
                            void handleQuickFilesUpload(
                              record.id,
                              e.target.files
                            );
                            e.target.value = "";
                          }
                        }}
                        className="sr-only"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => quickFileInputRef.current?.click()}
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2
                            className="h-4 w-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <ImagePlus className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>Upload File(s)</span>
                      </button>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="relative flex flex-1 items-center">
                        <Link2
                          className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          type="url"
                          disabled={isBusy}
                          value={quickUrl}
                          onChange={(e) => setQuickUrl(e.target.value)}
                          placeholder="Or paste image URL (https://...)"
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isBusy || !quickUrl.trim()}
                        onClick={() => void handleQuickUrlSubmit(record.id)}
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                      >
                        Attach URL
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Thumbnail Grid */}
                {record.images.length > 0 ? (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                    {record.images.map((image) => (
                      <div
                        key={image.id}
                        className="group relative overflow-hidden rounded-xl border border-emerald-950/[0.08] bg-slate-100 dark:border-slate-800 dark:bg-slate-800"
                      >
                        <button
                          type="button"
                          onClick={() => openLightboxByImageId(image.id)}
                          className="block w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={image.imageUrl}
                            alt={
                              image.caption ||
                              `${cropName} — ${stageMeta.label}`
                            }
                            className="aspect-[4/3] w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        </button>

                        {image.caption ? (
                          <div className="border-t border-emerald-950/[0.06] bg-white/95 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/95">
                            <p className="truncate text-[11px] font-medium text-slate-700 dark:text-slate-200">
                              {image.caption}
                            </p>
                          </div>
                        ) : null}

                        {modifiable ? (
                          <button
                            type="button"
                            disabled={deletingImageId === image.id}
                            onClick={() =>
                              void handleDeleteImage(record.id, image.id)
                            }
                            aria-label="Delete photo"
                            className="absolute top-2 right-2 flex h-9 w-9 items-center justify-center rounded-lg bg-slate-950/70 text-white opacity-95 shadow-sm backdrop-blur-xs transition-colors hover:bg-rose-600 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 cursor-pointer disabled:opacity-50"
                          >
                            {deletingImageId === image.id ? (
                              <Loader2
                                className="h-4 w-4 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs italic text-slate-400 dark:text-slate-500">
                    No photos attached to this entry.
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Full-Screen Lightbox Viewer */}
      {activeLightboxPhoto && lightboxIndex !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Crop progress photo viewer"
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 text-white backdrop-blur-sm"
        >
          {/* Top Metadata Bar */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 flex-wrap items-center gap-2.5">
              <span className="text-sm font-bold text-white">
                {formatCycleDate(activeLightboxPhoto.recordDate)}
              </span>
              <span
                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  getCropStageMeta(activeLightboxPhoto.cropStage).badgeClass
                }`}
              >
                {getCropStageMeta(activeLightboxPhoto.cropStage).label}
              </span>
              <span className="text-xs text-slate-300">
                Recorded by {activeLightboxPhoto.recordedByName}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Close lightbox viewer"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/20 cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Image Stage */}
          <div
            className="relative flex min-h-0 flex-1 items-center justify-center p-4 sm:p-8"
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightboxIndex(null);
            }}
          >
            {lightboxPhotos.length > 1 ? (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex(
                    (lightboxIndex - 1 + lightboxPhotos.length) %
                      lightboxPhotos.length
                  )
                }
                aria-label="Previous photo"
                className="absolute left-3 z-10 flex h-[44px] w-[44px] items-center justify-center rounded-full bg-slate-900/75 text-white ring-1 ring-white/20 transition-colors hover:bg-slate-800 sm:left-6 cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : null}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeLightboxPhoto.imageUrl}
              alt={
                activeLightboxPhoto.caption ||
                `${cropName} — ${formatCycleDate(activeLightboxPhoto.recordDate)}`
              }
              className="max-h-[75vh] max-w-full rounded-xl object-contain shadow-2xl"
            />

            {lightboxPhotos.length > 1 ? (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((lightboxIndex + 1) % lightboxPhotos.length)
                }
                aria-label="Next photo"
                className="absolute right-3 z-10 flex h-[44px] w-[44px] items-center justify-center rounded-full bg-slate-900/75 text-white ring-1 ring-white/20 transition-colors hover:bg-slate-800 sm:right-6 cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {/* Caption & Counter */}
          <div className="shrink-0 border-t border-white/10 px-4 py-3 text-center sm:px-6">
            {activeLightboxPhoto.caption ? (
              <p className="text-sm font-medium text-white">
                {activeLightboxPhoto.caption}
              </p>
            ) : null}
            <p className="mt-0.5 text-xs text-slate-400">
              Photo {lightboxIndex + 1} of {lightboxPhotos.length} •{" "}
              {formatCycleDate(activeLightboxPhoto.recordDate)}
            </p>
          </div>
        </div>
      ) : null}

      <AddProgressDrawer
        open={drawerOpen}
        cycleId={cycleId}
        cycleCode={cycleCode}
        cropName={cropName}
        onClose={() => setDrawerOpen(false)}
        onCreated={handleRecordCreated}
      />
    </div>
  );
}
