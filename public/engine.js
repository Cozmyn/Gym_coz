import {extraExercises} from './catalog.js';
export const library=[
  {
    "id": "ex0",
    "name": "Leg Press",
    "ro": "Presă pentru picioare",
    "muscles": "Cvadricepși · Fesieri",
    "sets": 2,
    "min": 10,
    "max": 12,
    "rest": 120,
    "pose": "machine",
    "equipment": "Presă",
    "perSide": false,
    "work": 0,
    "transition": 30,
    "prepare": 0,
    "step": 2.5
  },
  {
    "id": "ex1",
    "name": "Chest Supported Row",
    "ro": "Ramat cu sprijin pe piept",
    "muscles": "Spate · Biceps",
    "sets": 3,
    "min": 10,
    "max": 12,
    "rest": 90,
    "pose": "row",
    "equipment": "Aparat / gantere",
    "perSide": false,
    "work": 0,
    "transition": 30,
    "prepare": 0,
    "step": 2.5
  },
  {
    "id": "ex2",
    "name": "Romanian Deadlift",
    "ro": "Îndreptări românești",
    "muscles": "Femurali · Fesieri",
    "sets": 2,
    "min": 10,
    "max": 10,
    "rest": 120,
    "pose": "hinge",
    "equipment": "Haltere / gantere",
    "perSide": false,
    "work": 0,
    "transition": 30,
    "prepare": 0,
    "step": 2.5
  },
  {
    "id": "ex3",
    "name": "Chest Press",
    "ro": "Împins la piept",
    "muscles": "Pectorali · Triceps",
    "sets": 2,
    "min": 10,
    "max": 12,
    "rest": 90,
    "pose": "press",
    "equipment": "Aparat",
    "perSide": false,
    "work": 0,
    "transition": 30,
    "prepare": 0,
    "step": 2.5
  },
  {
    "id": "ex4",
    "name": "Seated Leg Curl",
    "ro": "Flexii femurali la aparat",
    "muscles": "Femurali",
    "sets": 2,
    "min": 12,
    "max": 15,
    "rest": 90,
    "pose": "machine",
    "equipment": "Aparat",
    "perSide": false,
    "work": 0,
    "transition": 30,
    "prepare": 0,
    "step": 2.5
  },
  {
    "id": "ex5",
    "name": "Pallof Press",
    "ro": "Împins Pallof",
    "muscles": "Abdomen · Oblici",
    "sets": 2,
    "min": 12,
    "max": 12,
    "rest": 60,
    "pose": "press",
    "equipment": "Cablu",
    "perSide": true,
    "work": 0,
    "transition": 30,
    "prepare": 0,
    "step": 2.5
  },
  {
    "id": "ex6",
    "name": "Goblet Squat la bancă",
    "ro": "Genuflexiuni goblet la bancă",
    "muscles": "Cvadricepși · Fesieri",
    "sets": 2,
    "min": 10,
    "max": 10,
    "rest": 90,
    "pose": "squat",
    "equipment": "Ganteră / bancă",
    "perSide": false,
    "work": 0,
    "transition": 30,
    "prepare": 0,
    "step": 2.5
  },
  {
    "id": "ex7",
    "name": "Lat Pulldown",
    "ro": "Tracțiuni la helcometru",
    "muscles": "Spate · Biceps",
    "sets": 2,
    "min": 10,
    "max": 12,
    "rest": 90,
    "pose": "pull",
    "equipment": "Helcometru",
    "perSide": false,
    "work": 0,
    "transition": 30,
    "prepare": 0,
    "step": 2.5
  },
  {
    "id": "ex8",
    "name": "Glute Bridge",
    "ro": "Podul fesier",
    "muscles": "Fesieri · Femurali",
    "sets": 2,
    "min": 12,
    "max": 12,
    "rest": 75,
    "pose": "bridge",
    "equipment": "Saltea",
    "perSide": false,
    "work": 0,
    "transition": 30,
    "prepare": 0,
    "step": 2.5
  },
  {
    "id": "ex9",
    "name": "Calf Raises",
    "ro": "Ridicări pe vârfuri",
    "muscles": "Gambe",
    "sets": 2,
    "min": 15,
    "max": 15,
    "rest": 60,
    "pose": "stand",
    "equipment": "Aparat / gantere",
    "perSide": false,
    "work": 0,
    "transition": 30,
    "prepare": 0,
    "step": 2.5
  },
  {
    "id": "ex10",
    "name": "Dead Bug",
    "ro": "Dead Bug",
    "muscles": "Abdomen",
    "sets": 2,
    "min": 10,
    "max": 10,
    "rest": 60,
    "pose": "bridge",
    "equipment": "Saltea",
    "perSide": true,
    "work": 0,
    "transition": 30,
    "prepare": 0,
    "step": 2.5
  }
];
library.push(...extraExercises);
export const plans={
  "A": [
    {
      "id": "ex0",
      "name": "Leg Press",
      "ro": "Presă pentru picioare",
      "muscles": "Cvadricepși · Fesieri",
      "sets": 2,
      "min": 10,
      "max": 12,
      "rest": 120,
      "pose": "machine",
      "equipment": "Presă",
      "perSide": false,
      "work": 0,
      "transition": 30,
      "prepare": 0,
      "step": 2.5
    },
    {
      "id": "ex1",
      "name": "Chest Supported Row",
      "ro": "Ramat cu sprijin pe piept",
      "muscles": "Spate · Biceps",
      "sets": 3,
      "min": 10,
      "max": 12,
      "rest": 90,
      "pose": "row",
      "equipment": "Aparat / gantere",
      "perSide": false,
      "work": 0,
      "transition": 30,
      "prepare": 0,
      "step": 2.5
    },
    {
      "id": "ex2",
      "name": "Romanian Deadlift",
      "ro": "Îndreptări românești",
      "muscles": "Femurali · Fesieri",
      "sets": 2,
      "min": 10,
      "max": 10,
      "rest": 120,
      "pose": "hinge",
      "equipment": "Haltere / gantere",
      "perSide": false,
      "work": 0,
      "transition": 30,
      "prepare": 0,
      "step": 2.5
    },
    {
      "id": "ex3",
      "name": "Chest Press",
      "ro": "Împins la piept",
      "muscles": "Pectorali · Triceps",
      "sets": 2,
      "min": 10,
      "max": 12,
      "rest": 90,
      "pose": "press",
      "equipment": "Aparat",
      "perSide": false,
      "work": 0,
      "transition": 30,
      "prepare": 0,
      "step": 2.5
    },
    {
      "id": "ex4",
      "name": "Seated Leg Curl",
      "ro": "Flexii femurali la aparat",
      "muscles": "Femurali",
      "sets": 2,
      "min": 12,
      "max": 15,
      "rest": 90,
      "pose": "machine",
      "equipment": "Aparat",
      "perSide": false,
      "work": 0,
      "transition": 30,
      "prepare": 0,
      "step": 2.5
    },
    {
      "id": "ex5",
      "name": "Pallof Press",
      "ro": "Împins Pallof",
      "muscles": "Abdomen · Oblici",
      "sets": 2,
      "min": 12,
      "max": 12,
      "rest": 60,
      "pose": "press",
      "equipment": "Cablu",
      "perSide": true,
      "work": 0,
      "transition": 30,
      "prepare": 0,
      "step": 2.5
    }
  ],
  "B": [
    {
      "id": "ex6",
      "name": "Goblet Squat la bancă",
      "ro": "Genuflexiuni goblet la bancă",
      "muscles": "Cvadricepși · Fesieri",
      "sets": 2,
      "min": 10,
      "max": 10,
      "rest": 90,
      "pose": "squat",
      "equipment": "Ganteră / bancă",
      "perSide": false,
      "work": 0,
      "transition": 30,
      "prepare": 0,
      "step": 2.5
    },
    {
      "id": "ex7",
      "name": "Lat Pulldown",
      "ro": "Tracțiuni la helcometru",
      "muscles": "Spate · Biceps",
      "sets": 2,
      "min": 10,
      "max": 12,
      "rest": 90,
      "pose": "pull",
      "equipment": "Helcometru",
      "perSide": false,
      "work": 0,
      "transition": 30,
      "prepare": 0,
      "step": 2.5
    },
    {
      "id": "ex8",
      "name": "Glute Bridge",
      "ro": "Podul fesier",
      "muscles": "Fesieri · Femurali",
      "sets": 2,
      "min": 12,
      "max": 12,
      "rest": 75,
      "pose": "bridge",
      "equipment": "Saltea",
      "perSide": false,
      "work": 0,
      "transition": 30,
      "prepare": 0,
      "step": 2.5
    },
    {
      "id": "ex3",
      "name": "Chest Press",
      "ro": "Împins la piept",
      "muscles": "Pectorali · Triceps",
      "sets": 2,
      "min": 12,
      "max": 12,
      "rest": 90,
      "pose": "press",
      "equipment": "Aparat",
      "perSide": false,
      "work": 0,
      "transition": 30,
      "prepare": 0,
      "step": 2.5
    },
    {
      "id": "ex9",
      "name": "Calf Raises",
      "ro": "Ridicări pe vârfuri",
      "muscles": "Gambe",
      "sets": 2,
      "min": 15,
      "max": 15,
      "rest": 60,
      "pose": "stand",
      "equipment": "Aparat / gantere",
      "perSide": false,
      "work": 0,
      "transition": 30,
      "prepare": 0,
      "step": 2.5
    },
    {
      "id": "ex10",
      "name": "Dead Bug",
      "ro": "Dead Bug",
      "muscles": "Abdomen",
      "sets": 2,
      "min": 10,
      "max": 10,
      "rest": 60,
      "pose": "bridge",
      "equipment": "Saltea",
      "perSide": true,
      "work": 0,
      "transition": 30,
      "prepare": 0,
      "step": 2.5
    }
  ]
};
export function timer(seconds,now,running=true){const ms=Math.max(0,seconds*1000);return {total:ms,left:ms,end:running?now+ms:null}}

