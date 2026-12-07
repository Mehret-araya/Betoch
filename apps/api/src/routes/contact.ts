import { Router } from 'express';
import { z } from 'zod';
import { ContactMessage } from '../models/ContactMessage.js';
import { asyncHandler } from '../middleware/errors.js';

export const contactRouter = Router();

export const contactInput = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  subject: z.string().trim().min(4).max(160),
  message: z.string().trim().min(20).max(3000),
  website: z.string().max(200).optional(),
});

contactRouter.post('/', asyncHandler(async (req, res) => {
  const input = contactInput.parse(req.body);
  // Honeypot: answer successfully to automated submissions without storing them.
  if (input.website?.trim()) {
    res.status(202).json({ message: 'Thanks for reaching out. The Betoch team will review your note.' });
    return;
  }
  const contact = await ContactMessage.create({ name: input.name, email: input.email, subject: input.subject, message: input.message });
  res.status(201).json({ message: 'Thanks for reaching out. The Betoch team will review your note.', id: contact._id });
}));
