import { useId } from 'react';

const marks = {
  emulator: (
    <path d="M18 19.5 32.5 11l10 5.8L28 25.3zM35.3 21l2.8 1.6m-4.8 2.8 9.6-5.6" fill="none" stroke="white" strokeWidth="2" />
  ),
  optimizer: <path d="M24.5 13 32 17.2l6-3.5 1.5 11.5L32 21l-6 3.5z" />,
  injector: (
    <path d="m19 21 4.8-7 12.4-2.7 8.8 5.1-4.8 7-12.4 2.7zM19 21l12.4-2.7 4.8-7m-4.8 7 8.8 5.1" fill="none" stroke="white" strokeWidth="2.25" />
  ),
  brand: <path transform="matrix(.82 -.47 .82 .47 32 19)" d="M-9-10h5.8L-4-2l9-8h7L.8-.4 9 10H2L-4 2l-1.4 8H-11z" />,
};

export default function Chip({ product = 'emulator' }) {
  const id = useId();
  return (
    <svg className="chip" width="100%" viewBox="0 0 520 408" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-face`} x2="100%" y2="100%">
          <stop stopColor="white" />
          <stop offset="35%" stopColor="currentColor" />
          <stop offset="85%" stopColor="color-mix(in srgb, currentColor 58%, #111320)" />
        </linearGradient>
        <linearGradient id={`${id}-rim`} x2="0" y2="100%">
          <stop stopColor="color-mix(in srgb, currentColor 66%, #181925)" />
          <stop offset="100%" stopColor="color-mix(in srgb, currentColor 22%, #171821)" />
        </linearGradient>
        <linearGradient id={`${id}-metal`}>
          <stop stopColor="#171921" />
          <stop offset="8%" stopColor="#414653" />
          <stop offset="44%" stopColor="#222532" />
          <stop offset="49%" stopColor="#656976" />
          <stop offset="55%" stopColor="#0c0d13" />
          <stop offset="93%" stopColor="#292a38" />
          <stop offset="100%" stopColor="#12141c" />
        </linearGradient>
        <radialGradient id={`${id}-light`}>
          <stop stopColor="currentColor" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
        <path id={`${id}-plate`} d="M4 16 28 3q4-2.2 8 0l24 13q4 2.5 0 5L36 34q-4 2.2-8 0L4 21q-4-2.5 0-5Z" />
        <path id={`${id}-side`} d="M2 18.5v5q0 1.5 2 2.5l24 13q4 2.2 8 0l24-13q2-1 2-2.5v-5Z" />
        <g id={`${id}-layer`}>
          <use href={`#${id}-side`} fill={`url(#${id}-metal)`} />
          <use href={`#${id}-side`} fill="currentColor" opacity=".12" />
          <use href={`#${id}-plate`} fill={`url(#${id}-rim)`} stroke="currentColor" strokeOpacity=".5" />
        </g>
      </defs>
      <g transform="translate(79 23) scale(5.65)">
        <ellipse cx="32" cy="44" rx="43" ry="24" fill={`url(#${id}-light)`} opacity="var(--intensity, .32)" />
        <g className="chip-stack">
          <use href={`#${id}-layer`} y="21" />
          <use href={`#${id}-layer`} y="14" />
          <use href={`#${id}-layer`} y="7" />
          <g className="chip-top">
            <use href={`#${id}-side`} fill={`url(#${id}-rim)`} />
            <use href={`#${id}-plate`} fill={`url(#${id}-face)`} stroke="white" strokeOpacity=".25" />
            <g fill="white" strokeLinejoin="round" strokeLinecap="round">{marks[product]}</g>
          </g>
        </g>
      </g>
    </svg>
  );
}
