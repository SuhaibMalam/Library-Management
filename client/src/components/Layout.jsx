import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, BookOpen, LayoutDashboard, LogOut, Menu, Users, X } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { Avatar, Logo } from './ui';

const ROLE_LABEL = { admin: 'Administrator', librarian: 'Librarian', member: 'Member' };

export default function Layout() {
  const { user, isStaff, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const closeButton = useRef(null);
  const openButton = useRef(null);

  useEffect(() => setOpen(false), [pathname]);

  // While the phone menu is open: focus its close button, and let Escape close it and return focus to the menu button
  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      openButton.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const links = isStaff
    ? [
        ['/', 'Overview', LayoutDashboard],
        ['/books', 'Catalogue', BookOpen],
        ['/loans', 'Loans', ArrowLeftRight],
        ['/members', user.role === 'admin' ? 'Users' : 'Members', Users],
      ]
    : [
        ['/books', 'Catalogue', BookOpen],
        ['/loans', 'My loans', ArrowLeftRight],
      ];

  const signOut = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen lg:pl-64">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-card px-4 lg:hidden">
        <Logo />
        <button ref={openButton} className="btn btn-ghost px-2" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open}>
          <Menu />
        </button>
      </header>

      {open && <div className="fixed inset-0 z-30 bg-ink/30 lg:hidden" onClick={() => setOpen(false)} />}

      {/* On phones the closed menu is also invisible, so keyboard focus can't land on its off-screen links.
          It becomes visible at once when opening (so its close button can take focus) and hides after sliding out. */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-panel lg:visible lg:translate-x-0 ${
          open ? 'translate-x-0 transition-[translate]' : 'invisible -translate-x-full transition-[translate,visibility]'
        }`}
      >
        <div className="flex h-18 items-center justify-between px-5">
          <Logo />
          <button ref={closeButton} className="btn btn-ghost px-2 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 px-3 py-2">
          {links.map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 font-medium transition-colors ${
                  isActive ? 'bg-brand-soft text-brand' : 'text-body hover:bg-subtle hover:text-ink'
                }`
              }
            >
              <Icon className="size-4.5" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-line p-3">
          <div className="flex items-center gap-3 p-2">
            <Avatar name={user.name} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
              <p className="truncate text-xs text-muted">{ROLE_LABEL[user.role]}</p>
            </div>
            <button className="btn btn-ghost px-2" onClick={signOut} title="Sign out" aria-label="Sign out">
              <LogOut />
            </button>
          </div>
        </div>
      </aside>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-10 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}
