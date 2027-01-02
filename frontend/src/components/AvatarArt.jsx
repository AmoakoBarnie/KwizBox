// Small wardrobe selectors remain usable while the larger rig is loading.
export function DressIcon({ name }) {
  const paths = {
    left: 'M15 5 8 12l7 7', right: 'm9 5 7 7-7 7',
    check: 'm5 12 4 4L19 6',
    lock: 'M6 10h12a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1Zm2-1V7a4 4 0 0 1 8 0v2m-4 5v2',
    zoom: 'M16.5 16.5 21 21M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM7.5 10.5h6m-3-3v6',
    back: 'M3 8h12a6 6 0 1 1 0 12h-4M8 3 3 8l5 5',
    shuffle: 'M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 4-3m6-8q1-1 3-1h3m-3-3 3 3-3 3',
    full: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
    bag: 'M4 8h16l1 13H3L4 8Zm4 2V7a4 4 0 0 1 8 0v3',
  }
  return <svg className="dress-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" aria-hidden="true"><path d={paths[name]} /></svg>
}

export function UniformArt({ item }) {
  return <svg viewBox="0 0 86 74" aria-hidden="true" className="dress-art">
    <path d="M20 50h46l3 18H17z" fill={item.fabric} />
    <path d="M20 64h46" stroke={item.trim} strokeWidth="3" />
    <path d="m33 8-16 5-12 20 13 7 5-8-1 22q21 5 42 0l-1-22 5 8 13-7-12-20-16-5Z"
      fill={item.shirt} stroke="#1b1e4b" strokeOpacity=".22" strokeLinejoin="round" strokeWidth="1.7" />
    <path d="m9 28 12 7m44 0 12-7" fill="none" stroke={item.trim} strokeWidth="4" />
    <path d="M33 8q10 7 20 0L43 24Z" fill={item.fabric} />
    <path d="M32 6 43 21 31 25 28 11Zm22 0L43 21l12 4 3-14Z" fill="#fff" opacity=".88" />
    <path d="M43 22v32M23 40l-1 14q18 4 42 0" stroke="#1b1c4b" strokeOpacity=".19" fill="none" strokeWidth="2" />
    {item.id === 'heritage' && <>
      <path d="M43 24v31" stroke={item.trim} strokeWidth="6" />
      <path d="M43 24v31" stroke={item.fabric} strokeWidth="6" strokeDasharray="3 4" />
    </>}
    <path d="M50 29h9v7l-4.5 3-4.5-3z" fill={item.fabric} stroke={item.trim} strokeWidth="1.7" />
    <path d="m52 31 5 4m0-4-5 4" stroke={item.trim} strokeWidth="1.3" />
    <path d="M43 29v20" stroke={item.fabric} strokeWidth="2.4" strokeDasharray="2 4" />
  </svg>
}

export function ItemArt({ id, kind, tone }) {
  if (kind === 'skin') return <span className="dress-tone" style={{ backgroundColor: tone }} />
  if (id === 'none') return <svg viewBox="0 0 80 70" className="dress-art" fill="none" stroke="currentColor" strokeWidth="4" opacity=".48" aria-hidden="true"><circle cx="40" cy="35" r="23"/><path d="M24 19 56 51"/></svg>
  return <svg viewBox="0 0 80 70" className="dress-art" aria-hidden="true" fill="#322130">
    {kind === 'hair' && <>
      <path d="M13 42C8 5 70 2 67 39L60 56 55 32Q39 26 25 34L20 55Z"/>
      {id === 'original' && <path d="M14 39Q-2 20 27 15Q55-1 70 31Q47 20 14 39" fill="#59383a"/>}
      {id === 'puffs' && [17,63].map(x => <g key={x}><circle cx={x} cy="21" r="16"/><circle cx={x-4} cy="18" r="10" fill="#4a3036"/></g>)}
      {id === 'curls' && Array.from({length: 10}, (_,i) => <circle key={i} cx={12+i*6} cy={32-17*Math.sin(i*0.34)} r="10" fill={i%2?'#372330':'#503139'}/>)}
      {id === 'twists' && [12,21,59,68].map((x,i) => <g key={x}>
        <path d={'M'+x+' 31v'+(i%2?29:23)} stroke="#422535" strokeWidth="7" strokeDasharray="5 1"/>
        <circle cx={x} cy={i%2?60:54} r="4" fill={i%2?'#f6a318':'#13ae86'}/></g>)}
    </>}
    {id === 'kente_cap' && <><rect x="9" y="15" width="62" height="41" rx="7" fill="#c74727"/><path d="M10 21h60M10 49h60" stroke="#ffcd3d" strokeWidth="4"/>
      {[16,28,40,52,64].map((x,i)=><rect key={x} x={x-4} y="26" width="8" height="18" fill={i%2?'#f7b333':'#147249'}/>)}</>}
    {id === 'beanie' && <><circle cx="40" cy="12" r="9" fill="#f69964"/><path d="M13 52Q12 11 40 13T67 52Z" fill="#e3495b"/><rect x="10" y="42" width="60" height="16" rx="6" fill="#962348"/><rect x="19" y="46" width="12" height="8" rx="2" fill="#ffcc5c"/></>}
    {id === 'school_cap' && <><path d="M7 45Q6 10 35 12T64 45Z" fill="#37428c"/><path d="M23 45L64 40 78 51Q46 57 23 45" fill="#24285a"/><circle cx="43" cy="28" r="7" fill="#feb642"/></>}
    {id === 'sun_hat' && <><path d="M15 46 22 15Q40 7 59 15L65 46Z" fill="#efb059"/><path d="M18 35H63" stroke="#25406e" strokeWidth="8"/><ellipse cx="40" cy="47" rx="38" ry="10" fill="#ffcc75"/></>}
    {id === 'glasses' && <g fill="none" stroke="#232442" strokeWidth="4"><circle cx="22" cy="35" r="15"/><circle cx="58" cy="35" r="15"/><path d="M37 35h6M3 31h5m64 0h5"/></g>}
    {id === 'watch' && <><rect x="29" y="3" width="22" height="64" rx="5" fill="#20294e"/><circle cx="40" cy="35" r="18" fill="#134362" stroke="#ffbf44" strokeWidth="5"/><path d="M40 24v11l8 4" fill="none" stroke="white" strokeWidth="3"/></>}
    {id === 'necklace' && <><path d="M12 8Q12 40 40 47Q68 40 68 8" stroke="#d99522" strokeWidth="5" fill="none"/><circle cx="40" cy="50" r="12" fill="#07988b" stroke="#f9b324" strokeWidth="5"/></>}
    {id === 'school_bag' && <><rect x="31" y="5" width="18" height="18" rx="7" fill="none" stroke="#095665" strokeWidth="5"/><rect x="15" y="11" width="50" height="52" rx="14" fill="#109d9e"/><rect x="21" y="38" width="38" height="19" rx="6" fill="#086177"/><circle cx="40" cy="26" r="6" fill="#fac353"/></>}
    {id === 'bow_tie' && <><path d="M36 31 9 15Q0 36 9 54L40 39 71 54Q80 36 71 15Z" fill="#b32047"/><rect x="31" y="25" width="18" height="21" rx="6" fill="#ee385e"/></>}
  </svg>
}
