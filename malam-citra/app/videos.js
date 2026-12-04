// Turn video filenames into card titles and play order.
// "01 Keluarga Pak Long.mp4" -> "Keluarga Pak Long"; the leading number only sets the order.

export function titleFromFile(file) {
  const base = String(file).replace(/\.[^.]*$/, '');
  const t = base.replace(/^\d+\s*[-_ .]\s*/, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return t || 'Video';
}

const key = s => String(s).split(/(\d+)/).map(p => (/^\d+$/.test(p) ? p.padStart(12, '0') : p.toLowerCase())).join('');

export function sortVideos(list) {
  return [...list]
    .sort((a, b) => (key(a.file) < key(b.file) ? -1 : key(a.file) > key(b.file) ? 1 : 0))
    .map(v => ({ ...v, title: titleFromFile(v.file) }));
}