export function remaining(t,now){return t?Math.max(0,t.end===null?t.left:t.end-now):0}

export function fresh(program,now,id){return {id,program,start:now,finished:null,items:plans[program].map((e,i)=>({...e,key:"slot"+i,skipped:false})),index:0,logs:[],phase:"ready",clock:null,phaseAt:now,pending:null,restLog:null,status:"active"}}

export function count(s,index=s.index){return s.logs.filter(l=>l.slot===s.items[index]?.key).length}

export function current(s){return s.items[s.index]}

export function setPhase(s,phase,seconds,now,running=true){s.phase=phase;s.phaseAt=now;s.clock=seconds===null?null:timer(seconds,now,running)}

export function advance(s,now){
  if(s.restLog!==null){const l=s.logs.find(x=>x.id===s.restLog);if(l)l.restActual=Math.max(0,Math.round((now-s.phaseAt)/1000));s.restLog=null}
  if(s.pending!==null){s.index=s.pending;s.pending=null}
  if(s.index>=s.items.length){s.finished=now;s.status=s.items.some(e=>e.skipped)?"partial":"completed";setPhase(s,"complete",null,now);return}
  if(current(s).prepare>0)setPhase(s,"prepare",current(s).prepare,now);
  else setPhase(s,"ready",null,now)
}

