import { useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { AuthForm } from './components/AuthForm';
import { EventsPage } from './components/EventsPage';
import { MyBookings } from './components/MyBookings';
import { SiteHeader } from './components/SiteHeader';
import { useSession } from './lib/session';
import type { View } from './lib/types';

export default function App() {
  const { session } = useSession();
  const [view, setView] = useState<View>('events');
  const isAdmin = session?.user.role === 'admin';

  function renderView() {
    if (view === 'account') {
      return <AuthForm onSignedIn={() => setView('events')} />;
    }
    if (view === 'bookings') {
      return session ? <MyBookings /> : <AuthForm onSignedIn={() => setView('bookings')} />;
    }
    if (view === 'admin') {
      if (!session) {
        return <AuthForm onSignedIn={() => setView('admin')} />;
      }
      return isAdmin ? (
        <AdminPanel />
      ) : (
        <p role="alert" className="text-danger">
          This area is only available to administrators.
        </p>
      );
    }
    return <EventsPage onRequireSignIn={() => setView('account')} />;
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader view={view} onNavigate={setView} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{renderView()}</main>
    </div>
  );
}
