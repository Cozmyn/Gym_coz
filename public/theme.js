export const themeValue = value => value === 'light' ? 'light' : 'dark';

// The preference belongs to the account snapshot, not to this browser.
export function applyTheme(preference, doc = document) {
  const theme = themeValue(preference);
  doc.documentElement.dataset.theme = theme;
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='light'?'#ffffff':'#090e15');
  return theme;
}
