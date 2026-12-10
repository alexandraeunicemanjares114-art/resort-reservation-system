import React, { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  UserCircle2,
  Waves,
  X,
} from 'lucide-react'
import { useAuth } from '@/features/authentication/AuthContext'
import { ThemeSwitcher } from '@/features/theme/ThemeSwitcher'
import { NotificationCenter } from '@/features/notifications/NotificationCenter'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn, getInitials } from '@/lib/utils'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

interface DashboardLayoutProps {
  portalLabel: string
  navItems: NavItem[]
  profilePath?: string
  children: React.ReactNode
}

export function DashboardLayout({
  portalLabel,
  navItems,
  profilePath,
  children,
}: DashboardLayoutProps) {
  const { profile, role, signOut } = useAuth()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const handleLogout = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  const displayName = profile?.full_name || profile?.email || 'Guest User'

  return (
    <div className="flex min-h-screen w-full gap-4 p-3 pb-24 sm:p-5 lg:pb-5">
      {/* Desktop Collapsible Liquid Glass Sidebar */}
      <aside
        className={cn(
          'liquid-glass sticky top-5 hidden h-[calc(100vh-2.5rem)] shrink-0 flex-col justify-between p-3 transition-all duration-300 lg:flex',
          collapsed ? 'w-[78px]' : 'w-64'
        )}
      >
        <div className="flex flex-col gap-5 overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="liquid-gradient-ocean flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl">
                <Waves className="h-5 w-5" />
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold tracking-tight">Azure Cove</p>
                  <p className="truncate text-[11px] text-muted-foreground">{portalLabel}</p>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="rounded-xl p-1.5 text-muted-foreground transition-colors hover:bg-white/60 hover:text-foreground dark:hover:bg-slate-800"
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>

          <nav className="flex flex-col gap-1 overflow-y-auto pr-0.5">
            {navItems.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                      isActive
                        ? 'liquid-gradient-ocean text-white'
                        : 'text-slate-700 hover:bg-white/60 dark:text-slate-200 dark:hover:bg-slate-800/60',
                      collapsed && 'justify-center px-2'
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              )
            })}
          </nav>
        </div>

        <div className="border-t border-border/50 pt-3">
          <button
            type="button"
            onClick={handleLogout}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400',
              collapsed && 'justify-center px-2'
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="liquid-glass-elevated relative z-10 flex h-full w-72 flex-col justify-between rounded-none rounded-r-3xl p-4">
            <div className="space-y-5 overflow-y-auto">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="liquid-gradient-ocean flex h-9 w-9 items-center justify-center rounded-xl">
                    <Waves className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Azure Cove</p>
                    <p className="text-[11px] text-muted-foreground">{portalLabel}</p>
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)}>
                  <X className="h-5 w-5" />
                </Button>
              </div>
              <nav className="flex flex-col gap-1">
                {navItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                          isActive
                            ? 'liquid-gradient-ocean text-white'
                            : 'text-slate-700 hover:bg-white/60 dark:text-slate-200 dark:hover:bg-slate-800/60'
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  )
                })}
              </nav>
            </div>
            <Button variant="outline" className="w-full justify-start text-rose-600" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        {/* Floating Top Glass Bar */}
        <header className="liquid-glass sticky top-3 z-30 flex items-center justify-between gap-3 px-4 py-2.5 sm:top-5 sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold sm:text-base">{portalLabel}</span>
                {role && (
                  <Badge variant="aqua" className="capitalize">
                    {role}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:block">
              <ThemeSwitcher />
            </div>
            <div className="sm:hidden">
              <ThemeSwitcher compact />
            </div>

            <NotificationCenter />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="liquid-glass-pill flex items-center gap-2 py-1 pl-1 pr-3 hover:brightness-105"
                >
                  <Avatar className="h-7 w-7">
                    <AvatarImage src={profile?.avatar_url ?? undefined} alt={displayName} />
                    <AvatarFallback>{getInitials(displayName)}</AvatarFallback>
                  </Avatar>
                  <span className="hidden max-w-[140px] truncate text-xs font-medium md:inline">
                    {displayName}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
                  <p className="truncate text-xs font-normal text-muted-foreground">
                    {profile?.email}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {profilePath && (
                  <DropdownMenuItem onClick={() => navigate(profilePath)}>
                    <UserCircle2 className="h-4 w-4" />
                    My Profile
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={handleLogout} className="text-rose-600 dark:text-rose-400">
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 animate-fade-in-up">{children}</main>
      </div>

      {/* Mobile Bottom Quick Nav */}
      <nav className="liquid-glass-elevated fixed bottom-3 left-3 right-3 z-40 flex items-center justify-around px-2 py-1.5 lg:hidden">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-0.5 rounded-2xl px-3 py-1.5 text-[10px] font-medium transition-colors',
                  isActive ? 'text-ocean-600 dark:text-sky-300' : 'text-muted-foreground'
                )
              }
            >
              <Icon className="h-4 w-4" />
              <span className="max-w-[60px] truncate">{item.label}</span>
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}
