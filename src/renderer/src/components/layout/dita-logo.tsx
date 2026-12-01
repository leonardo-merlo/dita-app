import type { JSX } from 'react'

// The 13 sound bars of build/icon.svg, on its 512 grid: [x, y, width, height].
const BARS: ReadonlyArray<readonly [number, number, number, number]> = [
  [76.8, 239.81, 9.25, 32.37],
  [95.3, 229.41, 13.87, 53.18],
  [118.42, 219, 16.19, 73.99],
  [146.17, 179.7, 16.19, 152.61],
  [173.91, 202.82, 20.81, 106.36],
  [206.29, 175.07, 20.81, 161.86],
  [242.13, 148.48, 27.75, 215.04],
  [284.9, 175.07, 20.81, 161.86],
  [317.27, 202.82, 20.81, 106.36],
  [349.65, 179.7, 16.19, 152.61],
  [377.39, 219, 16.19, 73.99],
  [402.83, 229.41, 13.87, 53.18],
  [425.95, 239.81, 9.25, 32.37]
]

export function DitaLogo({ className }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <rect width="512" height="512" rx="112.64" fill="#000" />
      {BARS.map(([x, y, width, height]) => (
        <rect key={x} x={x} y={y} width={width} height={height} rx={width / 2} fill="#fff" />
      ))}
    </svg>
  )
}
