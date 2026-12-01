// M8 Prompt for a parent's weekly summary (FR-M8-02, FR-M8-06)
import { SUMMARY_RULES } from './rules.js';

export const PARENT_INSTRUCTIONS = `You write a short weekly summary for a parent about their child's week in a child development app.
Write warmly, in plain everyday language without professional terms.
Say which tasks the child finished and which are still open, mention the scheduled events, pass on what the specialists observed in simple words, and point out what went well.
Keep it under 150 words, in one or two short paragraphs.

${SUMMARY_RULES}`;
