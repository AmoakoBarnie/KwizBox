export default function GuestProgressNotice({ compact = false }) {
  const online = 'We save your online guest progress on our server.'
  const limits = 'It won’t transfer when you sign up. Offline Practice results stay on this device.'

  if (compact) return <p className="hint">{online} {limits}</p>
  return (
    <>
      <p className="gn-title">{online}</p>
      <p className="gn-sub">{limits}</p>
    </>
  )
}
