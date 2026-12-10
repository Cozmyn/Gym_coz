// Pure geometry and conservative filtering. No network or permissions in this module.
export const MAX_POINTS=3000,MAX_GAP_MS=30000,MIN_INTERVAL_MS=4000,MAX_ACCURACY=40;
const rad=n=>n*Math.PI/180;
export function metres(a,b){const dlat=rad(b.lat-a.lat),dlon=rad(b.lon-a.lon);const h=Math.sin(dlat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dlon/2)**2;return 6371008.8*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))))}
export function validPoint(p){return !!p&&Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lon)&&Math.abs(p.lon)<=180&&Number.isSafeInteger(p.t)&&p.t>=0&&Number.isFinite(p.accuracy)&&p.accuracy>=0&&p.accuracy<=MAX_ACCURACY&&typeof p.break==='boolean'}
export function positionPoint(position,broken=false){const c=position.coords;return {lat:Math.round(c.latitude*1e6)/1e6,lon:Math.round(c.longitude*1e6)/1e6,t:Math.round(position.timestamp),accuracy:Math.round(c.accuracy*10)/10,break:!!broken}}
export function acceptPoint(points,p,maxKmh,forceBreak=false){
 if(!validPoint(p)||points.length>=MAX_POINTS)return {accepted:false,reason:points.length>=MAX_POINTS?'limit':'accuracy'};
 const last=points.at(-1);if(last&&p.t<=last.t)return {accepted:false,reason:'order'};
 const gap=last?p.t-last.t:0;if(last&&gap<MIN_INTERVAL_MS&&!forceBreak)return {accepted:false,reason:'interval'};
 const broken=!last||forceBreak||p.break||gap>MAX_GAP_MS;
 if(last&&!broken){const d=metres(last,p);if(d/(gap/1000)*3.6>maxKmh)return {accepted:false,reason:'speed'};if(d<Math.max(3,Math.max(last.accuracy,p.accuracy)*.35)&&gap<15000)return {accepted:false,reason:'jitter'}}
 return {accepted:true,point:{...p,break:broken}};
}
export function routeMetrics(points,maxKmh){
 let distance=0,segments=0,gaps=0,seconds=0,rejected=0;
 for(let i=0;i<points.length;i++){const p=points[i],last=points[i-1];if(!validPoint(p)||last&&p.t<=last.t)throw Error('Traseu GPS invalid.');if(!last||p.break||p.t-last.t>MAX_GAP_MS){segments++;if(last)gaps++;continue}const dt=(p.t-last.t)/1000,d=metres(last,p);if(d/dt*3.6>maxKmh){gaps++;segments++;rejected++;continue}if(d>=Math.max(3,Math.max(last.accuracy,p.accuracy)*.35))distance+=d;seconds+=dt}
 return {distanceKm:Math.round(distance)/1000,segments,gaps,rejected,coveredSeconds:Math.round(seconds)};
}
// Local polyline projection, not a third-party map. Do not join interrupted segments.
export function routePaths(points,width=320,height=180){if(!points.length)return [];const base=points[0],xy=points.map(p=>({x:(p.lon-base.lon)*Math.cos(rad(base.lat)),y:p.lat-base.lat,break:p.break}));const loX=Math.min(...xy.map(p=>p.x)),hiX=Math.max(...xy.map(p=>p.x)),loY=Math.min(...xy.map(p=>p.y)),hiY=Math.max(...xy.map(p=>p.y)),scale=Math.min((width-24)/Math.max(hiX-loX,1e-8),(height-24)/Math.max(hiY-loY,1e-8));const paths=[];for(const p of xy){if(p.break||!paths.length)paths.push([]);paths.at(-1).push((width/2+(p.x-(loX+hiX)/2)*scale).toFixed(1)+','+(height/2-(p.y-(loY+hiY)/2)*scale).toFixed(1))}return paths.map(p=>p.join(' '))}
