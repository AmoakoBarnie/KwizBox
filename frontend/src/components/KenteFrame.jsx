// A single woven edge leaves room for the phone's gesture area below.
export default function KenteFrame() {
  return (
    <svg className="kente-edge" width="100%" height="7" aria-hidden="true">
      <defs>
        <pattern id="kente-weave" width="80" height="7" patternUnits="userSpaceOnUse">
          <path fill="var(--weave-1, #fbc532)" d="M0 0h80v7H0z" />
          <path fill="var(--weave-2, #099764)" d="M0 0h18v7H0zm40 0h18v7H40z" />
          <path fill="var(--weave-3, #ea5246)" d="M20 0h18v7H20zm40 0h18v7H60z" />
          <path fill="var(--weave-4, #09263a)" d="M0 0h8l4 3.5L8 7H0l4-3.5zm40 0h8l4 3.5L48 7h-8l4-3.5zM24 3.5 29 0l5 3.5L29 7zm40 0L69 0l5 3.5L69 7z" />
        </pattern>
      </defs>
      <rect width="100%" height="7" fill="url(#kente-weave)" />
    </svg>
  )
}
