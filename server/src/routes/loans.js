import { Router } from 'express';
import { Op } from 'sequelize';
import { sequelize } from '../db.js';
import { Book, Loan, User, LOAN_DAYS, MAX_ACTIVE_LOANS, addDays, calcFine, loanState } from '../models.js';
import { HttpError, isStaff } from '../auth.js';

const router = Router();

const include = [
  { model: Book, attributes: ['id', 'title', 'author', 'isbn'] },
  { model: User, attributes: ['id', 'name', 'email'] },
];

const withDetails = (id) => Loan.findByPk(id, { include });

// Loads an active loan the user may act on, locked until the transaction ends.
// Members may only act on their own loans; staff may act on anyone's.
async function lockActiveLoan(req, transaction, action) {
  const loan = await Loan.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
  if (!loan) throw new HttpError(404, 'Loan not found');
  if (!isStaff(req.user) && loan.userId !== req.user.id) throw new HttpError(403, `You can only ${action} your own loans`);
  if (loan.returnedAt) throw new HttpError(409, 'This loan has already been returned');
  return loan;
}

router.get('/', async (req, res) => {
  const where = {};
  if (!isStaff(req.user)) where.userId = req.user.id;
  else if (req.query.userId) where.userId = req.query.userId;
  if (req.query.bookId) where.bookId = req.query.bookId;

  const { status } = req.query;
  if (status === 'returned') where.returnedAt = { [Op.ne]: null };
  if (status === 'active') where.returnedAt = null;
  if (status === 'overdue') Object.assign(where, { returnedAt: null, dueDate: { [Op.lt]: new Date() } });

  const loans = await Loan.findAll({ where, include, order: [['borrowedAt', 'DESC']], limit: 200 });
  res.json(loans);
});

router.post('/', async (req, res) => {
  const { bookId } = req.body;
  // Members always borrow for themselves; staff may issue a book to any member
  const userId = isStaff(req.user) && req.body.userId ? Number(req.body.userId) : req.user.id;

  const loan = await sequelize.transaction(async (transaction) => {
    const borrower = await User.findByPk(userId, { transaction });
    if (!borrower) throw new HttpError(404, 'Member not found');

    // Row lock prevents two concurrent borrows from taking the last copy
    const book = await Book.findByPk(bookId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!book) throw new HttpError(404, 'Book not found');
    if (book.availableCopies < 1) throw new HttpError(409, 'No copies of this book are currently available');

    const active = await Loan.findAll({ where: { userId, returnedAt: null }, transaction });
    if (active.some((l) => l.bookId === book.id)) throw new HttpError(409, 'This book is already borrowed by the member');
    if (active.length >= MAX_ACTIVE_LOANS) {
      throw new HttpError(409, `Borrowing limit reached (${MAX_ACTIVE_LOANS} books at a time)`);
    }

    await book.decrement('availableCopies', { transaction });
    return Loan.create(
      { userId, bookId: book.id, dueDate: addDays(new Date(), LOAN_DAYS) },
      { transaction }
    );
  });

  res.status(201).json(await withDetails(loan.id));
});

router.patch('/:id/return', async (req, res) => {
  await sequelize.transaction(async (transaction) => {
    const loan = await lockActiveLoan(req, transaction, 'return');
    const returnedAt = new Date();
    await loan.update({ returnedAt, fine: calcFine(loan.dueDate, returnedAt) }, { transaction });
    await Book.increment('availableCopies', { where: { id: loan.bookId }, transaction });
  });

  res.json(await withDetails(req.params.id));
});

router.patch('/:id/renew', async (req, res) => {
  // Locked like return, so two renewals at once cannot both slip under the limit
  await sequelize.transaction(async (transaction) => {
    const loan = await lockActiveLoan(req, transaction, 'renew');
    const { renewBlocker } = loanState(loan);
    if (renewBlocker) throw new HttpError(409, renewBlocker);
    await loan.update({ dueDate: addDays(loan.dueDate, LOAN_DAYS), renewals: loan.renewals + 1 }, { transaction });
  });

  res.json(await withDetails(req.params.id));
});

export default router;
