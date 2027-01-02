const shapes = [
  '<ellipse cx="36" cy="30" rx="11" ry="25"/><ellipse cx="67" cy="30" rx="11" ry="25"/><ellipse cx="51" cy="61" rx="39" ry="31"/><path d="M36 20v12M67 20v12" stroke="#ff979c" stroke-width="8"/>',
  '<rect x="7" y="20" width="86" height="63" rx="6" fill="#427965" stroke="#b47544" stroke-width="8"/><path d="M22 39h23m-12-11v23m24-18h19m-19 9h19" stroke="#fff"/>',
  '<path d="M50 90V45M50 82Q15 87 12 63Q43 53 50 82Q60 49 88 63Q80 87 50 82" fill="#75cf92"/>' +
    Array.from(
      { length: 6 },
      (_, i) => '<ellipse transform="rotate(' + 60 * i + ' 50 38)" cx="50" cy="18" rx="14" ry="16"/>'
    ).join('') +
    '<circle cx="50" cy="38" r="20" fill="#ffd457"/>',
  '<path d="M15 48H85L75 90H25Z" fill="#ff9aa3"/><path d="M10 50Q4 29 24 28Q23 10 49 15Q76 8 75 28Q98 29 90 50Z"/><circle cx="51" cy="14" r="11" fill="#ff615f"/>',
  '<path d="M62 63L89 89" stroke-width="17"/><circle cx="42" cy="42" r="35" fill="#aee6fc" stroke-width="8"/><path d="M19 39Q21 26 32 23" stroke="white" stroke-width="6"/>',
  '<path d="M29 11L44 8Q50 25 56 8L71 11L88 30L71 43L63 34L86 82Q50 98 14 82L37 34L29 43L12 30Z" fill="#ff9fbf"/><path d="M33 46H67" stroke="#fff" stroke-width="7"/>'
];
shapes.push('<path fill="#81d578" d="M50 40Q10 34 19 12Q49 10 50 32Q54 6 83 9Q85 34 50 40Z"/><path fill="#ffdc75" d="M15 69Q10 33 50 32Q90 33 85 69Q82 94 50 90Q18 94 15 69Z"/>');
shapes.push('<g fill="#ff98ae"><circle cx="29" cy="29" r="19"/><circle cx="29" cy="29" r="7" fill="white"/></g><circle cx="72" cy="28" r="17" fill="#69dace"/><circle cx="72" cy="28" r="6"/><rect x="17" y="42" width="66" height="49" rx="20" fill="#ffdc75"/>');
export function sticker(index) {
  const [x, y] = [
    [51, 62],
    [50, 63],
    [50, 37],
    [50, 67],
    [42, 47],
    [50, 63],
    [50, 60],
    [50, 65]
  ][index];
  return (
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g fill="#fffaf1" stroke="#51384a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${shapes[index]}<g transform="translate(${x} ${y})" stroke="${index === 1 ? 'white' : '#51384a'}"><path d="M-10 -2v4M10 -2v4M-4 5Q0 9 4 5" fill="none"/></g></g></svg>`
    )
  );
}
