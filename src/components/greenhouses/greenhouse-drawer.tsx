"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Calculator, Loader2, Sprout, X } from "lucide-react";
import { toast } from "sonner";
import type {
  AreaUnit,
  GreenhouseStatus,
  GreenhouseType,
  SerializedGreenhouse,
} from "@/lib/greenhouses";
import {
  AREA_NUMBER_FORMATTER,
  AREA_UNIT_OPTIONS,
  COUNTRY_OPTIONS,
  getAreaUnitShortLabel,
  getDistrictsForProvince,
  GREENHOUSE_STATUS_BADGE_CLASSES,
  GREENHOUSE_STATUS_OPTIONS,
  GREENHOUSE_TYPE_OPTIONS,
  SRI_LANKA_PROVINCES,
} from "@/lib/sri-lanka-locations";

interface GreenhouseDrawerProps {
  open: boolean;
  greenhouse: SerializedGreenhouse | null;
  onClose: () => void;
  onSaved: (greenhouse: SerializedGreenhouse, mode: "create" | "edit") => void;
}

const INPUT_CLASS =
  "w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

const TEXTAREA_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm";

function toInputValue(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

function parseOptionalFloat(
  raw: string,
  label: string,
  options?: { min?: number; max?: number; integer?: boolean }
): { value: number | null; error?: string } {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { value: null };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { value: null, error: `${label} must be a valid number.` };
  }
  if (options?.integer && !Number.isInteger(num)) {
    return { value: null, error: `${label} must be a whole number.` };
  }
  if (options?.min !== undefined && num < options.min) {
    return { value: null, error: `${label} must be at least ${options.min}.` };
  }
  if (options?.max !== undefined && num > options.max) {
    return { value: null, error: `${label} must be at most ${options.max}.` };
  }
  return { value: num };
}

