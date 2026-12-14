// Stop writers and make a private, verified database backup before applying.
import {createPool,transaction} from './database.js';
import {digest} from './security.js';
import {withoutLocation} from '../public/sport-model.js';
const args=process.argv.slice(2);
if(args.length&&!(args.length===1&&args[0]==='--backup-confirmed'))throw Error('Use no arguments for a dry run, or --backup-confirmed after a verified backup.');
const apply=args[0]==='--backup-confirmed',pool=createPool();
try{
 const result=await transaction(pool,async c=>{
  const [rows]=await c.execute("SELECT user_id,activity_id,payload,route_json FROM sport_activities WHERE deleted_at IS NULL"+(apply?' FOR UPDATE':''));
  let activities=0;
  for(const row of rows){
   const original=JSON.parse(row.payload),clean=withoutLocation(original),payload=JSON.stringify(clean);
   if(payload===JSON.stringify(original)&&row.route_json==='[]')continue;
   activities++;
   if(apply)await c.execute("UPDATE sport_activities SET payload=?,route_json='[]',digest=? WHERE user_id=? AND activity_id=?",[payload,digest(payload),row.user_id,row.activity_id]);
  }
  const [[locations]]=await c.execute('SELECT COUNT(*) AS n FROM integrity_locations');
  const [[deleted]]=await c.execute("SELECT COUNT(*) AS n FROM sport_activities WHERE deleted_at IS NOT NULL AND route_json<>'[]'");
  if(apply){
   await c.execute('DELETE FROM integrity_locations');
   await c.execute("UPDATE sport_activities SET route_json='[]' WHERE deleted_at IS NOT NULL AND route_json<>'[]'");
  }
  return {activities,verificationLocations:Number(locations.n),deletedRoutes:Number(deleted.n)};
 });
 console.log(JSON.stringify({mode:apply?'applied':'dry-run',...result}));
}finally{await pool.end()}
