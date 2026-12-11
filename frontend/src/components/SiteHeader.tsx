import { useSession } from '../lib/session';
import type { View } from '../lib/types';

interface SiteHeaderProps {
  view: View;
  onNavigate: (view: View) => void;
}

export function SiteHeader({ view, onNavigate }: SiteHeaderProps) {
  const { session, signOut } = useSession();

  function handleSignOut() {
    signOut();
    onNavigate('events');
  }

  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('events')}
          className="font-display text-2xl font-bold tracking-tight text-primary"
        >
          Ticketly
        </button>

        <nav aria-label="Primary">
          <ul className="flex flex-wrap items-center gap-2 text-sm font-medium">
            <NavButton label="Events" active={view === 'events'} onClick={() => onNavigate('events')} />
            {session && (
              <NavButton
                label="My bookings"
                active={view === 'bookings'}
                onClick={() => onNavigate('bookings')}
              />
            )}
            {session?.user.role === 'admin' && (
              <NavButton label="Admin" active={view === 'admin'} onClick={() => onNavigate('admin')} />
            )}
            {session ? (
              <li>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-full border border-border px-4 py-2 hover:bg-background"
                >
                  Sign out
                </button>
              </li>
            ) : (
              <NavButton
                label="Sign in"
                active={view === 'account'}
                onClick={() => onNavigate('account')}
                highlighted
              />
            )}
          </ul>
        </nav>
      </div>
    </header>
  );
}

interface NavButtonProps {
  label: string;
  active: boolean;
  onClick: () => void;
  highlighted?: boolean;
}

function NavButton({ label, active, onClick, highlighted = false }: NavButtonProps) {
  const stateClass = highlighted
    ? 'bg-primary text-primary-foreground hover:opacity-90'
    : active
      ? 'bg-background text-primary'
      : 'text-foreground hover:bg-background';

  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        className={`rounded-full px-4 py-2 transition-colors ${stateClass}`}
      >
        {label}
      </button>
    </li>
  );
}
