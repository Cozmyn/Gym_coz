import {emptyState,validateState} from './state-validation.js';
export const MAX_BACKUP_FILE=10*1024*1024;
export const MAX_SYNC_STATE=4*1024*1024-1024;
export function isRestorableEmpty(s){return !s?.session&&!s?.history?.length&&!s?.programs?.length&&!s?.measurements?.length&&!Object.keys(s?.configs||{}).length&&!Object.keys(s?.exerciseSets||{}).length}
export function parseBackup(text,ownerId=null){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BACKUP_FILE)throw Error('Fișierul de backup este prea mare.');
 let file;try{file=JSON.parse(text.replace(/^\uFEFF/,''))}catch{throw Error('Fișier JSON invalid.')}
 if(file?.schemaVersion!==2||!file.state||typeof file.state!=='object')throw Error('Format de backup necunoscut.');
 if(ownerId&&file.ownerId!=null&&file.ownerId!==ownerId)throw Error('Acest backup aparține altui cont.');
 const s=file.state;
 if(s.session)throw Error('Backupul conține o sesiune activă. Finalizează sesiunea pe dispozitivul original și exportă din nou.');
 // Reconstruct only the recognized account fields; validate before any write.
 const state={session:null,history:s.history,prefs:s.prefs,standard:s.standard,configs:s.configs,programs:s.programs??[],measurements:s.measurements??[]};
 if(s.exerciseSets!==undefined)state.exerciseSets=s.exerciseSets;
 validateState(state);if(new TextEncoder().encode(JSON.stringify(state)).length>MAX_SYNC_STATE)throw Error('Backupul depășește limita actuală de sincronizare.');
 return state;
}

// Ownership metadata prevents accidental restoration in another account.
// A user-selected older backup may have no ownership information at all.
export function backupOwner(text){return JSON.parse(text.replace(/^\uFEFF/, '')).ownerId??null}
export function accountBackup(state,ownerId){
 if(typeof ownerId!=='string'||!ownerId)throw Error('Cont necesar pentru backup.');
 return {schemaVersion:2,ownerId,exportedAt:new Date().toISOString(),state};
}
