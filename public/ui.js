// Shared DOM primitives. Dynamic values are always text, never HTML.
export const $ = id => document.getElementById(id);
export const txt = (id, value) => { $(id).textContent = value; };
export const fmt = value => value == null ? '—' : Number(value.toFixed(2)).toLocaleString('ro-RO');

export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function button(text, onClick, className = 'secondary') {
  const node = element('button', text, className);
  node.type = 'button';
  node.onclick = onClick;
  return node;
}

export function svgElement(tag, attributes = {}, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  if (text != null) node.textContent = text;
  return node;
}

export function clockMs(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}

// Adapter for the original journal/library/analytics call signature. New
// modules use element(tag, text, className) directly.
export const classElement = (tag, className, text) => element(tag, text, className);
export const fullButton = (text, onClick, className = 'secondary full') => button(text, onClick, className);
