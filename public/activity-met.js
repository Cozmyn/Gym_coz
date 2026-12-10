// Selected, versioned subset of 2024 Adult Compendium (adults 19–59).
// Values are population estimates, not individual calorimetry. Labels are original translations.
export const MET_VERSION='adult-compendium-2024-v1';
export const SOURCES=Object.freeze({
 walking:'https://pacompendium.com/walking/',running:'https://pacompendium.com/running/',cycling:'https://pacompendium.com/bicycling/',conditioning:'https://pacompendium.com/conditioning-exercise/',water:'https://pacompendium.com/water-activities/',sports:'https://pacompendium.com/sports/'
});
const group=(id,label,category,gps,maxKmh,variants)=>Object.freeze({id,label,category,gps,maxKmh,variants:Object.freeze(variants.map(([id,label,code,met])=>Object.freeze({id,label,code,met,source:code?SOURCES[category]:null})))});
export const ACTIVITIES=Object.freeze([
 group('walk','Mers','walking',true,15,[['moderate','Moderat (4,5–5,5 km/h)','17190',3.8],['slow','Lent (3,2–3,9 km/h)','17152',2.8],['brisk','Rapid (5,6–6,3 km/h)','17200',4.8],['leisure','Plimbare','17160',3.5]]),
 group('run','Alergare','running',true,45,[['jog','Jogging, ritm ales','12020',7.5],['slow','6,4–6,8 km/h','12028',6.5],['steady','8–8,4 km/h','12030',8.5],['fast','9,7–10,1 km/h','12050',9.3],['self','Alergare, ritm ales','12145',10.5]]),
 group('hike','Drumeție','walking',true,15,[['normal','Teren variat, ritm normal','17082',5.3],['cross','Teren accidentat','17080',6],['pack','Cu rucsac','17012',7.8]]),
 group('nordic','Nordic walking','walking',true,15,[['moderate','Moderat','17302',4.3],['brisk','Rapid','17304',5.3]]),
 group('bike','Ciclism','cycling',true,85,[['leisure','Recreativ, sub 16 km/h','01010',4],['moderate','Moderat, ritm ales','01016',7],['vigorous','Intens, ritm ales','01017',9]]),
 group('treadmillwalk','Bandă de mers','walking',false,15,[['slow','3,2–3,9 km/h, 0% înclinație','17349',3],['moderate','4,8–5,5 km/h, 0% înclinație','17355',3.8],['brisk','5,6–6,3 km/h, 0% înclinație','17358',4.8]]),
 group('treadmill','Bandă de alergare','running',false,45,[['jog','Jogging, ritm ales (estimare fără înclinație)','12020',7.5],['steady','Alergare 8–8,4 km/h (fără înclinație)','12030',8.5],['fast','Alergare 9,7–10,1 km/h (fără înclinație)','12050',9.3]]),
 group('stationary','Bicicletă staționară','cycling',false,100,[['general','General','01200',6.8],['50w','50 W','01214',4],['100w','90–100 W','01220',6],['150w','126–150 W','01228',8]]),
 group('elliptical','Eliptică','conditioning',false,60,[['moderate','Moderat','02048',5],['vigorous','Intens','02049',9]]),
 group('swim','Înot','water',false,12,[['leisure','Recreativ, fără lungimi','18310',6],['freestyle','Craul lent','18240',5.8],['fast','Craul rapid','18230',9.8],['back','Spate recreativ','18255',4.8],['breast','Bras recreativ','18265',5.3]]),
 group('football','Fotbal','sports',false,40,[['casual','Recreativ','15610',7],['match','Competitiv','15605',9.5],['futsal','Futsal','15195',7.8]]),
 group('basketball','Baschet','sports',false,40,[['game','Meci','15040',8],['practice','Fără meci','15050',6],['shoot','Aruncări la coș','15070',5]]),
 group('tennis','Tenis','sports',false,35,[['moderate','Moderat','15675',6.8],['singles','Simplu','15690',8],['doubles','Dublu','15685',4.5]]),
 group('padel','Padel','sports',false,35,[['general','General – fără MET specific verificat',null,null]]),
 group('futnet','Tenis de picior','sports',false,35,[['general','General – fără MET specific verificat',null,null]]),
 group('pingpong','Ping-pong','sports',false,30,[['general','General','15660',4]]),
 group('badminton','Badminton','sports',false,35,[['casual','Recreativ','15030',5.5],['match','Competitiv','15020',7]]),
 group('volleyball','Volei','sports',false,35,[['casual','Recreativ','15720',3],['match','Competitiv indoor','15711',6],['beach','Pe nisip','15725',8]]),
 group('handball','Handbal','sports',false,40,[['team','Pe echipe','15330',8]]),
 group('squash','Squash','sports',false,35,[['general','General','15652',7.3]]),
 group('boxing','Box','sports',false,30,[['bag','Sac de box','15110',5.8],['spar','Sparring','15120',7.8]]),
 group('dance','Dans aerobic','conditioning',false,30,[['moderate','Moderat','02005',4.8],['vigorous','Intens','02006',8]]),
 group('yoga','Yoga','conditioning',false,15,[['general','General','02175',2.3],['power','Power yoga','02160',4]]),
 group('rowing','Canotaj / aparat de vâslit','conditioning',false,40,[['moderate','Ergometru sub 100 W','02071',5],['vigorous','Ergometru 100–149 W','02072',7.5]]),
 group('other','Alt sport','sports',false,100,[['general','Fără MET specific',null,null]])
]);
export const ACTIVITY_MAP=Object.freeze(Object.fromEntries(ACTIVITIES.map(a=>[a.id,a])));
export function variantFor(activity,variant){return ACTIVITY_MAP[activity]?.variants.find(v=>v.id===variant)??null}
export function activityName(r){return ACTIVITY_MAP[r.activity]?.label??'Activitate'}
export const GYM_CATEGORIES=Object.freeze({standard:{code:'02054',met:3.5,source:SOURCES.conditioning},vigorous:{code:'02050',met:6,source:SOURCES.conditioning},squat:{code:'02052',met:5,source:SOURCES.conditioning},bodyweight:{code:'02056',met:3,source:SOURCES.conditioning},hold:{code:'02024',met:2.8,source:SOURCES.conditioning}});
const holds=new Set(['ex35','ex36']),squats=new Set(['ex2','ex6','ex26','ex27']),body=new Set(['ex8','ex10','ex24','ex31','ex32','ex33','ex34','ex37','ex38','ex39','ex40','ex48','ex49']);
export function exerciseMet(id){if(!/^ex(?:[0-9]|[1-4][0-9])$/.test(id))return null;return GYM_CATEGORIES[holds.has(id)?'hold':squats.has(id)?'squat':body.has(id)?'bodyweight':'standard']}
