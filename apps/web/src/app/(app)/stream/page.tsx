import { createClient } from '@/lib/supabase/server'
import { getActivePursuits, getProfile, getTags } from '@ki/services'
import { StreamClient } from '@/components/stream/StreamClient'
import type { Profile, Pursuit, Tag } from '@ki/types'

export default async function StreamPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const [{ data: pursuits }, { data: tags }, profile] = await Promise.all([
    getActivePursuits(supabase, user.id),
    getTags(supabase, user.id),
    getProfile(supabase, user.id),
  ])

  return (
    <StreamClient
      userId={user.id}
      profile={profile as Profile | null}
      pursuits={(pursuits ?? []) as Pursuit[]}
      tags={(tags ?? []) as Tag[]}
    />
  )
}
