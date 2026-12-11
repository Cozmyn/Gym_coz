// The site may ask the browser for permission; it cannot override a refusal,
// system location settings, or an insecure browsing context.
export const deniedLocation = 'Permisiune GPS refuzată. În setările site-ului (pictograma din stânga adresei), permite Locație; verifică și localizarea dispozitivului. Antrenamentul continuă.';
export const unavailableLocation = 'GPS indisponibil. Activează localizarea dispozitivului și verifică permisiunea site-ului. Antrenamentul continuă.';
export function requestLocation(highAccuracy = false) {
  return new Promise(resolve => {
    if (!globalThis.isSecureContext || !navigator.geolocation) {
      resolve({status:'blocked',message:'GPS necesită HTTPS și un browser cu localizare disponibilă.'});
      return;
    }
    try {
      navigator.geolocation.getCurrentPosition(
        position => resolve({status:'granted',position}),
        error => resolve({status:error.code===1?'denied':'unavailable',message:error.code===1?deniedLocation:unavailableLocation}),
        {enableHighAccuracy:highAccuracy,maximumAge:0,timeout:10000}
      );
    } catch {resolve({status:'blocked',message:unavailableLocation})}
  });
}
export function askLocation(kind, track = false) {
  const details = track
    ? 'Traseul se înregistrează în timpul activității și rămâne privat. Poziția aproximativă de început/final este vizibilă administratorului până la 30 zile.'
    : 'Se înregistrează doar poziția aproximativă la început și final pentru verificare, vizibilă administratorului până la 30 zile.';
  const allowed = confirm('Permiți accesul la GPS pentru acest antrenament?\n\n'+details+
    '\n\nOK = permite GPS. Anulează = continuă fără GPS.');
  return {allowed,fix:allowed?requestLocation(track):Promise.resolve({status:'declined'})};
}
