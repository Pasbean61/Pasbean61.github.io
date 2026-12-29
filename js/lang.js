// English is what the page is written in; Chinese is laid over it from js/zh.js when it is asked for, and the choice is remembered.
const root = document.documentElement, heard = []; let dict = null, now = 'en'; const title = document.title; const was = new Map();
export const language = () => now, onLanguage = (f) => heard.push(f), tr = (s) => (now === 'zh' && dict?.words[s]) || s;
const keep = (o, k, v) => { if (!was.has(o)) was.set(o, {}); const w = was.get(o); if (!(k in w)) w[k] = v; return w[k]; };

function words(node) {
  const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), list = []; while (w.nextNode()) list.push(w.currentNode);
  for (const t of list) { if (t.parentElement.closest('script,style,[data-say]')) continue; const en = keep(t, 'text', t.nodeValue), key = en.trim().replace(/\s+/g, ' '); if (key && dict.words[key]) t.nodeValue = now === 'zh' ? en.replace(en.trim(), dict.words[key]) : en; }
}
function lay() {
  root.lang = now === 'zh' ? 'zh-CN' : 'en'; root.dataset.lang = now; if (!dict) return;
  for (const el of document.querySelectorAll('[data-say]')) { const en = keep(el, 'html', el.innerHTML), zh = dict.pieces[el.dataset.say]; if (zh !== undefined) el.innerHTML = now === 'zh' ? zh : en; }      // sentences with something inside them
  words(document.body); document.title = now === 'zh' ? dict.title : title;
  for (const el of document.querySelectorAll('[alt],[aria-label]')) for (const a of ['alt', 'aria-label']) if (el.hasAttribute(a) && !el.dataset.sound) { const en = keep(el, a, el.getAttribute(a)); if (dict.words[en]) el.setAttribute(a, now === 'zh' ? dict.words[en] : en); }
}
let want = null;
export async function speak(l) {
  want = l; if (l === 'zh' && !dict) dict = (await import('./zh.js')).default; if (l !== want || l === now) return; now = l; try { localStorage.setItem('lang', l); } catch {} lay(); for (const f of heard) f(l);
}
const first = (() => { const q = new URLSearchParams(location.search).get('lang'); if (q === 'zh' || q === 'en') return q; try { return localStorage.getItem('lang') === 'zh' ? 'zh' : 'en'; } catch { return 'en'; } })();
export const ready = first === 'zh' ? import('./zh.js').then((m) => { dict = m.default; now = 'zh'; lay(); }).catch(() => {}) : Promise.resolve();
document.getElementById('lang')?.addEventListener('click', () => speak((want || now) === 'zh' ? 'en' : 'zh').catch((e) => console.warn('The other language did not load.', e)));
