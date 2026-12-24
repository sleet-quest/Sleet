// The public MCP endpoint at /mcp: the four read-only tools of packages/mcp over stateless Streamable HTTP.
// A plain function that takes `allow`, so the tests need no Next.js and no Neon.
import { connect } from '../../packages/mcp/src/core.js';
import { createMcpHandler, createServer, isJsonContentType, readRequestBody } from '../../packages/mcp/src/server.js';

export const MOST_BYTES = 16_384;
export const CALLS = 60; // a minute
export const TOOL_MS = 20_000;

const refuse = (status, code, message, headers) =>
  Response.json({ jsonrpc: '2.0', id: null, error: { code, message } }, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/** What a GET or DELETE gets: there are no sessions and no stream to open. */
export const onlyPost = () => refuse(405, -32000, 'This link is for AI apps, which use POST. The setup steps are at /docs/tools.', { Allow: 'POST' });

/** `env` holds SLEET_ settings as the packages read them, `site` is our own origin, and `allow(request)` counts a call. */
export function mcpEndpoint({ env, site, allow, ms = TOOL_MS }) {
  let handler;
  return async (request) => {
    // Apps send no Origin. A browser always does, so a page on another site is turned away, as the MCP spec asks.
    const origin = request.headers.get('origin');
    if (origin !== null && origin !== site) return refuse(403, -32000, 'This page may not use the Sleet MCP server.');
    if (!(await allow(request))) return refuse(429, -32000, `Too many calls. The limit is ${CALLS} a minute. Wait a minute and try again.`, { 'Retry-After': '60' });
    if (!isJsonContentType(request.headers.get('content-type'))) return refuse(415, -32000, 'Send the message as application/json.');

    const { tooLarge, text } = await readRequestBody(request, MOST_BYTES);
    if (tooLarge) return refuse(413, -32000, 'The message is too big. The most is 16 KB.');
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return refuse(400, -32700, 'The message is not valid JSON.');
    }
    // A list would hide many calls in one, and a subscription would hold a function open for nothing: the tools never change.
    if (Array.isArray(body)) return refuse(400, -32600, 'Send one message at a time.');
    if (body?.method === 'subscriptions/listen') return refuse(404, -32601, 'This server has no subscriptions.');

    if (!handler) {
      const ctx = connect(env);
      handler = createMcpHandler(() => createServer(ctx, { ms }));
    }
    const response = await handler.fetch(request, { parsedBody: body });
    response.headers.set('Cache-Control', 'no-store');
    return response;
  };
}
