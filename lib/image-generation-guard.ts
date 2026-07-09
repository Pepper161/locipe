import { NextRequest } from 'next/server'

export type ImageGenerationAction =
  | 'generation_started'
  | 'generation_skipped_existing'
  | 'generation_skipped_in_progress'
  | 'generation_completed'
  | 'generation_failed'
  | 'poll_status'
  | 'unauthorized'
  | 'rate_limited'

export type ImageGenerationLog = {
  route: string
  method: string
  recipeId?: number | null
  userId?: string | null
  imageStatus?: string | null
  action: ImageGenerationAction
  durationMs: number
  result: string
}

const RATE_LIMIT_WINDOW_MS = 60 * 1000

export function getRecipeImageRateLimitWindowMs() {
  return RATE_LIMIT_WINDOW_MS
}

export function logImageGenerationEvent(entry: ImageGenerationLog) {
  console.info('[recipe-image]', entry)
}

function getBearerToken(request: NextRequest) {
  const authorization = request.headers.get('authorization')?.trim()
  if (!authorization) return null
  const match = authorization.match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim() ?? null
}

export function authenticateImageGenerationRequest(
  request: NextRequest
): { ok: true; userId: string } | { ok: false; status: 401; result: string } {
  const expectedToken = process.env.LOCIPE_IMAGE_GENERATION_ADMIN_TOKEN?.trim()

  if (!expectedToken) {
    return {
      ok: false,
      status: 401,
      result: 'image_generation_auth_not_configured',
    }
  }

  const providedToken =
    getBearerToken(request) ??
    request.headers.get('x-locipe-image-generation-token')?.trim() ??
    null

  if (providedToken !== expectedToken) {
    return {
      ok: false,
      status: 401,
      result: 'missing_or_invalid_image_generation_session',
    }
  }

  return { ok: true, userId: 'image-generation-admin' }
}

export function isRecipeImageRateLimited(requestedAt?: Date | string | null) {
  if (!requestedAt) return false
  const requestedTime = new Date(requestedAt).getTime()
  if (!Number.isFinite(requestedTime)) return false
  return Date.now() - requestedTime < RATE_LIMIT_WINDOW_MS
}
