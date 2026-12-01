import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import {
  BriefcaseBusiness,
  CalendarDays,
  ClipboardCheck,
  Building2,
  MessageSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../hooks/useAuth';

const navItems = [
  { to: '/mini-admin/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/mini-admin/workers', label: 'Workers', icon: UsersRound },
  { to: '/mini-admin/workers/pending', label: 'Pending verification', icon: ClipboardCheck },
  { to: '/mini-admin/partners', label: 'Partners', icon: Building2 },
  { to: '/mini-admin/bookings', label: 'Bookings', icon: CalendarDays },
  { to: '/mini-admin/complaints', label: 'Complaints', icon: MessageSquare },
  { to: '/mini-admin/requirements', label: 'Requirements', icon: BriefcaseBusiness },
  { to: '/mini-admin/profile', label: 'Profile', icon: UserRound },
];

export default function MiniAdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/auth/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-neutral-950">
      <header className="sticky top-0 z-50 flex h-16 items-center border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <div className="mx-auto flex w-full max-w-screen-2xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label={mobileMenuOpen ? 'Close navigation' : 'Open navigation'}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
            <Link to="/mini-admin/overview" className="font-black tracking-widest">
              NEARPASSWAY <span className="font-normal tracking-normal text-neutral-500">Mini Admin</span>
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold leading-tight">{user?.name ?? 'Mini Admin'}</p>
              <p className="text-xs text-neutral-500">Territory operations</p>
            </div>
            <ThemeToggle />
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="mr-1 h-4 w-4" />
              <span className="hidden sm:inline">Log out</span>
            </Button>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <button
          aria-label="Close navigation overlay"
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-screen-2xl">
        <aside className={`fixed bottom-0 left-0 top-16 z-40 w-64 border-r border-neutral-200 bg-white p-3 transition-transform dark:border-neutral-800 dark:bg-neutral-900 lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <nav aria-label="Mini Admin navigation" className="space-y-1">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/mini-admin/workers'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'}`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
