import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MAX_RENEWALS, api, formatDate, isPastDue, plural } from '../api';
import { useAuth } from '../AuthContext';
import { useFeedback } from '../hooks';
import { Cover, Empty, Feedback, Fine, LoanStatus, MemberCell, PageHeader, Spinner } from '../components/ui';

const TABS = [
  ['active', 'On loan'],
  ['overdue', 'Overdue'],
  ['returned', 'Returned'],
  ['', 'All'],
];

function LoanActions({ loan, isStaff, busy, onRenew, onCheckIn }) {
  return (
    <>
      {!isPastDue(loan.dueDate) && loan.renewals < MAX_RENEWALS && (
        <button className="btn btn-secondary" disabled={busy} onClick={() => onRenew(loan)}>
          Renew
        </button>
      )}
      <button className="btn btn-primary" disabled={busy} onClick={() => onCheckIn(loan)}>
        {isStaff ? 'Check in' : 'Return'}
      </button>
    </>
  );
}

function CheckoutForm({ onDone, onError }) {
  const [members, setMembers] = useState([]);
  const [books, setBooks] = useState([]);
  const [form, setForm] = useState({ userId: '', bookId: '' });
  const [busy, setBusy] = useState(false);

  const loadBooks = () => api('/books?available=true&limit=50').then((d) => setBooks(d.books));

  useEffect(() => {
    api('/users?role=member').then(setMembers).catch(() => {});
    loadBooks().catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const loan = await api('/loans', { method: 'POST', body: form });
      setForm({ userId: '', bookId: '' });
      await loadBooks();
      onDone(`Checked out "${loan.Book.title}" to ${loan.User.name}, due ${formatDate(loan.dueDate)}.`);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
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
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name} ({m.email})</option>
            ))}
          </select>
        </div>
        <div className="min-w-0 flex-1 basis-64">
          <label className="label" htmlFor="book">Book</label>
          <select id="book" required className="input" value={form.bookId} onChange={(e) => setForm({ ...form, bookId: e.target.value })}>
            <option value="">Select available book…</option>
            {books.map((b) => (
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
  const [loans, setLoans] = useState(null);
  const feedback = useFeedback();

  const load = () =>
    api(`/loans${status ? `?status=${status}` : ''}`)
      .then(setLoans)
      .catch((err) => feedback.setError(err.message));

  useEffect(() => {
    setLoans(null);
    load();
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const renew = (loan) =>
    feedback.run(
      () => api(`/loans/${loan.id}/renew`, { method: 'PATCH' }),
      (updated) => `Renewed "${loan.Book.title}". New due date: ${formatDate(updated.dueDate)}.`,
      { key: loan.id, reload: load }
    );
  const checkIn = (loan) =>
    feedback.run(
      () => api(`/loans/${loan.id}/return`, { method: 'PATCH' }),
      (updated) => `Checked in "${loan.Book.title}".${updated.fine ? ` Late fine: ₹${updated.fine}.` : ''}`,
      { key: loan.id, reload: load }
    );

  const showMessage = (msg) => {
    feedback.setError('');
    feedback.setNotice(msg);
    load();
  };

  return (
    <>
      <PageHeader
        title={isStaff ? 'Loans' : 'My loans'}
        subtitle={isStaff ? 'Check out, renew and check in books' : 'Books are lent for 14 days and can be renewed twice. Late returns are fined ₹10 per day.'}
      />

      {isStaff && <CheckoutForm onDone={showMessage} onError={feedback.setError} />}

      <Feedback {...feedback} />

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
          {loans && <span className="text-sm whitespace-nowrap text-muted">{plural(loans.length, 'loan')}</span>}
        </div>
        {!loans ? (
          <Spinner />
        ) : loans.length === 0 ? (
          <Empty title="No loans to show">
            {isStaff ? 'Loans matching this filter will appear here.' : (
              <>Find something to read in the <Link to="/books" className="font-semibold text-brand hover:underline">catalogue</Link>.</>
            )}
          </Empty>
        ) : (
          <>
            {/* Phones: one card per loan, so the actions are never past a scroll edge */}
            <ul className="divide-y divide-line md:hidden">
              {loans.map((loan) => (
                <li key={loan.id} className="flex gap-3 p-4">
                  <Cover book={loan.Book} className="h-16 w-11 shrink-0" compact />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{loan.Book.title}</p>
                    <p className="text-sm text-muted">{loan.Book.author}</p>
                    {isStaff && <p className="mt-1 text-sm">{loan.User.name}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <LoanStatus loan={loan} />
                      <span className="tabular-nums">
                        {loan.returnedAt ? `Returned ${formatDate(loan.returnedAt)}` : `Due ${formatDate(loan.dueDate)}`}
                      </span>
                      {loan.fine > 0 && <Fine amount={loan.fine} />}
                    </div>
                    {!loan.returnedAt && (
                      <div className="mt-3 flex gap-2">
                        <LoanActions loan={loan} isStaff={isStaff} busy={feedback.busy === loan.id} onRenew={renew} onCheckIn={checkIn} />
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto md:block">
              <table className="table min-w-[720px]">
                <thead>
                  <tr>
                    <th>Title</th>
                    {isStaff && <th>Member</th>}
                    <th>Checked out</th>
                    <th>Due</th>
                    <th>Renewals</th>
                    <th>Status</th>
                    <th>Fine</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {loans.map((loan) => (
                    <tr key={loan.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <Cover book={loan.Book} className="h-12 w-8 shrink-0" compact />
                          <div className="min-w-0">
                            <span className="font-semibold text-ink">{loan.Book.title}</span>
                            <span className="block text-sm text-muted">{loan.Book.author}</span>
                          </div>
                        </div>
                      </td>
                      {isStaff && (
                        <td><MemberCell user={loan.User} /></td>
                      )}
                      <td className="whitespace-nowrap">{formatDate(loan.borrowedAt)}</td>
                      <td className="whitespace-nowrap">{loan.returnedAt ? <span className="text-muted">Returned {formatDate(loan.returnedAt)}</span> : formatDate(loan.dueDate)}</td>
                      <td className="tabular-nums">{loan.renewals} of {MAX_RENEWALS}</td>
                      <td><LoanStatus loan={loan} /></td>
                      <td><Fine amount={loan.fine} /></td>
                      <td className="whitespace-nowrap text-right">
                        {!loan.returnedAt && (
                          <div className="flex justify-end gap-1.5">
                            <LoanActions loan={loan} isStaff={isStaff} busy={feedback.busy === loan.id} onRenew={renew} onCheckIn={checkIn} />
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  );
}
