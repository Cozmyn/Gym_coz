import './config.js';
import { createPool } from './database.js';
import { createHostingInvitation } from './profiles.js';

if (process.argv.length !== 3) {
  console.error('Usage: npm run account:invite -- email@example.com');
  process.exit(1);
}
const pool = createPool();
try {
  const invite = await createHostingInvitation(pool, process.argv[2]);
  console.log('Private invitation for ' + invite.email + ' (valid 48 hours):');
  console.log(invite.code);
  console.log('After registration, use npm run account:admin to grant administrator access if needed.');
} catch (e) {
  console.error('Cannot create invitation:', e.status ? e.message : 'Check database and migration.');
  process.exitCode = 1;
} finally {
  await pool.end();
}
