import {randomUUID} from 'node:crypto';
import {createPool} from '../src/database.js';
import {createHostingInvitation} from '../src/profiles.js';
import {register,writeState} from '../src/repository.js';
import {hashPassword} from '../src/security.js';

function assertTestDatabase(){
 if(process.env.TEST_MYSQL!=='1'||process.env.NODE_ENV==='production'||process.env.DB_NAME!=='gym_test'||!['127.0.0.1','localhost'].includes(process.env.DB_HOST))throw Error('Isolated test database required');
}
export async function testInvitation(email){
 assertTestDatabase();
 const pool=createPool();
 try{return (await createHostingInvitation(pool,email)).code}finally{await pool.end()}
}
export async function createTestAccount(state=null){
 assertTestDatabase();
 const pool=createPool(),password='browser-password-2026',user={id:randomUUID(),email:randomUUID()+'@test.invalid',hash:await hashPassword(password)};
 try{
  await register(pool,user);
  if(state){const result=await writeState(pool,user.id,0,state);if(result.conflict)throw Error('Fixture revision conflict')}
  return {id:user.id,email:user.email,password};
 }finally{await pool.end()}
}
export async function loginTestAccount(page,user){
 await page.locator('#accountEmail').fill(user.email);
 await page.locator('#accountPassword').fill(user.password);
 await page.locator('#accountSubmit').click();
 await page.locator('#home').waitFor({state:'visible'});
 await page.locator('html[data-gym-ready=true]').waitFor({state:'attached'});
}