function GreenhouseDrawerInner({
  greenhouse,
  onClose,
  onSaved,
}: {
  greenhouse: SerializedGreenhouse | null;
  onClose: () => void;
  onSaved: (greenhouse: SerializedGreenhouse, mode: "create" | "edit") => void;
}) {
  const isEdit = Boolean(greenhouse);

  // 01. Basic Information
  const [greenhouseCode, setGreenhouseCode] = useState(
    greenhouse?.greenhouseCode ?? ""
  );
  const [name, setName] = useState(greenhouse?.name ?? "");
  const [description, setDescription] = useState(
    greenhouse?.description ?? ""
  );
  const [greenhouseType, setGreenhouseType] = useState<GreenhouseType>(
    (greenhouse?.greenhouseType as GreenhouseType) ?? "POLYHOUSE"
  );
  const [status, setStatus] = useState<GreenhouseStatus>(
    (greenhouse?.status as GreenhouseStatus) ?? "ACTIVE"
  );

  // 02. Location Details
  const [country, setCountry] = useState(greenhouse?.country ?? "Sri Lanka");
  const [province, setProvince] = useState(greenhouse?.province ?? "");
  const [district, setDistrict] = useState(greenhouse?.district ?? "");
  const [city, setCity] = useState(greenhouse?.city ?? "");
  const [address, setAddress] = useState(greenhouse?.address ?? "");
  const [latitude, setLatitude] = useState(
    toInputValue(greenhouse?.latitude)
  );
  const [longitude, setLongitude] = useState(
    toInputValue(greenhouse?.longitude)
  );

  // 03. Physical Specifications
  const [totalArea, setTotalArea] = useState(
    toInputValue(greenhouse?.totalArea)
  );
  const [areaUnit, setAreaUnit] = useState<AreaUnit>(
    (greenhouse?.areaUnit as AreaUnit) ?? "SQ_FT"
  );
  const [length, setLength] = useState(toInputValue(greenhouse?.length));
  const [width, setWidth] = useState(toInputValue(greenhouse?.width));
  const [growingArea, setGrowingArea] = useState(
    toInputValue(greenhouse?.growingArea)
  );
  const [totalAreaManual, setTotalAreaManual] = useState(
    () =>
      greenhouse?.totalArea !== null && greenhouse?.totalArea !== undefined
  );
  const [growingAreaManual, setGrowingAreaManual] = useState(
    () =>
      greenhouse?.growingArea !== null && greenhouse?.growingArea !== undefined
  );
  const [sectionCount, setSectionCount] = useState(
    toInputValue(greenhouse?.sectionCount)
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const isSriLanka = country === "Sri Lanka";

  const availableCountries = useMemo(() => {
    if (COUNTRY_OPTIONS.includes(country as (typeof COUNTRY_OPTIONS)[number])) {
      return COUNTRY_OPTIONS;
    }
    return [country, ...COUNTRY_OPTIONS];
  }, [country]);

  const availableDistricts = useMemo(
    () => getDistrictsForProvince(province),
    [province]
  );

  const canAutoCalculateArea = useMemo(() => {
    const l = Number(length.trim());
    const w = Number(width.trim());
    return (
      length.trim().length > 0 &&
      width.trim().length > 0 &&
      Number.isFinite(l) &&
      Number.isFinite(w) &&
      l > 0 &&
      w > 0
    );
  }, [length, width]);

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

  function handleCountryChange(nextCountry: string) {
    setCountry(nextCountry);
    if (nextCountry === "Sri Lanka") {
      if (
        province &&
        !SRI_LANKA_PROVINCES.includes(
          province as (typeof SRI_LANKA_PROVINCES)[number]
        )
      ) {
        setProvince("");
        setDistrict("");
      } else if (province) {
        const validDistricts = getDistrictsForProvince(province);
        if (district && !validDistricts.includes(district)) {
          setDistrict("");
        }
      }
    }
  }

  function handleProvinceChange(nextProvince: string) {
    setProvince(nextProvince);
    if (isSriLanka) {
      const validDistricts = getDistrictsForProvince(nextProvince);
      if (district && !validDistricts.includes(district)) {
        setDistrict("");
      }
    }
  }

  function handleDimensionChange(nextLength: string, nextWidth: string) {
    setLength(nextLength);
    setWidth(nextWidth);

    const l = Number(nextLength.trim());
    const w = Number(nextWidth.trim());
    const valid =
      nextLength.trim().length > 0 &&
      nextWidth.trim().length > 0 &&
      Number.isFinite(l) &&
      Number.isFinite(w) &&
      l > 0 &&
      w > 0;

    if (valid && areaUnit === "SQ_FT") {
      const computedStr = String(Number((l * w).toFixed(2)));
      if (!totalAreaManual) {
        setTotalArea(computedStr);
      }
      if (!growingAreaManual) {
        setGrowingArea(computedStr);
      }
    }
  }

  function handleAutoCalculateTotalArea() {
    if (!canAutoCalculateArea) return;
    const computed = Number(length.trim()) * Number(width.trim());
    const formatted = String(Number(computed.toFixed(2)));
    setTotalArea(formatted);
    setTotalAreaManual(false);
    if (!growingAreaManual) {
      setGrowingArea(formatted);
    }
  }

  function handleAutoCalculateGrowingArea() {
    if (!canAutoCalculateArea) return;
    const computed = Number(length.trim()) * Number(width.trim());
    setGrowingArea(String(Number(computed.toFixed(2))));
    setGrowingAreaManual(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const normalizedCode = greenhouseCode.trim().toUpperCase();
    if (normalizedCode.length < 2) {
      setErrorMessage(
        "Greenhouse code is required (at least 2 characters, e.g., GH-01)."
      );
      return;
    }

    if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(normalizedCode)) {
      setErrorMessage(
        "Greenhouse code must start with a letter or number and use only A-Z, 0-9, hyphens, or underscores."
      );
      return;
    }

    if (name.trim().length < 2) {
      setErrorMessage("Greenhouse name must be at least 2 characters.");
      return;
    }

    if (country.trim().length < 2) {
      setErrorMessage("Country is required.");
      return;
    }

    const latParsed = parseOptionalFloat(latitude, "Latitude", {
      min: -90,
      max: 90,
    });
    if (latParsed.error) {
      setErrorMessage(latParsed.error);
      return;
    }

    const lngParsed = parseOptionalFloat(longitude, "Longitude", {
      min: -180,
      max: 180,
    });
    if (lngParsed.error) {
      setErrorMessage(lngParsed.error);
      return;
    }

    const totalAreaParsed = parseOptionalFloat(
      totalArea,
      `Total area (${getAreaUnitShortLabel(areaUnit)})`,
      { min: 0 }
    );
    if (totalAreaParsed.error) {
      setErrorMessage(totalAreaParsed.error);
      return;
    }

    const lengthParsed = parseOptionalFloat(length, "Length (ft)", { min: 0 });
    if (lengthParsed.error) {
      setErrorMessage(lengthParsed.error);
      return;
    }

    const widthParsed = parseOptionalFloat(width, "Width (ft)", { min: 0 });
    if (widthParsed.error) {
      setErrorMessage(widthParsed.error);
      return;
    }

    const growingAreaParsed = parseOptionalFloat(
      growingArea,
      `Growing area (${getAreaUnitShortLabel(areaUnit)})`,
      { min: 0 }
    );
    if (growingAreaParsed.error) {
      setErrorMessage(growingAreaParsed.error);
      return;
    }

    const sectionCountParsed = parseOptionalFloat(
      sectionCount,
      "Number of sections",
      { min: 0, integer: true }
    );
    if (sectionCountParsed.error) {
      setErrorMessage(sectionCountParsed.error);
      return;
    }

    const payload = {
      greenhouseCode: normalizedCode,
      name: name.trim(),
      description: description.trim() || null,
      greenhouseType,
      status,
      country: country.trim(),
      province: province.trim() || null,
      district: district.trim() || null,
      city: city.trim() || null,
      address: address.trim() || null,
      latitude: latParsed.value,
      longitude: lngParsed.value,
      totalArea: totalAreaParsed.value,
      areaUnit,
      length: lengthParsed.value,
      width: widthParsed.value,
      growingArea: growingAreaParsed.value,
      sectionCount: sectionCountParsed.value,
    };

    setSubmitting(true);
    try {
      const endpoint = isEdit
        ? `/api/greenhouses/${greenhouse!.id}`
        : "/api/greenhouses";
      const method = isEdit ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        greenhouse?: SerializedGreenhouse;
      };

      if (!response.ok || !data.greenhouse) {
        const message =
          data.error ||
          (isEdit
            ? "Unable to update greenhouse."
            : "Unable to register greenhouse.");
        setErrorMessage(message);
        toast.error(isEdit ? "Update Failed" : "Registration Failed", {
          description: message,
        });
        return;
      }

      onSaved(data.greenhouse, isEdit ? "edit" : "create");
    } catch {
      const message = "Network error occurred while saving greenhouse details.";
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
      aria-labelledby="greenhouse-drawer-title"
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
                Infrastructure Registry
              </p>
              <h2
                id="greenhouse-drawer-title"
                className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                {isEdit ? "Edit Greenhouse" : "Add New Greenhouse"}
              </h2>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              aria-label="Close greenhouse drawer"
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
                  {name.trim() || "New Greenhouse Structure"}
                </p>
                <span className="mt-0.5 inline-flex rounded-md border border-emerald-950/[0.08] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-300">
                  {greenhouseCode.trim().toUpperCase() || "GH-XX"}
                </span>
              </div>
            </div>

            <span
              className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                GREENHOUSE_STATUS_BADGE_CLASSES[status] ??
                GREENHOUSE_STATUS_BADGE_CLASSES.ACTIVE
              }`}
            >
              {status}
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

            {/* 01. Basic Information */}
            <section aria-labelledby="gh-sec-basic" className="space-y-4">
              <div className="border-b border-emerald-950/[0.06] pb-2 dark:border-slate-800">
                <h3
                  id="gh-sec-basic"
                  className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-400"
                >
                  01. Basic Information
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="gh-code"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Greenhouse Code <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="gh-code"
                    type="text"
                    required
                    disabled={submitting}
                    value={greenhouseCode}
                    onChange={(e) =>
                      setGreenhouseCode(e.target.value.toUpperCase())
                    }
                    placeholder="GH-01"
                    className={`${INPUT_CLASS} font-mono uppercase`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="gh-status"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Status <span className="text-rose-600">*</span>
                  </label>
                  <select
                    id="gh-status"
                    disabled={submitting}
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as GreenhouseStatus)
                    }
                    className={INPUT_CLASS}
                  >
                    {GREENHOUSE_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="gh-name"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Greenhouse Name <span className="text-rose-600">*</span>
                </label>
                <input
                  id="gh-name"
                  type="text"
                  required
                  disabled={submitting}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Main Hydroponic Polyhouse"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="gh-type"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Greenhouse Type <span className="text-rose-600">*</span>
                </label>
                <select
                  id="gh-type"
                  disabled={submitting}
                  value={greenhouseType}
                  onChange={(e) =>
                    setGreenhouseType(e.target.value as GreenhouseType)
                  }
                  className={INPUT_CLASS}
                >
                  {GREENHOUSE_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="gh-description"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Description{" "}
                  <span className="text-xs font-normal text-slate-400">
                    (optional)
                  </span>
                </label>
                <textarea
                  id="gh-description"
                  rows={2}
                  disabled={submitting}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Structure notes, cladding specs, or crop focus..."
                  className={TEXTAREA_CLASS}
                />
              </div>
            </section>

            {/* 02. Location Details */}
            <section aria-labelledby="gh-sec-location" className="space-y-4">
              <div className="border-b border-emerald-950/[0.06] pb-2 dark:border-slate-800">
                <h3
                  id="gh-sec-location"
                  className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-400"
                >
                  02. Location Details
                </h3>
              </div>

              <div>
                <label
                  htmlFor="gh-country"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Country <span className="text-rose-600">*</span>
                </label>
                <select
                  id="gh-country"
                  required
                  disabled={submitting}
                  value={country}
                  onChange={(e) => handleCountryChange(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {availableCountries.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="gh-province"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Province {isSriLanka ? "" : "/ State"}
                  </label>
                  {isSriLanka ? (
                    <select
                      id="gh-province"
                      disabled={submitting}
                      value={province}
                      onChange={(e) => handleProvinceChange(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">Select Province</option>
                      {province &&
                      !SRI_LANKA_PROVINCES.includes(
                        province as (typeof SRI_LANKA_PROVINCES)[number]
                      ) ? (
                        <option value={province}>{province}</option>
                      ) : null}
                      {SRI_LANKA_PROVINCES.map((prov) => (
                        <option key={prov} value={prov}>
                          {prov}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="gh-province"
                      type="text"
                      disabled={submitting}
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      placeholder="Province or state"
                      className={INPUT_CLASS}
                    />
                  )}
                </div>

                <div>
                  <label
                    htmlFor="gh-district"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    District {isSriLanka ? "" : "/ Region"}
                  </label>
                  {isSriLanka ? (
                    <select
                      id="gh-district"
                      disabled={submitting}
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">
                        {province ? "Select District" : "Select District"}
                      </option>
                      {district && !availableDistricts.includes(district) ? (
                        <option value={district}>{district}</option>
                      ) : null}
                      {availableDistricts.map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="gh-district"
                      type="text"
                      disabled={submitting}
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      placeholder="District or county"
                      className={INPUT_CLASS}
                    />
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="gh-city"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  City / Area
                </label>
                <input
                  id="gh-city"
                  type="text"
                  disabled={submitting}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Nuwara Eliya, Dambulla, Kandy"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor="gh-address"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Address
                </label>
                <textarea
                  id="gh-address"
                  rows={2}
                  disabled={submitting}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Farm estate street address or site directions..."
                  className={TEXTAREA_CLASS}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="gh-latitude"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Latitude
                  </label>
                  <input
                    id="gh-latitude"
                    type="number"
                    step="any"
                    disabled={submitting}
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    placeholder="e.g., 6.9497"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="gh-longitude"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Longitude
                  </label>
                  <input
                    id="gh-longitude"
                    type="number"
                    step="any"
                    disabled={submitting}
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    placeholder="e.g., 80.7891"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </section>

            {/* 03. Physical Specifications */}
            <section aria-labelledby="gh-sec-specs" className="space-y-4">
              <div className="border-b border-emerald-950/[0.06] pb-2 dark:border-slate-800">
                <h3
                  id="gh-sec-specs"
                  className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-400"
                >
                  03. Physical Specifications
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="gh-length"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Length (ft)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="gh-length"
                      type="number"
                      step="any"
                      min="0"
                      disabled={submitting}
                      value={length}
                      onChange={(e) =>
                        handleDimensionChange(e.target.value, width)
                      }
                      placeholder="e.g., 100"
                      className={`${INPUT_CLASS} pr-12`}
                    />
                    <span className="pointer-events-none absolute right-2 inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-100 px-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      ft
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="gh-width"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Width (ft)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="gh-width"
                      type="number"
                      step="any"
                      min="0"
                      disabled={submitting}
                      value={width}
                      onChange={(e) =>
                        handleDimensionChange(length, e.target.value)
                      }
                      placeholder="e.g., 30"
                      className={`${INPUT_CLASS} pr-12`}
                    />
                    <span className="pointer-events-none absolute right-2 inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-100 px-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      ft
                    </span>
                  </div>
                </div>
              </div>

              {canAutoCalculateArea ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/75 px-3.5 py-2.5 text-xs dark:border-emerald-800/80 dark:bg-emerald-950/40">
                  <span className="font-medium text-emerald-800 dark:text-emerald-300">
                    Computed Footprint:
                  </span>
                  <span className="font-mono font-bold text-emerald-900 dark:text-emerald-200 tabular-nums">
                    {AREA_NUMBER_FORMATTER.format(Number(length.trim()))} ft ×{" "}
                    {AREA_NUMBER_FORMATTER.format(Number(width.trim()))} ft ={" "}
                    {AREA_NUMBER_FORMATTER.format(
                      Number(
                        (
                          Number(length.trim()) * Number(width.trim())
                        ).toFixed(2)
                      )
                    )}{" "}
                    sq. ft.
                  </span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="gh-total-area"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      Total Area ({getAreaUnitShortLabel(areaUnit)})
                    </label>
                    {canAutoCalculateArea ? (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleAutoCalculateTotalArea}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80 transition-colors hover:bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800 dark:hover:bg-emerald-900 cursor-pointer"
                      >
                        <Calculator className="h-3 w-3" aria-hidden="true" />
                        <span>Auto-calculate</span>
                      </button>
                    ) : null}
                  </div>
                  <input
                    id="gh-total-area"
                    type="number"
                    step="any"
                    min="0"
                    disabled={submitting}
                    value={totalArea}
                    onChange={(e) => {
                      setTotalAreaManual(true);
                      setTotalArea(e.target.value);
                    }}
                    placeholder="e.g., 3000"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="gh-area-unit"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Area Unit
                  </label>
                  <select
                    id="gh-area-unit"
                    disabled={submitting}
                    value={areaUnit}
                    onChange={(e) => setAreaUnit(e.target.value as AreaUnit)}
                    className={INPUT_CLASS}
                  >
                    {AREA_UNIT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="gh-growing-area"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      Total Growing Area ({getAreaUnitShortLabel(areaUnit)})
                    </label>
                    {canAutoCalculateArea ? (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleAutoCalculateGrowingArea}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80 transition-colors hover:bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800 dark:hover:bg-emerald-900 cursor-pointer"
                      >
                        <Calculator className="h-3 w-3" aria-hidden="true" />
                        <span>Match L × W</span>
                      </button>
                    ) : null}
                  </div>
                  <input
                    id="gh-growing-area"
                    type="number"
                    step="any"
                    min="0"
                    disabled={submitting}
                    value={growingArea}
                    onChange={(e) => {
                      setGrowingAreaManual(true);
                      setGrowingArea(e.target.value);
                    }}
                    placeholder="e.g., 3000"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="gh-sections"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Number of Sections
                  </label>
                  <input
                    id="gh-sections"
                    type="number"
                    step="1"
                    min="0"
                    disabled={submitting}
                    value={sectionCount}
                    onChange={(e) => setSectionCount(e.target.value)}
                    placeholder="e.g., 4"
                    className={INPUT_CLASS}
                  />
                </div>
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
                  <span>Saving Greenhouse...</span>
                </>
              ) : (
                <span>Save Greenhouse</span>
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function GreenhouseDrawer({
  open,
  greenhouse,
  onClose,
  onSaved,
}: GreenhouseDrawerProps) {
  if (!open) {
    return null;
  }

  return (
    <GreenhouseDrawerInner
      key={greenhouse?.id ?? "new-greenhouse"}
      greenhouse={greenhouse}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
