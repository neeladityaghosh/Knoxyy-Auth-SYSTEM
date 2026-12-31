import React from 'react';

const mark = 'M4 4h12v14L30 4h15L26 23l19 21H29L16 29v15H4Z';

export function Brand() {
  return <span className="brand">
    <svg width="32" height="32" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="currentColor" transform="translate(4) skewX(-9)" d={mark}/>
    </svg>
    KNOXYY
  </span>;
}

// The same stack appears on the access page, product links and workspace headers.
export function Chip({ id, variant = 'brand' }) {
  const paint = name => 'url(#' + id + '-' + name + ')';
  const face = 'M-158 -10 -18 -87 Q0 -97 18 -87 L158 -10 Q177 0 158 10 L18 87 Q0 97 -18 87 L-158 10 Q-177 0 -158 -10Z';
  const edge = 'M-167.5 0v17q0 5 9.5 10l140 77q18 10 36 0l140-77q9.5-5 9.5-10V0Z';
  const symbols = {
    emulator: 'M4 5h40v30H4zm5 5v20h30V10zm12 24h6v6h10v4H11v-4h10z',
    optimizer: 'M28 1 5 28h15l-2 19 25-29H28Z',
    injector: 'M24 1 46 13v23L24 47 2 36V13Zm0 7L11 15l13 7 13-7Zm-16 12v12l13 7V27Zm32 0-13 7v12l13-7Z'
  };
  return <svg className="chip" aria-hidden="true" viewBox="-260 -204 520 408">
    <defs>
      <linearGradient id={id+'-edge'}>
        <stop stopColor="#383944"/><stop offset=".07" stopColor="#191921"/>
        <stop offset=".47" stopColor="#383844"/><stop offset=".5" stopColor="#5b5b64"/>
        <stop offset=".54" stopColor="#16161e"/><stop offset=".95" stopColor="#06070b"/>
        <stop offset="1" stopColor="#454550"/>
      </linearGradient>
      <linearGradient id={id+'-surface'} x2="1" y2="1">
        <stop stopColor="#484853"/><stop offset=".55" stopColor="#1a1a23"/><stop offset="1" stopColor="#06060a"/>
      </linearGradient>
      <linearGradient id={id+'-glass'} x2=".75" y2="1">
        <stop stopColor="#fff" stopOpacity=".55"/><stop offset=".4" stopColor="#fff" stopOpacity=".04"/>
        <stop offset=".4" stopColor="#150318" stopOpacity=".08"/><stop offset="1" stopColor="#130412" stopOpacity=".5"/>
      </linearGradient>
      <radialGradient id={id+'-light'}>
        <stop stopColor="currentColor" stopOpacity=".85"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cy="68" rx="255" ry="136" fill={paint('light')} opacity=".55"/>
    {[51, 13, -25].map((y,i) => <g key={y} transform={'translate(0 '+y+')'}>
      <path d={edge} fill={paint('edge')} stroke="#ffffff32"/>
      <path d={face} fill={paint('surface')} stroke="#ffffff55" strokeWidth="1.6"/>
      <path d={face} transform="scale(.94)" fill="none" stroke="currentColor" strokeWidth="2"/>
      {[-1,1].map(side => <g key={side} transform={'scale('+side+' 1)'}>
        {Array.from({length:13}, (_,j) => <path key={j} d="M0 0v7" transform={'translate('+(30+j*9)+' '+(85-j*4.95)+')'} stroke={j<3?'currentColor':'#ffffff48'} strokeWidth="3"/>)}
      </g>)}
      <ellipse rx="198" ry="110" fill={paint('light')}/>
    </g>)}
    <g className="chip-top">
      <g transform="translate(0 -71)">
        <path d={edge} fill="currentColor" stroke="currentColor" strokeWidth="2"/>
        <path d={edge} fill={paint('edge')} opacity=".46"/>
        <path d={face} fill="currentColor" stroke="#fffc" strokeWidth="2"/>
        <path d={face} fill={paint('glass')}/>
        <path d={face} transform="scale(.87)" stroke="#ffffff61" fill="none" strokeWidth="1.5"/>
        <path transform="matrix(2.34 -1.29 2.34 1.29 -112 0)" fill="#fff" fillRule="evenodd" d={symbols[variant] || mark}/>
      </g>
    </g>
  </svg>;
}
