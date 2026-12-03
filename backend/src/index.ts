import dotenv from 'dotenv';

dotenv.config();

import { createApp } from './app';
import { getJwtSecret } from './middleware/auth';

try {
  getJwtSecret();
} catch (err) {
  console.error(
    '❌ خطأ في إعدادات التشغيل:',
    err instanceof Error ? err.message : err
  );
  process.exit(1);
}

const app = createApp();
const port = Number(process.env.PORT || 4000);

app.listen(port, () => {
  console.log(`🚀 Arabity backend running on http://localhost:${port}`);
});
