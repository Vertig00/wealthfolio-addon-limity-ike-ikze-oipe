import { describe, expect, it } from 'vitest';
import { fallbackLimits, limitsFor, parseKnf, Pages, planSync, yearsFrom } from './limits';

const pages: Pages = {
  IKE: '<p>Wysokość limitu kwoty wpłat na indywidualne konto emerytalne w 2027 roku wynosi&nbsp;30&nbsp;099&nbsp;zł (M.P. z 2026 r. poz. 1081).</p><p>2026 rok - 28 260 zł</p>',
  IKZE:
    '<p>W 2027 roku obowiązują dwa limity wpłat na indywidualne konto zabezpieczenia emerytalnego (M.P. z 2026 r. poz. 1062), które wynoszą:</p>' +
    '<p>18 059,40 zł w przypadku kwoty wpłat przez osoby prowadzące pozarolniczą działalność,</p>' +
    '<p>12 039,60 zł w przypadku kwoty wpłat przez pozostałe osoby.</p>',
  OIPE: '<p>Wysokość limitu kwoty wpłat na subkonto europejskiego indywidualnego produktu emerytalnego w 2027 roku wynosi 30 099 zł (M.P. z 2026 r. poz. 1146).</p>',
};

describe('fallbackLimits', () => {
  it('liczy limity 2026 ze wzoru', () => {
    expect(fallbackLimits(2026)).toEqual({
      IKE: 28260,
      OIPE: 28260,
      IKZE: 11304,
      'IKZE (działalność)': 16956,
    });
  });

  it('liczy limity 2027 ze wzoru zgodnie z Monitorem Polskim', () => {
    expect(fallbackLimits(2027)).toEqual({
      IKE: 30099,
      OIPE: 30099,
      IKZE: 12039.6,
      'IKZE (działalność)': 18059.4,
    });
  });

  it('zwraca null dla roku bez wynagrodzenia', () => {
    expect(fallbackLimits(1999)).toBeNull();
  });
});

describe('parseKnf', () => {
  it('czyta kwoty 2027 ze stron KNF', () => {
    expect(parseKnf(pages)).toEqual({
      year: 2027,
      limits: { IKE: 30099, OIPE: 30099, IKZE: 12039.6, 'IKZE (działalność)': 18059.4 },
    });
  });

  it('rzuca błąd, gdy strona nie ma kwoty', () => {
    expect(() => parseKnf({ ...pages, OIPE: '<p>brak</p>' })).toThrow();
  });

  it('rzuca błąd, gdy lata na stronach się różnią', () => {
    const oipe2026 = pages.OIPE.replace('2027', '2026');
    expect(() => parseKnf({ ...pages, OIPE: oipe2026 })).toThrow();
  });
});

describe('limitsFor i yearsFrom', () => {
  const parsed = parseKnf(pages);

  it('zwraca lata ze źródła i ze wzoru', () => {
    expect(yearsFrom(parsed)).toEqual([2027, 2026]);
    expect(yearsFrom(null)).toEqual([2027, 2026]);
  });

  it('bierze kwoty z KNF, gdy rok się zgadza', () => {
    expect(limitsFor(parsed, 2027)).toMatchObject({ source: 'KNF', limits: { IKE: 30099 } });
  });

  it('wraca do wzoru dla innego roku albo gdy brak źródła', () => {
    expect(limitsFor(parsed, 2026)).toMatchObject({ source: 'wzór', limits: { IKE: 28260 } });
    expect(limitsFor(null, 2027)).toMatchObject({ source: 'wzór', limits: { OIPE: 30099 } });
  });
});

describe('planSync', () => {
  const limits = fallbackLimits(2026)!;

  it('tworzy wszystkie limity, gdy brak wpisów', () => {
    const plan = planSync([], limits, 2026);
    expect(plan.every((a) => a.op === 'create')).toBe(true);
    expect(plan[0]).toMatchObject({
      op: 'create',
      body: { groupName: 'IKE', limitAmount: 28260, startDate: '2026-01-01', endDate: '2026-12-31' },
    });
  });

  it('aktualizuje zmieniony limit i zachowuje przypisane konta', () => {
    const existing = [{ id: 'x1', groupName: 'IKE', contributionYear: 2026, limitAmount: 1, accountIds: 'a1' }];
    const plan = planSync(existing, limits, 2026);
    expect(plan[0]).toMatchObject({ op: 'update', id: 'x1', body: { limitAmount: 28260, accountIds: 'a1' } });
  });

  it('pomija wpisy z tą samą kwotą', () => {
    const existing = [{ id: 'x1', groupName: 'OIPE', contributionYear: 2026, limitAmount: 28260 }];
    expect(planSync(existing, limits, 2026)[3]).toEqual({ op: 'skip' });
  });
});
