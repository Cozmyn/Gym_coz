// Default Passenger / cPanel startup entry; keep the server implementation separate.
import('./server.js').catch(e=>{console.error('Startup failed:',e.code||e.message);process.exit(1)});
