import {loadEnvFile} from 'node:process';
import {fileURLToPath} from 'node:url';
try{loadEnvFile(fileURLToPath(new URL('../.env',import.meta.url)))}catch(e){if(e.code!=='ENOENT')throw e}
export function config(env=process.env){
 const production=env.NODE_ENV==='production',url=new URL(env.APP_ORIGIN||'http://localhost:3000');
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('APP_ORIGIN must be the exact origin without a path');
 if(production&&(!env.APP_ORIGIN||url.protocol!=='https:'))throw Error('HTTPS APP_ORIGIN is required in production');
 if(production&&env.SIGNUP_TOKEN&&env.SIGNUP_TOKEN.length<32)throw Error('SIGNUP_TOKEN must have at least 32 characters in production');
 const port=Number(env.PORT||3000);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
 const rawSpotifyId=(env.SPOTIFY_CLIENT_ID||'').trim();
 // Optional integration: a missing or invalid Client ID must not take Gym offline.
 const spotifyClientId=/^[a-f0-9]{32}$/i.test(rawSpotifyId)?rawSpotifyId:'';
 const spotify={status:spotifyClientId?'configured':rawSpotifyId?'invalid':'missing',clientId:spotifyClientId,redirectUri:url.origin+'/'};
 return {spotify,production,origin:url.origin,port,host:env.HOST||(production?'127.0.0.1':'0.0.0.0'),signupToken:env.SIGNUP_TOKEN||''};
}
