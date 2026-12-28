// Original Staunton-inspired silhouettes. All paths use a 64-unit square.
const body = {
  p: 'M19 51Q18 47 22 44Q26 40 26 32Q18 28 21 19C24 8 40 8 43 19Q46 28 38 32Q38 40 42 44Q46 47 45 51Z',
  r: 'M16 51V47L21 43L22 25L16 21V9H23V15H28V9H36V15H41V9H48V21L42 25L43 43L48 47V51Z',
  b: 'M14 51Q15 46 23 44L25 38C11 30 23 20 30 13A4 4 0 1 1 34 13C41 20 53 30 39 38L41 44Q49 46 50 51Z',
  n: 'M16 51C17 41 32 38 33 27Q30 32 22 33L16 39L9 35L10 28L20 17L22 9L28 13L32 6L36 12Q55 15 52 51Z',
  q: 'M19 46L11 22L24 34L22 15L32 32L42 15L40 34L53 22L45 46L48 51H16Z',
  k: 'M18 51L20 43C1 26 12 12 27 24L32 31L37 24C52 12 63 26 44 43L46 51Z',
}
const detail = {
  p: 'M24 45H40',
  r: 'M22 25H42M21 43H43',
  b: 'M24 38H40M22 44H42M29 24L35 30M35 24L29 30',
  n: 'M38 18Q47 25 44 44M15 31l1-1',
  q: 'M18 42Q32 38 46 42M19 46Q32 42 45 46',
  k: 'M20 43Q32 38 44 43M32 31V36',
}
const shine = {
  n: 'M13 27L22 18',
  r: 'M26 29V38',
  b: 'M23 30L25 25',
  p: 'M25 22Q26 17 31 16',
  k: 'M16 30Q15 24 21 25',
  q: '',
}
export function piece(col, p) {
  const w = col === 'w',
    ink = '#151c29',
    fill = w ? '#fffef6' : '#232b39',
    line = w ? ink : '#9faaba',
    edge = w ? '#bdc8ce' : '#101623',
    small = p === 'p',
    x = small ? 15 : 10
  return `<svg viewBox="0 0 64 64" class="piece" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round" stroke="${ink}" stroke-width="2.65" fill="${fill}">
${p === 'k' ? '<path d="M32 5V26M25 12H39" stroke-width="5"/><path d="M32 5V26M25 12H39" stroke-width="2" stroke="' + (w ? fill : ink) + '"/>' : ''}
<path d="${body[p]}"/>
${
  p === 'q'
    ? [
        [10, 21],
        [22, 14],
        [42, 14],
        [54, 21],
        [32, 9],
      ]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4"/>`)
        .join('') + '<path d="M32 13V29" stroke-width="3"/>'
    : ''
}
${p === 'n' ? '<path d="M21 22L28 20L24 25Z" stroke-width="1" fill="' + line + '" stroke="' + line + '"/>' : ''}
<path d="${detail[p]}" stroke="${line}" stroke-width="2.3" fill="none"/>
<path d="${shine[p]}" stroke="${w ? '#d1d9d9' : '#525f71'}" stroke-width="2.5" fill="none"/>
<path d="M${x} 57Q${x} 50 ${x + 5} 49H${59 - x}Q${64 - x} 50 ${64 - x} 57Z"/>
<path d="M${x + 3} 55H${61 - x}" stroke="${edge}" stroke-width="1.8"/>
</svg>`
}
