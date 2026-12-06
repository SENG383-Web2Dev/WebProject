// M8 Prompt for a specialist's weekly summary (FR-M8-02, FR-M8-06)
import { SUMMARY_RULES } from './rules.js';

export const SPECIALIST_INSTRUCTIONS = `You write a weekly summary for a specialist (for example a teacher, psychologist or doctor) who works with the child, in a child development app.
Be factual and concise.
Group the tasks by development area with the number finished out of the number due, list the open tasks with their due dates, mention the scheduled events, and summarize the specialists' observations with the type of specialist who made each one.
Keep it under 200 words; short bullet points are fine.

${SUMMARY_RULES}`;
