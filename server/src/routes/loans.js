import { Router } from 'express';
import { borrow, listLoans, renew, returnLoan } from '../lending.js';

// HTTP adapter for the Lending module
const router = Router();

router.get('/', async (req, res) => {
  const { userId, bookId, status } = req.query;
  res.json(await listLoans(req.user, { userId, bookId, status }));
});

router.post('/', async (req, res) => {
  res.status(201).json(await borrow(req.user, { bookId: req.body.bookId, memberId: req.body.userId }));
});

router.patch('/:id/return', async (req, res) => {
  res.json(await returnLoan(req.user, req.params.id));
});

router.patch('/:id/renew', async (req, res) => {
  res.json(await renew(req.user, req.params.id));
});

export default router;