export function tick(s,now){
  if(!s.clock||s.clock.end===null||remaining(s.clock,now)>0)return false;
  const end=s.clock.end;
  if(s.phase==="work"){setPhase(s,"log",null,end)}
  else if(s.phase==="prepare"){setPhase(s,"ready",null,end)}
  else if(s.phase==="rest"||s.phase==="transition"){advance(s,end);if(s.phase==="prepare"&&remaining(s.clock,now)===0)tick(s,now)}
  return true
}

export function startWork(s,now){if(s.phase!=="ready")return;const e=current(s);if(e.work>0)setPhase(s,"work",e.work,now);else setPhase(s,"log",null,now)}

export function nextIndex(s){let i=s.index+1;while(i<s.items.length&&(s.items[i].skipped||count(s,i)>=s.items[i].sets))i++;return i}

export function record(s,input,now,id){
  tick(s,now);if(!["ready","work","log"].includes(s.phase))throw Error("Așteaptă finalul pauzei.");
  const e=current(s), values=validateSetInput(input);
  if(count(s)>=e.sets)throw Error("Seriile sunt deja completate.");
  s.logs.push({id,slot:e.key,exercise:e.id,name:e.name,number:count(s)+1,...values,timestamp:now,restActual:null});
  if(count(s)<e.sets){s.restLog=id;setPhase(s,"rest",e.rest,now);if(e.rest===0)advance(s,now)}
  else {s.pending=nextIndex(s);if(s.pending===s.items.length){advance(s,now)}else{setPhase(s,"transition",e.transition,now);if(e.transition===0)advance(s,now)}}
}

export function toggle(s,now){if(!s.clock)return;tick(s,now);if(!s.clock)return;const t=s.clock;if(t.end===null)t.end=now+t.left;else{t.left=remaining(t,now);t.end=null}}

