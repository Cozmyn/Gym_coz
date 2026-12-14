// Retired location feature. No browser permission requests are made.
// Kept as a harmless static module for cached clients during upgrade.
export const deniedLocation='',unavailableLocation='';
export const askLocation=()=>({allowed:false,fix:Promise.resolve({status:'disabled'})});
export const requestLocation=()=>Promise.resolve({status:'disabled'});
