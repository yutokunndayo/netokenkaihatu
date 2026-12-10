import 'dotenv/config';

const pollInterval = Number(process.env.SSH_WORKER_POLL_INTERVAL_MS ?? 2000);

console.log('server-assistant SSH worker is ready (connections are disabled until configured)');

setInterval(() => {
  // Supabaseから許可済みジョブを取得する処理を次の段階で実装します。
}, pollInterval);