export function adjust(s,seconds,now){if(!s.clock)return;const t=s.clock;const left=Math.max(0,remaining(t,now)+seconds*1000);t.total=Math.max(t.total,left);t.left=left;if(left===0&&t.end!==null){t.end=now;tick(s,now)}else if(t.end!==null)t.end=now+left}

export function resetClock(s){if(s.clock){const t=s.clock;t.left=t.total;t.end=null}}

export function skipClock(s,now){if(["rest","transition"].includes(s.phase))advance(s,now);else if(s.phase==="work")setPhase(s,"log",null,now);else if(s.phase==="prepare")setPhase(s,"ready",null,now)}

export function skipExercise(s,now){if(s.phase==="complete")return;current(s).skipped=count(s)<current(s).sets;s.pending=nextIndex(s);advance(s,now)}

export function replaceExercise(s,replacement,now){
  if(!["ready","work","log"].includes(s.phase))throw Error("Încheie mai întâi pauza.");
  const old=current(s),done=count(s);
  if(done>0){old.skipped=true;const key="swap"+now+"-"+s.items.length;s.items.splice(s.index+1,0,{...replacement,key,sets:Math.max(1,old.sets-done),skipped:false});s.index++}
  else s.items[s.index]={...replacement,key:old.key,skipped:false};
  setPhase(s,"ready",null,now)
}

export function configure(s,values,now){
  const e=current(s);if(!e||s.phase==="complete")return;
  for(const [k,min,max] of [["sets",Math.max(1,count(s)),30],["min",1,500],["max",1,500],["rest",0,1800],["transition",0,1800],["prepare",0,1800],["work",0,3600]]){
    const v=Number(values[k]);if(!Number.isInteger(v)||v<min||v>max)throw Error("Valoare invalidă: "+k)
  }
  if(Number(values.min)>Number(values.max))throw Error("Interval de repetări invalid.");
  for(const k of ["sets","min","max","rest","transition","prepare","work"])e[k]=Number(values[k]);
  if(s.phase==="rest"&&count(s)>=e.sets){s.pending=nextIndex(s);advance(s,now)}
  else if(s.phase==="transition"&&count(s)<e.sets){s.pending=null;setPhase(s,"ready",null,now)}
}

export function suggestion(history,e){
  const last=[...history].reverse().find(s=>!s.archived&&s.logs.some(l=>l.exercise===e.id));
  const rows=last?.logs.filter(l=>l.exercise===e.id)||[];
  if(!rows.length)return {last:null,kg:null,reason:"Prima sesiune — alege o greutate confortabilă."};
  const r=rows[rows.length-1],maxKg=Math.max(...rows.map(l=>l.kg));
  const can=last.status!=="partial"&&rows.length>=e.sets&&rows.every(l=>l.reps>=e.max&&l.kg===maxKg&&l.pain===0&&!(l.notes??'').trim()&&l.rir!==null&&l.rir>=2&&(l.rpe===null||l.rpe<=8));
  return {last:r,kg:can?maxKg+e.step:r.kg,reason:can?"Toate seriile la limita superioară, RIR ≥ 2 și fără durere.":"Menține orientativ; verifică tehnica, efortul și disconfortul."}
}

export function validateSetInput(input){
 const kg=Number(input.kg),reps=Number(input.reps),pain=Number(input.pain||0),optional=v=>v===""||v==null?null:Number(v),rir=optional(input.rir),rpe=optional(input.rpe);
 if(input.kg===""||input.kg==null||!Number.isFinite(kg)||kg<0||kg>2000||!Number.isInteger(reps)||reps<1||reps>500||!Number.isInteger(pain)||pain<0||pain>10||[rir,rpe].some(v=>v!==null&&(!Number.isFinite(v)||v<0||v>10)))throw Error("Verifică greutatea, repetările și valorile 0–10.");
 return {kg,reps,rir,rpe,pain,notes:String(input.notes||"").slice(0,1000)};
}

export function updateLoggedSet(s,id,input){const row=s.logs.find(l=>l.id===id);if(!row)throw Error("Seria nu există.");const next=validateSetInput(input);Object.assign(row,next);return row}

export function sessionMetrics(s){return s.logs.reduce((a,l)=>({sets:a.sets+1,reps:a.reps+l.reps,volume:a.volume+l.kg*l.reps}),{sets:0,reps:0,volume:0})}
