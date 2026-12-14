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
 * 백업 내보내기는 정비노트 DB 전체를 돌려줍니다.
 * 공개 키(anon/publishable)가 아니라, 정비웹 Edge Function에만 설정한
 * 공유 비밀(x-backup-secret)로 호출해야 합니다.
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

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const secretKeys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
    const serviceKey = secretKeys.default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    if (!serviceKey) throw new Error('Supabase secret key is not available')

    const supabase = createClient(supabaseUrl, serviceKey)
    const { data: notes, error: notesError } = await supabase.from('repair_notes').select('*').order('created_at', { ascending: true })
    if (notesError) throw notesError
    const { data: photos, error: photosError } = await supabase.from('repair_note_photos').select('*').order('created_at', { ascending: true })
    if (photosError) throw photosError

    return json({
      backupVersion: 2,
      exportedAt: new Date().toISOString(),
      repairNotes: notes ?? [],
      repairNotePhotos: photos ?? [],
    }, 200)
  } catch (error) {
    console.error('[backup-export]', error)
    return json({ error: 'Repair-note backup export failed' }, 500)
  }
})
