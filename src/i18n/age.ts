import { ageInMonths, ageLabel } from '../data/picha';
import { faDigits } from '../lib/dates';
import { now } from '../lib/frozen';

/**
 * Locale-aware age label ("~7.7 months old"). English delegates to picha.ts;
 * ms/zh are translated. Facts (the month maths) stay in picha.ts. Used at
 * build time and by the Layout [data-age] client script (reads html lang).
 */
export function ageLabelI18n(locale?: string, from: Date = now()): string {
  if (!locale || locale === 'en') return ageLabel(from);
  const months = Math.round(ageInMonths(from) * 10) / 10;
  const whole = Math.floor(months / 12);
  const rem = Math.floor(months % 12);
  const m = Number.isInteger(months) ? String(months) : months.toFixed(1);
  if (locale === 'zh') {
    if (months < 12) return `约 ${m} 个月大`;
    return rem === 0 ? `约 ${whole} 岁大` : `约 ${whole} 岁 ${rem} 个月大`;
  }
  if (locale === 'fa') {
    if (months < 12) return `حدود ${faDigits(m)} ماهه`;
    return rem === 0
      ? `حدود ${faDigits(whole)} ساله`
      : `حدود ${faDigits(whole)} ساله و ${faDigits(rem)} ماه`;
  }
  // ms
  if (months < 12) return `~${m} bulan`;
  return rem === 0 ? `~${whole} tahun` : `~${whole} tahun ${rem} bulan`;
}
