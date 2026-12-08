import { Logo } from './ui';

const FEATURES = [
  'Search books by title, author or ISBN',
  'Borrow, renew and return books',
  'Separate views for admins, librarians and members',
];

export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="flex min-h-screen bg-page">
      <aside className="hidden w-[44%] max-w-xl flex-col justify-between bg-brand-dark p-10 text-white lg:flex">
        <Logo light />
        <div>
          <h2 className="text-3xl font-bold text-white">Your library, in one place.</h2>
          <ul className="mt-6 list-disc space-y-2 pl-5 text-white/80">
            {FEATURES.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/60">Library Management System</p>
      </aside>

      <main className="flex flex-1 items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-10 lg:hidden"><Logo /></div>
          <h1 className="text-3xl">{title}</h1>
          <p className="mt-1 mb-7 text-muted">{subtitle}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
