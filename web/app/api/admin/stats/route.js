import { getStore } from '../../../../lib/store.js';
import { currentUser } from '../../../../lib/auth.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  if (!currentUser(request)) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const store = await getStore();
  const cases = await store.listCases();
  const by = (key) => cases.reduce((acc, c) => { acc[c[key]] = (acc[c[key]] || 0) + 1; return acc; }, {});
  const total = cases.length;
  const avg = (f) => total ? Math.round((cases.reduce((s, c) => s + f(c), 0) / total) * 10) / 10 : 0;
  return Response.json({
    total,
    byCategory: by('category'),
    byStatus: by('status'),
    bySource: by('source'),
    avgRiskBefore: avg((c) => c.riskBefore),
    avgRiskAfter: avg((c) => c.riskAfter),
    avgRiskReduction: avg((c) => c.riskBefore - c.riskAfter),
    aiSharePercent: total ? Math.round((cases.filter((c) => c.source === 'GEMINI').length / total) * 1000) / 10 : 0,
    storage: store.kind,
  });
}
