import { handle } from '@/lib/server/db';
import { handleMcp } from '@/lib/server/mcp/server';

const route = (request: Request) => handle(request, (b) => handleMcp(request, b));

export const GET = route;
export const POST = route;
export const DELETE = route;
