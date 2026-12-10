import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

const rootEnvPath = fileURLToPath(new URL('../../../.env', import.meta.url));
dotenv.config({ path: rootEnvPath, quiet: true });

const { app } = await import('./app.js');

const port = Number(process.env.PORT ?? 3001);

app.listen(port, () => {
  console.log(`server-assistant API listening on http://localhost:${port}`);
});
