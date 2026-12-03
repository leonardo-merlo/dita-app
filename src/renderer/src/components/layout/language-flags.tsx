import type { JSX } from 'react'

const FLAG_CLASS = 'h-3.5 w-5 rounded-[3px] ring-1 ring-black/10'

export function BrazilFlag(): JSX.Element {
  return (
    <svg viewBox="0 0 20 14" className={FLAG_CLASS} aria-hidden="true">
      <rect width="20" height="14" fill="#009739" />
      <path d="M10 1.6 18.2 7 10 12.4 1.8 7z" fill="#FEDD00" />
      <circle cx="10" cy="7" r="3.1" fill="#012169" />
      <path d="M7.1 6.3c1.9-.4 3.9 0 5.7 1.1" stroke="#fff" strokeWidth="0.55" fill="none" />
    </svg>
  )
}

export function UnitedStatesFlag(): JSX.Element {
  const stripes = [0, 2, 4, 6, 8, 10, 12].map((index) => <rect key={index} y={(index * 14) / 13} width="20" height={14 / 13} fill="#B22234" />)
  return (
    <svg viewBox="0 0 20 14" className={FLAG_CLASS} aria-hidden="true">
      <rect width="20" height="14" fill="#fff" />
      {stripes}
      <rect width="8.5" height={(7 * 14) / 13} fill="#3C3B6E" />
    </svg>
  )
}
