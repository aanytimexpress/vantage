'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Bell } from '@/components/icons/Bell'
import { CheckCheck } from '@/components/icons/CheckCheck'
import { Loader2 } from 'lucide-react'
import { Megaphone } from '@/components/icons/Megaphone'
import { FilterTabs, NoteList, PendingRequests, inFilter, isAdminRole, useNotifications, type Filter, type Note } from '@/components/Notifications'

// Every notification this visitor can see, with filters. Opening one marks it read; "Mark all read" clears
// the rest. Admins answer Batch requests at the top and send new notifications from the admin panel.
export default function NotificationsPage() {
  const { data, unread, load, markAllRead, markRead, isUnread } = useNotifications()
  const [filter, setFilter] = useState<Filter>('all')
  const isSuper = data?.role === 'super_admin'
  const notes = (data?.notes ?? []).filter(n => inFilter(n, filter))

  const remove = async (n: Note) => {
    if (!confirm(`Remove “${n.title}”?`)) return
    await fetch(`/api/notifications?id=${n.id}`, { method: 'DELETE' })
    load()
  }

  return <main className="nb-page">
    <section className="head nb-page-head">
      <div><h1><Bell size={24} aria-hidden="true" /> Notifications</h1><p>New tools, guides, software and news on the site{isAdminRole(data?.role) ? ', Batch requests and admin updates' : ''}.</p></div>
      <div className="nb-page-actions">
        {unread > 0 && <button className="btn ghost" onClick={markAllRead}><CheckCheck size={15} /> Mark all read</button>}
        {isAdminRole(data?.role) && <Link className="btn primary" href="/admin/notifications"><Megaphone size={15} /> Send a notification</Link>}
      </div>
    </section>
    {data === null ? <p className="nb-empty"><Loader2 className="spin" size={16} aria-hidden="true" /> Loading…</p> : <>
      {isAdminRole(data.role) && data.pending.length > 0 && <div className="nb-panel"><PendingRequests pending={data.pending} role={data.role} onDone={load} /></div>}
      <div className="nb-panel">
        <FilterTabs value={filter} onChange={setFilter} notes={data.notes} unreadOf={isUnread} />
        <NoteList notes={notes} unreadOf={isUnread} role={data.role} onOpen={markRead} onDelete={isSuper ? remove : undefined} empty={filter === 'all' ? 'No notifications yet.' : 'Nothing here yet.'} />
      </div>
    </>}
  </main>
}
