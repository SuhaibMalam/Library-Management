// Client side of the Lending module: the only place that knows the loan endpoints.
// Each call resolves to the notice to show the user, ready for useFeedback().run.
import { api, formatDate } from './api';

// Staff pass memberId to lend to a member; members borrow for themselves.
export async function borrow(bookId, memberId) {
  const loan = await api('/loans', { method: 'POST', body: { bookId, userId: memberId } });
  const to = memberId ? loan.User.name : 'you';
  return `"${loan.Book.title}" is checked out to ${to}. Due back ${formatDate(loan.dueDate)}.`;
}

export async function renew(loanId) {
  const loan = await api(`/loans/${loanId}/renew`, { method: 'PATCH' });
  return `Renewed "${loan.Book.title}". New due date: ${formatDate(loan.dueDate)}.`;
}

export async function returnLoan(loanId) {
  const loan = await api(`/loans/${loanId}/return`, { method: 'PATCH' });
  return `Returned "${loan.Book.title}".${loan.fine ? ` Late fine: ₹${loan.fine}.` : ''}`;
}
