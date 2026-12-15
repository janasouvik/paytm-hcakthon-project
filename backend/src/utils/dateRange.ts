export type DatePreset = 'today' | '7d' | '30d' | '90d' | 'custom';

export interface ResolvedDateRange {
  preset: DatePreset;
  startDate: Date;
  endDate: Date;
  previousStartDate: Date;
  previousEndDate: Date;
  days: number;
}

export function resolveDateRange(
  presetInput?: string,
  customStart?: string,
  customEnd?: string,
  referenceNow: Date = new Date()
): ResolvedDateRange {
  const preset: DatePreset =
    presetInput === 'today' ||
    presetInput === '7d' ||
    presetInput === '30d' ||
    presetInput === '90d' ||
    presetInput === 'custom'
      ? presetInput
      : '30d';

  const endDate = new Date(referenceNow);
  endDate.setHours(23, 59, 59, 999);

  let startDate = new Date(endDate);

  if (preset === 'custom' && customStart && customEnd) {
    const parsedStart = new Date(customStart);
    const parsedEnd = new Date(customEnd);
    if (!Number.isNaN(parsedStart.getTime()) && !Number.isNaN(parsedEnd.getTime())) {
      parsedStart.setHours(0, 0, 0, 0);
      parsedEnd.setHours(23, 59, 59, 999);
      const spanMs = Math.max(24 * 60 * 60 * 1000, parsedEnd.getTime() - parsedStart.getTime());
      const previousEndDate = new Date(parsedStart.getTime() - 1);
      const previousStartDate = new Date(previousEndDate.getTime() - spanMs);
      return {
        preset: 'custom',
        startDate: parsedStart,
        endDate: parsedEnd,
        previousStartDate,
        previousEndDate,
        days: Math.max(1, Math.round(spanMs / (24 * 60 * 60 * 1000))),
      };
    }
  }

  let days = 30;
  if (preset === 'today') {
    days = 1;
    startDate.setHours(0, 0, 0, 0);
  } else if (preset === '7d') {
    days = 7;
    startDate = new Date(endDate.getTime() - 6 * 24 * 60 * 60 * 1000);
    startDate.setHours(0, 0, 0, 0);
  } else if (preset === '90d') {
    days = 90;
    startDate = new Date(endDate.getTime() - 89 * 24 * 60 * 60 * 1000);
    startDate.setHours(0, 0, 0, 0);
  } else {
    days = 30;
    startDate = new Date(endDate.getTime() - 29 * 24 * 60 * 60 * 1000);
    startDate.setHours(0, 0, 0, 0);
  }

  const spanMs = endDate.getTime() - startDate.getTime();
  const previousEndDate = new Date(startDate.getTime() - 1);
  const previousStartDate = new Date(previousEndDate.getTime() - spanMs);

  return {
    preset,
    startDate,
    endDate,
    previousStartDate,
    previousEndDate,
    days,
  };
}
