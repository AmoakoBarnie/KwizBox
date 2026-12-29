// Keep the heading accessible when the logo doubles as the page title.
export function BrandLogo() {
  return <img className="brand-logo" src="/kwizbox-logo.svg" width="936" height="296" alt="KwizBox" />
}

// Surrounding text already names KwizBox or identifies the page.
export function BrandIcon({ size = 24 }) {
  return <img className="brand-icon" src="/favicon.svg" width={size} height={size} alt="" />
}

export default function Wordmark() {
  return <h1 className="hero-title-anim"><BrandLogo /></h1>
}
