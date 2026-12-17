export function LogoMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6.5" fill="#4f46e5" />
      <g strokeLinecap="round" strokeWidth="2.1" fill="none">
        <path d="M6.5 7.2h11" stroke="#fff" />
        <path d="M6.5 10.6h7" stroke="#fff" strokeOpacity="0.5" />
        <path d="M6.5 14h9.5" stroke="#fff" />
        <path d="M6.5 17.4h5.5" stroke="#fff" strokeOpacity="0.5" />
      </g>
    </svg>
  )
}
