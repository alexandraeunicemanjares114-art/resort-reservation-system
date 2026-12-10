import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, BellRing, CheckCheck, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { useAuth } from '@/features/authentication/AuthContext'
import type { NotificationItem } from '@/types/database'
import { formatDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function NotificationCenter() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [items, setItems] = useState<NotificationItem[]>([])
  const [pushEnabled, setPushEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return false
    return Notification.permission === 'granted' && localStorage.getItem('resort-push-enabled') === 'true'
  })

  const fetchNotifications = useCallback(async () => {
    if (!user || !isSupabaseConfigured) return
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20)
    if (data) setItems(data as NotificationItem[])
  }, [user])

  useEffect(() => {
    fetchNotifications()
  }, [fetchNotifications])

  useEffect(() => {
    if (!user || !isSupabaseConfigured) return
    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const incoming = payload.new as NotificationItem
          setItems((prev) => [incoming, ...prev].slice(0, 20))
          toast.info(incoming.title, { description: incoming.message })
          if (
            pushEnabled &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification(incoming.title, { body: incoming.message })
            } catch {
              // ignore browser push errors
            }
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [user, pushEnabled])

  const unreadCount = items.filter((n) => !n.is_read).length

  const markAsRead = async (item: NotificationItem) => {
    if (!item.is_read) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)))
      await supabase.from('notifications').update({ is_read: true }).eq('id', item.id)
    }
    if (item.action_url) {
      navigate(item.action_url)
    }
  }

  const markAllRead = async () => {
    if (!user || unreadCount === 0) return
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })))
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', user.id)
      .eq('is_read', false)
  }

  const togglePush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast.error('Browser notifications are not supported on this device.')
      return
    }
    if (pushEnabled) {
      setPushEnabled(false)
      localStorage.setItem('resort-push-enabled', 'false')
      toast.success('Browser push alerts muted.')
      return
    }
    const perm = await Notification.requestPermission()
    if (perm === 'granted') {
      setPushEnabled(true)
      localStorage.setItem('resort-push-enabled', 'true')
      toast.success('Browser push notifications enabled.')
    } else {
      toast.error('Notification permission was denied in your browser.')
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" className="relative rounded-full" aria-label="Notifications">
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0 sm:w-96">
        <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Notifications</p>
            <p className="text-xs text-muted-foreground">{unreadCount} unread updates</p>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={togglePush}
              title={pushEnabled ? 'Mute browser push alerts' : 'Enable browser push alerts'}
              className="h-8 px-2 text-xs"
            >
              <BellRing className={pushEnabled ? 'h-3.5 w-3.5 text-emerald-500' : 'h-3.5 w-3.5'} />
            </Button>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={markAllRead}
                className="h-8 px-2 text-xs"
              >
                <CheckCheck className="mr-1 h-3.5 w-3.5" />
                Read all
              </Button>
            )}
          </div>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <Sparkles className="mb-2 h-5 w-5 text-sky-500" />
              <p className="text-sm font-medium">All caught up</p>
              <p className="text-xs text-muted-foreground">No notifications yet.</p>
            </div>
          ) : (
            <div className="space-y-1">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => markAsRead(item)}
                  className={`w-full rounded-xl p-3 text-left transition-colors hover:bg-sky-500/10 ${
                    item.is_read ? 'opacity-70' : 'bg-sky-500/5'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold">{item.title}</p>
                    {!item.is_read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-sky-500" />}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{item.message}</p>
                  <p className="mt-1 text-[10px] text-muted-foreground/80">
                    {formatDateTime(item.created_at)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
