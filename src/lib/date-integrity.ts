/**
 * Shared chronological date integrity utilities (`YYYY-MM-DD` calendar comparisons).
 */

export function toCalendarDateKey(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
}

export function getEarliestDateKey(
  dates: readonly (Date | string | null | undefined)[]
): string | null {
  let earliest: string | null = null;
  for (const item of dates) {
    if (!item) continue;
    const key = toCalendarDateKey(item);
    if (!key) continue;
    if (earliest === null || key < earliest) {
      earliest = key;
    }
  }
  return earliest;
}

export function validateSaleDateOrder(params: {
  saleDate: Date | string;
  harvestDate: Date | string;
  plantingDate?: Date | string | null;
}): string | null {
  const saleKey = toCalendarDateKey(params.saleDate);
  const harvestKey = toCalendarDateKey(params.harvestDate);
  const plantingKey = params.plantingDate
    ? toCalendarDateKey(params.plantingDate)
    : null;

  if (!saleKey || !harvestKey) {
    return null;
  }

  if (saleKey < harvestKey) {
    return `Sale date (${saleKey}) cannot be earlier than the selected harvest batch date (${harvestKey}).`;
  }

  if (plantingKey && saleKey < plantingKey) {
    return `Sale date (${saleKey}) cannot be earlier than the crop cycle planting date (${plantingKey}).`;
  }

  return null;
}

export function validateDisposalDateOrder(params: {
  disposalDate: Date | string;
  harvestDate: Date | string;
  plantingDate?: Date | string | null;
}): string | null {
  const disposalKey = toCalendarDateKey(params.disposalDate);
  const harvestKey = toCalendarDateKey(params.harvestDate);
  const plantingKey = params.plantingDate
    ? toCalendarDateKey(params.plantingDate)
    : null;

  if (!disposalKey || !harvestKey) {
    return null;
  }

  if (disposalKey < harvestKey) {
    return `Disposal date (${disposalKey}) cannot be earlier than the harvest date (${harvestKey}).`;
  }

  if (plantingKey && disposalKey < plantingKey) {
    return `Disposal date (${disposalKey}) cannot be earlier than the crop cycle planting date (${plantingKey}).`;
  }

  return null;
}

export function validateHarvestDateOrder(params: {
  harvestDate: Date | string;
  plantingDate?: Date | string | null;
  linkedEventDates?: readonly (Date | string | null | undefined)[];
}): string | null {
  const harvestKey = toCalendarDateKey(params.harvestDate);
  const plantingKey = params.plantingDate
    ? toCalendarDateKey(params.plantingDate)
    : null;

  if (!harvestKey) {
    return null;
  }

  if (plantingKey && harvestKey < plantingKey) {
    return `Harvest date (${harvestKey}) cannot be earlier than the crop cycle planting date (${plantingKey}).`;
  }

  if (params.linkedEventDates && params.linkedEventDates.length > 0) {
    const earliestEvent = getEarliestDateKey(params.linkedEventDates);
    if (earliestEvent && harvestKey > earliestEvent) {
      return `Harvest date cannot be moved after an existing sale or disposal date (${earliestEvent}).`;
    }
  }

  return null;
}
