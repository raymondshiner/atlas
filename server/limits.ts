import type { RateLimit } from '@cloudflare/workers-types'

export type Limits = {
  API_LIMIT: RateLimit
  LOGIN_LIMIT: RateLimit
  FEED_LIMIT: RateLimit
  WRITE_LIMIT: RateLimit
  DELETE_LIMIT: RateLimit
}

async function exceeded(limiter: RateLimit, key: string) {
  const { success } = await limiter.limit({ key: 'atlas:' + key })
  if (success) return
  return Response.json(
    { error: 'Too many requests. Please wait a minute and try again.' },
    {
      status: 429,
      headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' },
    },
  )
}

export async function limitRequest(env: Limits, path: string, ipHash: string) {
  const blocked = await exceeded(env.API_LIMIT, ipHash)
  if (blocked) return blocked
  if (path === '/api/login') return exceeded(env.LOGIN_LIMIT, ipHash)
  if (path === '/api/feed') return exceeded(env.FEED_LIMIT, ipHash)
}

export function limitChange(env: Limits, path: string, accountHash: string) {
  return exceeded(
    path === '/api/account/delete' ? env.DELETE_LIMIT : env.WRITE_LIMIT,
    accountHash,
  )
}
