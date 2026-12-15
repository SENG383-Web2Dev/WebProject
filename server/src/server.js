import './config.js';
import app from './app.js';
import { isMockMode } from './services/aiService.js';

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
  if (isMockMode()) {
    console.log('AI summaries use demo text. No Gemini requests will be sent.');
  } else if (!process.env.GEMINI_API_KEY?.trim()) {
    console.warn('Live summaries need GEMINI_API_KEY in server/.env. Restart after changing settings.');
  }
});
