import { getStore } from '../../../lib/store.js';

export const dynamic = 'force-dynamic';

export async function GET() {
  const store = await getStore();
  return Response.json({ status: 'UP', app: 'safevoice-web', storage: store.kind });
}
