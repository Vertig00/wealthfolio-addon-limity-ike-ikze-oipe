export const GROUPS = ['IKE', 'IKZE', 'IKZE (działalność)', 'OIPE'] as const;

export type Group = (typeof GROUPS)[number];
export type Limits = Record<Group, number>;

export interface Existing {
  id: string;
  groupName: string;
  contributionYear: number;
  limitAmount: number;
  accountIds?: string | null;
}

export interface Body {
  groupName: string;
  contributionYear: number;
  limitAmount: number;
  accountIds?: string;
  startDate: string;
  endDate: string;
  isRecurring: false;
}

export type Action =
  | { op: 'create'; body: Body }
  | { op: 'update'; id: string; body: Body }
  | { op: 'skip' };

export const SOURCES = {
  IKE: 'https://www.knf.gov.pl/dane_i_opracowania/dane_statystyczne?articleId=100909&p_id=18',
  IKZE: 'https://www.knf.gov.pl/dane_i_opracowania/dane_statystyczne?articleId=100912&p_id=18',
  OIPE: 'https://www.knf.gov.pl/dane_i_opracowania?articleId=87231&p_id=18',
} as const;

// shortcut: przeciętne wynagrodzenie na rok podane ręcznie, tylko do fallbacku, uzupełnij przy nowym roku
const WAGE: Record<number, number> = { 2026: 9420, 2027: 10033 };

export function fallbackLimits(year: number): Limits | null {
  const w = WAGE[year];
  if (!w) return null;
  const grosze = (x: number) => Math.round(x * 100) / 100;
  return {
    IKE: grosze(3 * w),
    OIPE: grosze(3 * w),
    IKZE: grosze(1.2 * w),
    'IKZE (działalność)': grosze(1.8 * w),
  };
}

export type Pages = { IKE: string; IKZE: string; OIPE: string };
export type Parsed = { year: number; limits: Limits };

export function toText(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');
}

const num = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));

export function parseKnf(pages: Pages): Parsed {
  const ike = toText(pages.IKE).match(/w (\d{4}) roku wynosi (\d{1,3}(?:\s\d{3})*) zł/);
  const oipe = toText(pages.OIPE).match(/w (\d{4}) roku wynosi (\d{1,3}(?:\s\d{3})*) zł/);
  const ikze = toText(pages.IKZE);
  const ikzeYear = ikze.match(/W (\d{4}) roku obowiązują/);
  const base = ikze.match(/(\d{1,3}(?:\s\d{3})*(?:,\d{2})?) zł w przypadku kwoty wpłat przez pozostałe/);
  const dzialalnosc = ikze.match(
    /(\d{1,3}(?:\s\d{3})*(?:,\d{2})?) zł w przypadku kwoty wpłat przez osoby prowadzące pozarolniczą/,
  );
  if (!ike || !oipe || !ikzeYear || !base || !dzialalnosc) {
    throw new Error('nie rozpoznano kwot na stronach KNF');
  }
  const year = Number(ike[1]);
  if (Number(oipe[1]) !== year || Number(ikzeYear[1]) !== year) {
    throw new Error('lata na stronach KNF się różnią');
  }
  return {
    year,
    limits: {
      IKE: num(ike[2]),
      OIPE: num(oipe[2]),
      IKZE: num(base[1]),
      'IKZE (działalność)': num(dzialalnosc[1]),
    },
  };
}

export function yearsFrom(parsed: Parsed | null): number[] {
  const fromSource = parsed ? [parsed.year] : [];
  return [...new Set([...fromSource, ...Object.keys(WAGE).map(Number)])].sort((a, b) => b - a);
}

export function limitsFor(
  parsed: Parsed | null,
  year: number,
): { limits: Limits; source: 'KNF' | 'wzór' } | null {
  if (parsed && parsed.year === year) return { limits: parsed.limits, source: 'KNF' };
  const limits = fallbackLimits(year);
  return limits ? { limits, source: 'wzór' } : null;
}

export function planSync(existing: Existing[], limits: Limits, year: number): Action[] {
  return GROUPS.map((groupName): Action => {
    const cur = existing.find((l) => l.groupName === groupName && l.contributionYear === year);
    const limitAmount = limits[groupName];
    if (cur && cur.limitAmount === limitAmount) return { op: 'skip' };
    const body: Body = {
      groupName,
      contributionYear: year,
      limitAmount,
      accountIds: cur?.accountIds ?? undefined,
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`,
      isRecurring: false,
    };
    return cur ? { op: 'update', id: cur.id, body } : { op: 'create', body };
  });
}
