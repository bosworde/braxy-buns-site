import { NextResponse } from 'next/server'
import { authenticatedUser, MemberError } from '@/lib/member/server'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store' }

function failure(error: unknown) {
  return NextResponse.json(
    { error: error instanceof MemberError ? error.message : 'Opening preferences are temporarily unavailable. Please try again.' },
    { status: error instanceof MemberError ? error.status : 503, headers },
  )
}

export async function GET(request: Request) {
  try {
    const { db, user } = await authenticatedUser(request)
    const { data, error } = await db.from('braxy_preopening_profiles')
      .select('opening_updates').eq('auth_user_id', user.id).maybeSingle()
    if (error) throw new MemberError('We couldn’t load your opening preferences. Please try again.', 503)
    return NextResponse.json({ registered: Boolean(data), emailUpdates: data?.opening_updates === true }, { headers })
  } catch (error) { return failure(error) }
}

export async function POST(request: Request) {
  try {
    const { db, user } = await authenticatedUser(request)
    const input = await request.json().catch(() => null)
    if (typeof input?.emailUpdates !== 'boolean') throw new MemberError('Choose whether to receive opening emails.', 400)
    const { data, error } = await db.from('braxy_preopening_profiles')
      .update({ opening_updates: input.emailUpdates, opening_updates_changed_at: new Date().toISOString() })
      .eq('auth_user_id', user.id).select('opening_updates').maybeSingle()
    if (error) throw new MemberError('Your opening preference couldn’t be saved. Please try again.', 503)
    if (!data) throw new MemberError('Finish your free registration before choosing opening updates.', 409)
    return NextResponse.json({ registered: true, emailUpdates: data.opening_updates === true }, { headers })
  } catch (error) { return failure(error) }
}
