import { Router } from 'express';
import { Op } from 'sequelize';
import { Book, Loan, User, HAS_COPY_ON_SHELF, loanState } from '../models.js';
import { HttpError, allow } from '../auth.js';
import { updateBook } from '../lending.js';

const router = Router();
const FIELDS = ['title', 'author', 'isbn', 'category', 'publishedYear', 'totalCopies'];

const pick = (body) => Object.fromEntries(FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));

async function findBook(id) {
  const book = await Book.findByPk(id);
  if (!book) throw new HttpError(404, 'Book not found');
  return book;
}

router.get('/', async (req, res) => {
  const { q, category, available } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));

  const where = {};
  if (q) {
    const like = { [Op.like]: `%${q}%` };
    where[Op.or] = [{ title: like }, { author: like }, { isbn: like }];
  }
  if (category) where.category = category;
  if (available === 'true') where[Op.and] = [HAS_COPY_ON_SHELF];

  const { rows, count } = await Book.findAndCountAll({
    where,
    order: [['title', 'ASC']],
    limit,
    offset: (page - 1) * limit,
  });
  res.json({ books: rows, total: count, page, pages: Math.max(1, Math.ceil(count / limit)) });
});

router.get('/categories', async (req, res) => {
  const rows = await Book.findAll({ attributes: ['category'], group: ['category'], order: [['category', 'ASC']] });
  res.json(rows.map((r) => r.category));
});

router.get('/:id', async (req, res) => {
  const book = await findBook(req.params.id);
  const active = await Loan.findAll({
    where: { bookId: book.id, returnedAt: null },
    attributes: ['id', 'userId', 'borrowedAt', 'dueDate', 'renewals'],
    include: [{ model: User, attributes: ['name'] }],
    order: [['dueDate', 'ASC']],
  });
  const mine = active.find((l) => l.userId === req.user.id);
  const { status, renewalsLeft, canRenew } = mine ? loanState(mine) : {};

  res.json({
    ...book.toJSON(),
    // Earliest date a copy should come back, only useful when the shelf is empty
    nextDueBack: book.get('availableCopies') === 0 ? (active[0]?.dueDate ?? null) : null,
    myLoan: mine ? { id: mine.id, dueDate: mine.dueDate, status, renewalsLeft, canRenew } : null,
    // Names only: contact details stay visible to staff alone
    borrowers: active.map((l) => ({ name: l.User.name, borrowedAt: l.borrowedAt, dueDate: l.dueDate, status: loanState(l).status })),
  });
});

router.post('/', allow('manageCatalogue'), async (req, res) => {
  const { id } = await Book.create(pick(req.body));
  res.status(201).json(await Book.findByPk(id));
});

router.put('/:id', allow('manageCatalogue'), async (req, res) => {
  res.json(await updateBook(req.params.id, pick(req.body)));
});

router.delete('/:id', allow('manageCatalogue'), async (req, res) => {
  const book = await findBook(req.params.id);
  if (await Loan.count({ where: { bookId: book.id } })) {
    throw new HttpError(409, 'This book has borrowing history and cannot be deleted');
  }
  await book.destroy();
  res.status(204).end();
});

export default router;
