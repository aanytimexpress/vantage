import { getProfileExtras } from './extras'
import { isAdmin } from './session'
import { getRoster } from './site'
import type { User } from './users'

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// Team hours (Discord work reports) are for admins and for accounts that belong to the team: linked to a team
// member by the super admin, or with the same name as one. A stranger who just signed up sees nothing.
export async function teamMember(me: User | null) {
  if (!me) return null
  const [{ memberName }, roster] = await Promise.all([getProfileExtras(me.id).catch(() => ({ memberName: null as string | null })), getRoster()])
  return roster.find(entry => memberName ? entry.name === memberName : norm(entry.name) === norm(me.name))?.name ?? null
}

export async function canSeeTeam(me: User | null) {
  if (!me) return false
  return isAdmin(me.role) || Boolean(await teamMember(me))
}

export const TEAM_ONLY = 'Team hours are for team members only. Ask the admin to link your account to the team.'
