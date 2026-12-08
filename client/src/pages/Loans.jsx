import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDate, plural } from '../api';
import { useAuth } from '../AuthContext';
import { useApi, useFeedback } from '../hooks';
import { Alert, Cover, Empty, Feedback, Fine, LoanStatus, MemberCell, PageHeader, Spinner } from '../components/ui';

const TABS = [
  ['active', 'On loan'],
  ['overdue', 'Overdue'],
  ['returned', 'Returned'],
  ['', 'All'],
];

const NO_SELECTION = { userId: '', bookId: '' };

function CheckoutForm({ run, busy, reloadLoans }) {
  const members = useApi('/users?role=member');
  const books = useApi('/books?available=true&limit=50');
  const [form, setForm] = useState(NO_SELECTION);

  function submit(e) {
    e.preventDefault();
    run(
      async () => {
        const loan = await api('/loans', { method: 'POST', body: form });
        setForm(NO_SELECTION);
        return loan;
      },
      (loan) => `Checked out "${loan.Book.title}" to ${loan.User.name}, due ${formatDate(loan.dueDate)}.`,
      { key: 'checkout', reload: () => Promise.all([books.reload(), reloadLoans()]) }
    );
  }

  return (
    <form onSubmit={submit} className="card mb-8 p-5">
      <div className="mb-4">
        <h2 className="text-lg font-semibold">Check out a book</h2>
        <p className="text-sm text-muted">Issue an available copy to a member for 14 days.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <label className="label" htmlFor="member">Member</label>
          <select id="member" required className="input" value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}>
            <option value="">Select member…</option>
            {members.data?.map((m) => (
              <option key={m.id} value={m.id}>{m.name} ({m.email})</option>
            ))}
          </select>
        </div>
        <div className="min-w-0 flex-1 basis-64">
          <label className="label" htmlFor="book">Book</label>
          <select id="book" required className="input" value={form.bookId} onChange={(e) => setForm({ ...form, bookId: e.target.value })}>
            <option value="">Select available book…</option>
            {books.data?.books.map((b) => (
              <option key={b.id} value={b.id}>{b.title} ({b.availableCopies} left)</option>
            ))}
          </select>
        </div>
        <button className="btn btn-primary h-10" disabled={busy}>{busy ? 'Checking out…' : 'Check out'}</button>
      </div>
    </form>
  );
}

export default function Loans() {
  const { isStaff } = useAuth();
  const [status, setStatus] = useState('active');
  const loans = useApi(`/loans${status ? `?status=${status}` : ''}`);
  const feedback = useFeedback();

  const renew = (loan) =>
    feedback.run(
      () => api(`/loans/${loan.id}/renew`, { method: 'PATCH' }),
      (updated) => `Renewed "${loan.Book.title}". New due date: ${formatDate(updated.dueDate)}.`,
      { key: loan.id, reload: loans.reload }
    );
  const checkIn = (loan) =>
    feedback.run(
      () => api(`/loans/${loan.id}/return`, { method: 'PATCH' }),
      (updated) => `Checked in "${loan.Book.title}".${updated.fine ? ` Late fine: ₹${updated.fine}.` : ''}`,
      { key: loan.id, reload: loans.reload }
    );

  return (
    <>
      <PageHeader
        title={isStaff ? 'Loans' : 'My loans'}
        subtitle={isStaff ? 'Check out, renew and check in books' : 'Books are lent for 14 days and can be renewed twice. Late returns are fined ₹10 per day.'}
      />

      {isStaff && <CheckoutForm run={feedback.run} busy={feedback.busy === 'checkout'} reloadLoans={loans.reload} />}

      <Feedback {...feedback} />
      <Alert>{loans.error}</Alert>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-3">
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filter loans">
            {TABS.map(([value, label]) => (
              <button
                key={label}
                onClick={() => setStatus(value)}
                aria-pressed={status === value}
                className={`border-b-2 px-3 py-1.5 font-medium whitespace-nowrap transition-colors ${
                  status === value ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {loans.data && <span className="text-sm whitespace-nowrap text-muted">{plural(loans.data.length, 'loan')}</span>}
        </div>
        {!loans.data ? (
          !loans.error && <Spinner />
        ) : loans.data.length === 0 ? (
          <Empty title="No loans to show">
            {isStaff ? 'Loans matching this filter will appear here.' : (
              <>Find something to read in the <Link to="/books" className="font-semibold text-brand hover:underline">catalogue</Link>.</>
            )}
          </Empty>
        ) : (
          <table className="table table-stack">
              <thead>
                <tr>
                  <th>Title</th>
                  {isStaff && <th>Member</th>}
                  <th>Due</th>
                  <th>Renewals left</th>
                  <th>Status</th>
                  <th>Fine</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loans.data.map((loan) => (
                  <tr key={loan.id}>
                    <td className="max-xl:basis-full">
                      <div className="flex items-center gap-3">
                        <Cover book={loan.Book} className="h-12 w-8 shrink-0" compact />
                        <div className="min-w-0">
                          <span className="font-semibold text-ink">{loan.Book.title}</span>
                          <span className="block text-sm text-muted">{loan.Book.author}</span>
                        </div>
                      </div>
                    </td>
                    {isStaff && (
                      <td className="max-xl:basis-full"><MemberCell user={loan.User} /></td>
                    )}
                    <td className="whitespace-nowrap max-xl:order-1">
                      {loan.returnedAt ? (
                        <span className="text-muted">Returned {formatDate(loan.returnedAt)}</span>
                      ) : (
                        <><span className="xl:hidden">Due </span>{formatDate(loan.dueDate)}</>
                      )}
                      <span className="block text-sm text-muted max-xl:hidden">Out {formatDate(loan.borrowedAt)}</span>
                    </td>
                    <td className="max-xl:hidden">{loan.returnedAt ? '—' : loan.renewalsLeft}</td>
                    <td><LoanStatus status={loan.status} /></td>
                    <td className={`max-xl:order-1 ${loan.fine ? '' : 'max-xl:hidden'}`}><Fine amount={loan.fine} /></td>
                    <td className="max-xl:order-2 max-xl:basis-full">
                      {!loan.returnedAt && (
                        <div className="flex gap-1.5 xl:justify-end">
                          {loan.canRenew && (
                            <button className="btn btn-secondary" disabled={feedback.busy === loan.id} onClick={() => renew(loan)}>
                              Renew
                            </button>
                          )}
                          <button className="btn btn-primary" disabled={feedback.busy === loan.id} onClick={() => checkIn(loan)}>
                            {isStaff ? 'Check in' : 'Return'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
          </table>
        )}
      </div>
    </>
  );
}
