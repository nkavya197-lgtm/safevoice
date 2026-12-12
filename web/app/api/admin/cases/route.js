import { getStore } from '../../../../lib/store.js';
import { currentUser } from '../../../../lib/auth.js';

export const dynamic = 'force-dynamic';

/** Investigator case list with search/filter/pagination. Scrubbed text only. */
export async function GET(request) {
  if (!currentUser(request)) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const search = (params.get('search') || '').toLowerCase();
  const category = params.get('category') || '';
  const status = params.get('status') || '';
  const source = params.get('source') || '';
  const page = Math.max(0, parseInt(params.get('page') || '0', 10) || 0);
  const size = Math.min(100, Math.max(1, parseInt(params.get('size') || '20', 10) || 20));

  const store = await getStore();
  let cases = await store.listCases();
  cases = cases.filter((c) =>
    (!search || c.title.toLowerCase().includes(search) || c.scrubbedText.toLowerCase().includes(search)) &&
    (!category || c.category === category) &&
    (!status || c.status === status) &&
    (!source || c.source === source));
  const total = cases.length;
  const items = cases.slice(page * size, page * size + size)
    .map(({ trackingCodeHash, updates, audit, ...rest }) => rest);
  return Response.json({ items, total, page, size });
}
