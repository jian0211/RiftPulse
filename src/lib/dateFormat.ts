const KST_TIMEZONE = 'Asia/Seoul';

function getKstParts(input: number | string | Date): {
  month: string;
  day: string;
  hour: string;
  minute: string;
} | null {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: KST_TIMEZONE,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const pick = (type: string) =>
    parts.find((p) => p.type === type)?.value || '00';

  const rawHour = pick('hour');
  return {
    month: pick('month'),
    day: pick('day'),
    hour: rawHour === '24' ? '00' : rawHour,
    minute: pick('minute'),
  };
}

/** e.g. "12/09 22:45" in KST */
export function formatKstDateTime(input: number | string | Date): string {
  const p = getKstParts(input);
  if (!p) return '-';
  return `${p.month}/${p.day} ${p.hour}:${p.minute}`;
}

/** e.g. "12/09" in KST */
export function formatKstShortDate(input: number | string | Date): string {
  const p = getKstParts(input);
  if (!p) return '-';
  return `${p.month}/${p.day}`;
}
