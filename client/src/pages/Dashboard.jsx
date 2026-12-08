import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { api, formatDate, plural } from '../api';
import { useAuth } from '../AuthContext';
import { Alert, Empty, PageHeader, SectionHeader, Spinner } from '../components/ui';

function Tally({ label, value, note, alert }) {
  return (
    <div className="px-5 py-4 first:pl-0">
      <dt className="text-sm font-medium text-muted">{label}</dt>
      <dd className={`mt-2 text-2xl font-bold tabular-nums ${alert ? 'text-danger' : 'text-ink'}`}>{value}</dd>
      {note && <dd className="mt-1.5 text-sm text-muted">{note}</dd>}
    </div>
  );
}

function WeeklyChart({ weeks }) {
  const max = Math.max(1, ...weeks.map((w) => w.count));
  const total = weeks.reduce((sum, w) => sum + w.count, 0);
  return (
    <section className="card p-5">
      <div className="mb-5 flex items-baseline justify-between">
        <div>
          <h2 className="text-lg font-semibold">Loans per week</h2>
          <p className="text-sm text-muted">Last 8 weeks</p>
        </div>
        <p className="text-sm text-muted"><span className="font-semibold text-ink">{total}</span> {total === 1 ? 'loan' : 'loans'}</p>
      </div>
      <div className="flex h-40 items-end gap-2 sm:gap-3">
        {weeks.map((w) => (
          <div key={w.weekStart} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
            <span className="text-xs font-medium text-muted tabular-nums">{w.count}</span>
            <div
              className="w-full max-w-10 rounded-t-[2px] bg-brand/75 transition-colors group-hover:bg-brand"
              style={{ height: `${Math.max(4, (w.count / max) * 100)}%` }}
              title={`${w.count} loans, week of ${formatDate(w.weekStart)}`}
            />
            <span className="text-xs whitespace-nowrap text-muted">
              {new Date(w.weekStart).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [overdue, setOverdue] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api('/stats'), api('/loans?status=overdue')])
      .then(([s, o]) => {
        setStats(s);
        setOverdue(o);
      })
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <Alert>{error}</Alert>;
  if (!stats) return <Spinner />;

  const now = Date.now();
  const firstName = user.name.split(' ')[0];

  return (
    <>
      <PageHeader title={`Hello, ${firstName}`} subtitle="Here's what's happening at the library today.">
        <Link to="/loans" className="btn btn-primary">New check out</Link>
      </PageHeader>

      <dl className="mb-8 grid grid-cols-2 divide-line border-b border-line pb-2 sm:divide-x xl:grid-cols-4">
        <Tally label="Titles" value={stats.titles} note={`${stats.copies} copies in total`} />
        <Tally label="On the shelf" value={stats.available} note={`${stats.copies - stats.available} checked out`} />
        <Tally label="Members" value={stats.members} note={`${stats.activeLoans} active loans`} />
        <Tally label="Overdue" value={stats.overdueLoans} note={`₹${stats.finesCollected} in fines collected`} alert={stats.overdueLoans > 0} />
      </dl>

      <div className="mb-6 grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3"><WeeklyChart weeks={stats.loansByWeek} /></div>

        <section className="card lg:col-span-2">
          <SectionHeader title="Most borrowed" />
          {stats.popular.length === 0 ? (
            <Empty title="No loans yet" />
          ) : (
            <ol className="divide-y divide-line">
              {stats.popular.map((p, i) => (
                <li key={p.bookId} className="flex items-center gap-3 px-5 py-3">
                  <span className="w-5 text-lg text-muted tabular-nums">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">{p.Book.title}</p>
                    <p className="truncate text-sm text-muted">{p.Book.author}</p>
                  </div>
                  <span className="text-sm text-muted tabular-nums">{plural(p.borrowCount, 'loan')}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section className="card overflow-hidden">
        <SectionHeader title="Overdue loans" subtitle="Books past their due date">
          <Link to="/loans" className="btn btn-ghost">View all <ArrowRight /></Link>
        </SectionHeader>
        {overdue.length === 0 ? (
          <Empty title="Nothing overdue">Every book is back on time.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="table min-w-[520px]">
              <thead>
                <tr><th>Book</th><th>Member</th><th>Was due</th><th>Late by</th></tr>
              </thead>
              <tbody>
                {overdue.map((l) => (
                  <tr key={l.id}>
                    <td className="font-semibold text-ink">{l.Book.title}</td>
                    <td>{l.User.name}</td>
                    <td>{formatDate(l.dueDate)}</td>
                    <td className="font-semibold text-danger tabular-nums">{plural(Math.max(1, Math.floor((now - new Date(l.dueDate)) / 86_400_000)), 'day')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
