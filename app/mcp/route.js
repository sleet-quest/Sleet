import { allow, route } from '../../lib/server/http';
import { CALLS, mcpEndpoint, onlyPost } from '../../lib/server/mcp';
import { SITE } from '../../lib/site';

export const maxDuration = 30; // a tool stops by itself after 20 seconds

export const POST = route(mcpEndpoint({
  site: SITE,
  allow: (request) => allow(request, 'mcp', CALLS, 60),
  // an empty value means the built-in one, as in the packages
  env: {
    SLEET_RPC_URL: process.env.RPC_URL,
    SLEET_CLOCK_ADDRESS: process.env.NEXT_PUBLIC_CLOCK_ADDRESS,
    SLEET_REGISTRY_ADDRESS: process.env.NEXT_PUBLIC_REGISTRY_ADDRESS,
    SLEET_FACTORY_ADDRESS: process.env.NEXT_PUBLIC_FACTORY_ADDRESS,
    SLEET_START_BLOCK: process.env.NEXT_PUBLIC_START_BLOCK,
  },
}));

export const GET = onlyPost;
export const DELETE = onlyPost;
