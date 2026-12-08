import { useState } from 'react';
import { isPastDue } from '../api';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Inbox, X } from 'lucide-react';

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted" role="status">
      <span className="size-4 animate-spin rounded-full border-2 border-line border-t-brand motion-reduce:animate-none" />
      {label}
    </div>
  );
}

export function Alert({ children, type = 'error', onClose }) {
  if (!children) return null;
  const success = type === 'success';
  const Icon = success ? CheckCircle2 : AlertCircle;
  return (
    <div
      role="alert"
      className={`mb-4 flex items-start gap-2.5 rounded-[5px] border-l-4 px-3.5 py-3 text-sm ${
        success ? 'border-brand bg-brand-soft text-brand-dark' : 'border-danger bg-danger-soft text-danger'
      }`}
    >
      <Icon className="mt-px size-4 shrink-0" />
      <span className="flex-1">{children}</span>
      {onClose && (
        <button onClick={onClose} className="opacity-60 hover:opacity-100" aria-label="Dismiss">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

export function Feedback({ error, notice, setError, setNotice }) {
  return (
    <>
      <Alert onClose={() => setError('')}>{error}</Alert>
      <Alert type="success" onClose={() => setNotice('')}>{notice}</Alert>
    </>
  );
}

export function Empty({ title = 'Nothing here yet', children }) {
  return (
    <div className="flex flex-col items-center px-4 py-14 text-center">
      <Inbox className="mb-3 size-6 text-muted/70" strokeWidth={1.5} />
      <p className="text-lg font-semibold text-ink">{title}</p>
      {children && <p className="mt-1 text-sm text-muted">{children}</p>}
    </div>
  );
}

export function SectionHeader({ title, subtitle, children }) {
  return (
    <div className="flex items-center justify-between border-b border-line px-5 py-4">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
      <div>
        <h1 className="text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-[65ch] text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export const isOverdue = (loan) => !loan.returnedAt && isPastDue(loan.dueDate);

export function LoanStatus({ loan }) {
  if (loan.returnedAt) return <span className="badge badge-gray">Returned</span>;
  if (isOverdue(loan)) return <span className="badge badge-red">Overdue</span>;
  return <span className="badge badge-green">On loan</span>;
}

export function Avatar({ name, className = 'size-9 text-sm', light }) {
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <span className={`${className} inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${light ? 'bg-white/15 text-white' : 'bg-brand-soft text-brand'}`}>
      {initials}
    </span>
  );
}

export function MemberCell({ user }) {
  return (
    <div className="flex items-center gap-2.5">
      <Avatar name={user.name} className="size-7 text-[11px]" />
      <div>
        {user.name}
        <span className="block text-xs text-muted">{user.email}</span>
      </div>
    </div>
  );
}

export const Fine = ({ amount }) =>
  amount ? <span className="font-medium text-danger">₹{amount}</span> : <span className="text-muted">—</span>;

export function PasswordInput({ id, ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={visible ? 'text' : 'password'} className="input pr-10" {...props} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted hover:text-ink"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-controls={id}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

// One colour per category; new categories fall back to grey
const CATEGORY_COLORS = {
  Biography: 'bg-violet-100 text-violet-900',
  'Computer Science': 'bg-sky-100 text-sky-900',
  Finance: 'bg-emerald-100 text-emerald-900',
  History: 'bg-orange-100 text-orange-900',
  Literature: 'bg-rose-100 text-rose-900',
  Programming: 'bg-indigo-100 text-indigo-900',
  Science: 'bg-teal-100 text-teal-900',
  'Self Help': 'bg-amber-100 text-amber-900',
  'Software Engineering': 'bg-blue-100 text-blue-900',
  'Web Development': 'bg-fuchsia-100 text-fuchsia-900',
};

export const categoryColor = (category) => CATEGORY_COLORS[category] || 'bg-slate-100 text-slate-900';

// Covers come from Open Library by ISBN; books without one get a tinted placeholder
export function Cover({ book, className = 'aspect-[2/3] w-full', compact = false }) {
  const [failed, setFailed] = useState(false);
  const isbn = book.isbn?.replace(/-/g, '');
  if (failed || !isbn) {
    return (
      <div className={`${className} flex flex-col justify-end gap-2 rounded-[3px] p-3 ${categoryColor(book.category)} ${compact ? 'p-0' : ''}`}>
        {!compact && <span className="line-clamp-4 text-sm font-semibold leading-snug">{book.title}</span>}
      </div>
    );
  }
  return (
    <img
      src={`https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`}
      alt={`Cover of ${book.title}`}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${className} rounded-[3px] bg-subtle object-cover`}
    />
  );
}

export function Logo({ light }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={`flex h-9 w-7 items-end justify-center rounded-[2px] border-l-4 pb-1 ${light ? 'border-white/40 bg-white/15' : 'border-brand-dark bg-brand'}`}>
        <span className="h-0.5 w-3 bg-white/70" />
      </span>
      <span className={`text-lg font-bold ${light ? 'text-white' : 'text-ink'}`}>City Library</span>
    </div>
  );
}
