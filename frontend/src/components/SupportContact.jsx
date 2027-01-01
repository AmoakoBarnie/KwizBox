import { supportEmail } from '../supportEmail.js'

export default function SupportContact({ className }) {
  const email = supportEmail(import.meta.env.VITE_SUPPORT_EMAIL)
  return <a className={className} href={`mailto:${email}`}>{email}</a>
}
