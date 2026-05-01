// [clikhub] Forwards GET to the lakehouse FastAPI's /ingest/jobs/:id so the
// composer status chip can poll without exposing the bearer token client-side.
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const LAKEHOUSE_INGEST_URL = process.env.LAKEHOUSE_INGEST_URL;
const LAKEHOUSE_INGEST_TOKEN = process.env.LAKEHOUSE_INGEST_TOKEN;

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export const GET = async (
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> => {
  if (!LAKEHOUSE_INGEST_URL || !LAKEHOUSE_INGEST_TOKEN) {
    return NextResponse.json({ error: 'lakehouse ingest not configured' }, { status: 501 });
  }

  const { id } = await params;
  if (!SAFE_ID.test(id)) {
    return NextResponse.json({ error: 'invalid job id' }, { status: 400 });
  }

  try {
    const upstream = await fetch(`${LAKEHOUSE_INGEST_URL}/ingest/jobs/${id}`, {
      headers: { Authorization: `Bearer ${LAKEHOUSE_INGEST_TOKEN}` },
      method: 'GET',
    });
    const body = await upstream.text();
    return new Response(body, {
      headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
      status: upstream.status,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'lakehouse job lookup failed';
    return NextResponse.json({ error: message }, { status: 502 });
  }
};
