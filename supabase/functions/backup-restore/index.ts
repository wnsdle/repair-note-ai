import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-backup-secret',
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

async function safeEqual(a: string, b: string) {
  const encoder = new TextEncoder()
  const [left, right] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ])
  const x = new Uint8Array(left)
  const y = new Uint8Array(right)
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i]
  return diff === 0
}

/**
 * 백업 복원은 정비노트 DB에 행을 써 넣습니다.
 * 공개 키가 아니라 정비웹 Edge Function에만 설정한 공유 비밀(x-backup-secret)로 호출해야 합니다.
 * 설정: supabase secrets set BACKUP_SHARED_SECRET=...
 */
async function isAuthorized(req: Request) {
  const expected = Deno.env.get('BACKUP_SHARED_SECRET') ?? ''
  const provided = req.headers.get('x-backup-secret') ?? ''
  if (!expected || !provided) return false
  return safeEqual(provided, expected)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    if (!(await isAuthorized(req))) return json({ error: 'Unauthorized' }, 401)

    const payload = await req.json()
    const notes = Array.isArray(payload?.notes) ? payload.notes : []
    const photos = Array.isArray(payload?.photos) ? payload.photos : []

    const secretKeys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
    const serviceKey = secretKeys.default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    if (!serviceKey) throw new Error('Supabase secret key is not available')
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey)

    if (notes.length > 0) {
      const { error } = await supabase.from('repair_notes').upsert(notes, { onConflict: 'id' })
      if (error) throw error
    }
    if (photos.length > 0) {
      const { error } = await supabase.from('repair_note_photos').upsert(photos, { onConflict: 'id' })
      if (error) throw error
    }

    return json({ ok: true, notes: notes.length, photos: photos.length }, 200)
  } catch (error) {
    console.error('[backup-restore]', error)
    return json({ error: error instanceof Error ? error.message : 'Restore failed' }, 500)
  }
})
