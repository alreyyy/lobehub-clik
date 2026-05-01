// [clikhub] Proxies chat-composer file uploads to the lakehouse FastAPI ingest
// service. The browser POSTs multipart (file + conversation_id) here; we forward
// to LAKEHOUSE_INGEST_URL with a server-side bearer token, so the token never
// leaves the Next.js process. Body is streamed — never buffered.
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Uploads can take a while (200 MB cap on the lakehouse side); allow up to 5
// minutes before Next.js kills the request.
export const maxDuration = 300;

const LAKEHOUSE_INGEST_URL = process.env.LAKEHOUSE_INGEST_URL;
const LAKEHOUSE_INGEST_TOKEN = process.env.LAKEHOUSE_INGEST_TOKEN;

const isMissingConfig = () => !LAKEHOUSE_INGEST_URL || !LAKEHOUSE_INGEST_TOKEN;

export const POST = async (req: Request): Promise<Response> => {
  if (isMissingConfig()) {
    // Vanilla upstream image runs without these set — return 501 so the
    // composer can hide the "Indexing…" chip rather than retry-spinning.
    return NextResponse.json(
      { error: 'lakehouse ingest is not configured on this server' },
      { status: 501 },
    );
  }

  const contentType = req.headers.get('content-type');
  if (!contentType?.includes('multipart/form-data')) {
    return NextResponse.json(
      { error: 'expected multipart/form-data' },
      { status: 400 },
    );
  }

  try {
    const upstream = await fetch(`${LAKEHOUSE_INGEST_URL}/ingest/upload`, {
      body: req.body,
      // @ts-expect-error - undici streaming body requires duplex: 'half'
      duplex: 'half',
      headers: {
        Authorization: `Bearer ${LAKEHOUSE_INGEST_TOKEN}`,
        'Content-Type': contentType,
      },
      method: 'POST',
    });

    const upstreamHeaders = new Headers();
    const ct = upstream.headers.get('content-type');
    if (ct) upstreamHeaders.set('content-type', ct);
    return new Response(upstream.body, {
      headers: upstreamHeaders,
      status: upstream.status,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'lakehouse upload failed';
    console.error('[clikhub] lakehouse upload proxy error:', message);
    return NextResponse.json({ error: message }, { status: 502 });
  }
};
