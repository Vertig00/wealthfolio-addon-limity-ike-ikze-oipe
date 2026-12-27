import { QueryClient, QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import type { AddonContext, AddonEnableFunction } from '@wealthfolio/addon-sdk';
import { useState } from 'react';
import { GROUPS, limitsFor, parseKnf, Parsed, planSync, SOURCES, yearsFrom } from './limits';

const STATUS: Record<string, string> = { create: 'nowy', update: 'zaktualizowany', skip: 'bez zmian' };

async function loadPages(ctx: AddonContext): Promise<Parsed | null> {
  const get = async (url: string) => {
    const res = await ctx.api.network.request({ url, method: 'GET' });
    if (res.status !== 200) throw new Error(`HTTP ${res.status} dla ${url}`);
    return res.body;
  };
  try {
    const [IKE, IKZE, OIPE] = await Promise.all([get(SOURCES.IKE), get(SOURCES.IKZE), get(SOURCES.OIPE)]);
    return parseKnf({ IKE, IKZE, OIPE });
  } catch (error) {
    ctx.api.logger.warn(`Strony KNF niedostępne lub nieczytelne: ${String(error)}`);
    return null;
  }
}

function LimitsPage({ ctx }: { ctx: AddonContext }) {
  const pages = useQuery({
    queryKey: ['limity-ike-ikze-oipe-knf'],
    queryFn: () => loadPages(ctx),
    staleTime: 24 * 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const [chosen, setChosen] = useState<number>();
  const years = yearsFrom(pages.data ?? null);
  const year = chosen ?? years[0];
  const result = limitsFor(pages.data ?? null, year);

  const [summary, setSummary] = useState<{ year: number; rows: Record<string, string> }>();

  const save = useMutation({
    mutationFn: async () => {
      if (!result) throw new Error(`Brak limitów dla ${year}`);
      const existing = await ctx.api.contributionLimits.getAll();
      const plan = planSync(existing, result.limits, year);
      for (const action of plan) {
        if (action.op === 'create') await ctx.api.contributionLimits.create(action.body);
        if (action.op === 'update') await ctx.api.contributionLimits.update(action.id, action.body);
      }
      return plan.map((a, i) => [GROUPS[i], STATUS[a.op]] as const);
    },
    onSuccess: (rows) => {
      setSummary({ year, rows: Object.fromEntries(rows) });
      ctx.api.toast.success(`Zapisano limity ${year}`);
    },
    onError: (e) => ctx.api.toast.error(`Nie udało się zapisać limitów: ${String(e)}`),
  });

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold">Limity wpłat</h1>
      <div className="flex items-center gap-3">
        <select
          className="border rounded px-2 py-1"
          value={year}
          onChange={(e) => setChosen(Number(e.target.value))}
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        {pages.isLoading && <span className="text-sm">Pobieranie...</span>}
      </div>
      {result ? (
        <>
          <table className="w-full text-sm border">
            <tbody>
              {GROUPS.map((g) => (
                <tr key={g} className="border-t">
                  <td className="p-2">{g}</td>
                  <td className="p-2 text-right">{result.limits[g].toLocaleString('pl-PL')} zł</td>
                  <td className="p-2 text-right text-muted-foreground">
                    {summary?.year === year ? summary.rows[g] : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-muted-foreground">Źródło: {result.source}</p>
        </>
      ) : (
        !pages.isLoading && <p className="text-red-600">Brak limitów dla {year}.</p>
      )}
      <button
        className="px-4 py-2 border rounded hover:bg-gray-50 disabled:opacity-50"
        disabled={!result || save.isPending}
        onClick={() => save.mutate()}
      >
        {save.isPending ? 'Zapisywanie...' : 'Zapisz w contribution limits'}
      </button>
    </div>
  );
}

let addonCtx: AddonContext | undefined;

const LimitsRoute = () => (
  <QueryClientProvider client={addonCtx!.api.query.getClient() as QueryClient}>
    <LimitsPage ctx={addonCtx!} />
  </QueryClientProvider>
);

const enable: AddonEnableFunction = (ctx) => {
  addonCtx = ctx;
  ctx.router.add({
    id: 'limity-ike-ikze-oipe',
    path: '/addons/limity-ike-ikze-oipe',
    component: LimitsRoute,
  });
  ctx.onDisable(() => {
    addonCtx = undefined;
  });
};

export default enable;
