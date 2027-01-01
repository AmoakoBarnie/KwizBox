// Local SVG scenes share the campus track and a 480 × 270 coordinate system.
// Keep each subject near the sides so the walkers have space in the middle.

function MoonlitPeaks() {
  return (
    <>
      <g fill="#fff">
        <circle cx="349" cy="81" r="69" opacity=".07" />
        <circle cx="349" cy="81" r="55" opacity=".14" />
        <circle cx="349" cy="81" r="43" />
        <g fill="#acb8c9" opacity=".32">
          <circle cx="365" cy="67" r="10" /><circle cx="370" cy="83" r="4" />
          <circle cx="332" cy="93" r="6" />
        </g>
        <path className="theme-comet" d="M49 76l87-48-82 50-4 5-1-5-6-1Z" />
      </g>
      <path fill="#878d97" d="M0 157 47 96l22 8 44-66 71 74 32-17 31 25 35-20 68 37 65-71 65 66v100H0Z" />
      <path fill="#e6e8ed" d="m55 122 58-84 64 67-32-20 7 15-38-28-12 25-4-20Zm310 3 50-59 58 59-47-29 8 17-23-21Z" />
      <path fill="#4d5460" d="m0 85 68 73 43-83 72 73 33-14 49 35 51-48 25 7 39-35 53 60 47-29v108H0Z" />
      <path fill="#a8afb7" d="m111 75 72 73-44-21 4 12-28-28-13 12Zm269 18 53 60-31-15 2 8-28-32-16 4Z" />
      <path className="theme-mist" fill="#e6ebf4" opacity=".54" d="M-30 154q80-16 166-4t178-1 202-12v48H-30Zm56-27q109-14 230 1Zm235-17q83-18 207 5Z" />
      <path fill="#30353f" d="M0 133q36 7 127 37t205-2 148-18v76H0Z" />
      {[0, 29, 60, 86, 105, 134, 157, 182, 271, 312, 348, 374, 393, 422, 458, 479].map((x, i) =>
        <path key={x} fill={i % 2 ? '#282d36' : '#161b24'} transform={`translate(${x} 209) scale(${.36 + Math.abs(x - 226) / 320 + i % 3 * .14})`}
          d="M-4 0v-20l-24 3 18-26-13 4 16-28-9 5 16-47 16 47-9-5 16 28-13-4 18 26-24-3V0Z" />)}
      <path fill="#1b2028" d="M0 185q147 34 242 19t238-12v78H0Z" />
      <path fill="#89909c" d="M0 237q135-37 315-24l165 22v35H0Z" />
      <path fill="#c8cdd4" d="M0 254q160-49 480-20v36H0Z" />
      <path stroke="#f9fafb" strokeWidth="3" strokeLinecap="round" d="M52 247h58m10-3h9m51 12h82m74-24h62m-291-9h23" />
      <path fill="#0f141d" d="m0 222 44 13 12 15 38 20H0Zm480 1-48 12-6 14-61 21h115Z" />
    </>
  )
}

function Fish({ x, y, size, color }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size} ${Math.abs(size)})`}>
      <path fill={color} d="M-18 0q15-22 38-2l14-10-3 12 3 11-14-9Q-3 20-18 0" />
      <path stroke="#fff4ce" strokeWidth="4" d="M-5-9q-5 9 0 18m12-17q-4 8 0 16" />
      <circle cx="-11" cy="-1" r="2" fill="#08284a" />
    </g>
  )
}

function Coral({ x, y, size, color }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size} ${Math.abs(size)})`}>
      <path stroke={color} strokeWidth="9" strokeLinecap="round" d="M0 0v-49m0 36q21 1 21-19v-10M0-26q-19-2-19-14v-19M-19-41l-11-10m51 20 11-9" />
    </g>
  )
}

function CoralReef() {
  return (
    <>
      <path fill="#02679e" d="M0 82q22-5 42 29l12 1 52 39 25-7 118 33 61-31 25 2 35-26 40-15 70-51v214H0Z" />
      <g fill="#024977">
        <path d="M0 117q25-18 42 8l28 5 47 49 64 14 45-17 98-1 66-46 44 5 46-27v163H0Z" />
        <path d="M409 155q-66-40-28-67-11 28 21 33-12-32 9-52-6 37 12 54l3-47q21 38-17 79Z" />
      </g>
      <g className="theme-shoal">
        <Fish x={345} y={83} size={1.35} color="#ff8b36" />
        <Fish x={403} y={51} size={.87} color="#ffcc39" />
        <Fish x={403} y={105} size={.63} color="#ffaa29" />
      </g>
      <g className="theme-shoal theme-shoal-back">
        <Fish x={109} y={107} size={-.93} color="#ff766a" />
        <Fish x={63} y={85} size={-.69} color="#ffbf2f" />
        <Fish x={80} y={130} size={-.48} color="#ffc650" />
      </g>
      <g fill="#b4ffff" fillOpacity=".2" stroke="#ddffff" strokeWidth="1.6">
        {[[110, 154, 5], [82, 62, 8], [132, 70, 4], [365, 140, 7], [348, 124, 4], [312, 66, 4], [58, 49, 3]].map(([x, y, r], i) =>
          <circle key={x} className="theme-bubble" style={{ animationDelay: `-${i * 1.3}s` }} cx={x} cy={y} r={r} />)}
      </g>
      <path fill="#032e57" d="M0 164q29-20 55 8 40-25 72 12l102 26 93-8q49-41 84-29 20-48 74-32v129H0Z" />
      <Coral x={42} y={202} size={1.22} color="#fe715c" />
      <Coral x={89} y={213} size={-.68} color="#33e7cd" />
      <Coral x={429} y={211} size={-1.25} color="#ff6974" />
      <Coral x={385} y={215} size={.83} color="#ffac31" />
      <path fill="#28b1c6" d="M0 191q94 3 160 13t186 1 134-14v79H0Z" />
      <path fill="#89e5de" d="M0 197q89 35 214 16t266 6v51H0Z" />
      <path fill="#fae1a9" d="M0 238q153-38 280-13t200-16v61H0Z" />
      <path stroke="#fff2cd" strokeLinecap="round" strokeWidth="4" d="M19 244h71m18-4h14m64 13h55m122-7h39" />
      <path fill="#024975" d="M0 270v-59q18 13 23 34l17-13-3 16q33-28 59 22Zm480 0v-80q-18 8-17 37-38-18-60 22-29-5-46 21Z" />
      <path fill="#ff7a50" d="m95 225 7 11 14-1-10 9 4 13-13-7-13 7 3-14-10-9 14 2Z" />
      <path stroke="#fff6d2" strokeWidth="2" strokeLinecap="round" opacity=".85"
        d="M208 232q18-13 41 1 19-10 36-1m-135 6q13-8 26 0 12-9 25-4m72 17q10-8 22-5 12-5 19-1" />
      <g fill="#fff7ce">
        <circle cx="128" cy="256" r="2" /><circle cx="139" cy="250" r="3" />
        <circle cx="344" cy="236" r="3" /><circle cx="333" cy="239" r="1.6" />
      </g>
      <Coral x={450} y={275} size={.7} color="#0fbdad" />
    </>
  )
}

function GoldenHour() {
  return (
    <>
      <g fill="#ffeb86">
        <circle cx="349" cy="113" r="100" opacity=".14" />
        <circle cx="349" cy="113" r="78" opacity=".28" />
        <circle cx="349" cy="113" r="57" fill="#fff5b0" />
      </g>
      <g className="campus-cloud" fill="#ffd58e">
        <path d="M-13 88q61-7 91-6 21-25 58-2l57 8Zm265-31q42-18 68-4l62 3Zm118 37q43-23 68-9l77 8Z" />
        <path d="M81 100h144l-69 5Zm188 15h116l-80 4Z" />
      </g>
      <path fill="#e14c51" d="M0 121q48-24 80-8l82 37 35-17 19 1 51-22 24 9 55 24 134-32v91H0Z" />
      <path fill="#a13453" d="M0 127q49-11 136 33t165-9 179-26v91H0Z" />
      <path fill="#ff9861" d="M0 164h480v65H0Z" />
      <path className="theme-shimmer" stroke="#ffe380" strokeLinecap="round" strokeWidth="4" d="M293 166h111m-122 6h67m7 1h32m-83 5h52m-72 7h89m-64 7h36m-164-18h41m-91 9h58" />
      <g transform="translate(349 170)">
        <path fill="#5f2248" d="M-23-3h46l-9 7h-28Z" />
        <path fill="#ffe8ad" d="M-3-34V-6h-18Z" />
        <path fill="#9b3252" d="M0-41Q5-22 21-6H0Z" />
        <path stroke="#c8554e" strokeWidth="2" strokeLinecap="round" d="M-10 7h21m-16 5h13" />
      </g>
      <path fill="#68204b" d="M0 130q34-3 105 37l117 27-222 23Zm480 32-102 29-28 33 130-5Z" />
      <g className="theme-flock" stroke="#691c3a" strokeWidth="4" strokeLinecap="round">
        <path d="M151 62q13-1 19 8 5-12 16-13m-45 26q9-1 13 6 4-7 11-8m37-33q9-2 14 4 1-8 11-10" />
      </g>
      <path fill="#462044" d="M0 191q81-13 206 8t274-24v95H0Z" />
      <PalmSilhouette />
      <path fill="#c25150" d="M0 204q131-12 232 4t248-15v77H0Z" />
      <path fill="#ffae63" d="M0 237q107-32 237-16t243-8v57H0Z" />
      <path stroke="#ffdd93" strokeWidth="3.5" strokeLinecap="round" d="M36 249h67m14-6h18m165-5h45m-163 14h52m142-11h52" />
      <path fill="#351a40" d="M0 207q22 3 33 37l6-19 10 22q6-12 19-11l-5 15q20-11 58 19H0Zm480 63h-100q18-18 35-15l-7-18 29 10q-2-15 12-33l6 24 25-40Z" />
    </>
  )
}

function PalmSilhouette() {
  return (
    <g fill="#351a40">
      <path d="M10 215Q76 139 72 86l5-1q2 64-50 135Z" />
      <path d="M74 87Q38 31-9 75l26-5 8-8 1 6q20-1 48 19Q-2 62-4 122l23-18 2-11 7 6 25-9q-27 13-13 66l11-25-4-6 5 1q8-25 22-39Z" />
      <path d="M71 87q30-77 92-36l-47 1 4 4-17 2q-7 3-17 16 56-26 66 42l-24-22-1-9-5 6-30-8q30 12 20 58l-9-18 2-7-6 2Z" />
      <path d="M467 191q-33-36-24-68-32 12-37 33-4-27 26-36l-30-12q16-15 40 5-19-24-36-32 28-7 43 28 15-30 39-23l-31 30q27-9 39 8l-46-1q1 40 34 56Z" />
    </g>
  )
}

function Tower({ x, y, size }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path fill="#8b66df" d="M-24 40h48v122h-48Z" />
      <path fill="#593ba6" d="M-24 40h15v122h-15Zm38 0h10v122H14Z" />
      <path fill="#ffd55c" d="M-29 42Q-5 14 0 0q5 14 29 42v6h-58Zm4 40h50v6h-50Zm0 55h50v6h-50Z" />
      <path fill="#f28d3e" d="M-26 42 0 4l-9 38Zm36 0L1 5l25 37Z" />
      <path fill="#452780" d="M-9 77V64q0-7 9-11 9 4 9 11v13Zm0 42v-14q0-8 9-11 9 3 9 11v14Z" />
      <path fill="#fff3a4" d="M-5 77V65l5-7 5 7v12Zm0 42v-14l5-6 5 6v14Z" />
      <path stroke="#ffe699" strokeWidth="3" d="M0 4v-25" />
      <path className="campus-flag" fill="#ff719f" d="M1-21q10-4 20 0t17-1l-8 9 6 6q-14 4-22 0L1-6Z" />
      <circle cy="-22" r="3.5" fill="#fff4a9" />
    </g>
  )
}

function Palace() {
  return (
    <>
      <g fill="#fff1a4">
        <path d="M251 24a45 45 0 1 0 47 60 39 39 0 0 1-47-60Z" />
        {[[35, 38], [143, 81], [206, 36], [328, 118], [373, 49], [454, 17], [76, 121]].map(([x, y], i) =>
          <path key={x} className="theme-glint" style={{ animationDelay: `-${i * .4}s` }}
            d={`M${x} ${y - 13}q1 12 10 13-9 1-10 13-1-12-10-13 9-1 10-13Z`} />)}
      </g>
      <path fill="#ae79de" d="M0 99q22-27 75 8 49-22 61 11 46-4 91 44 40-42 65-22 22-33 48-18 12-34 61-25 37-31 79-18v132H0Z" />
      <path fill="#5d37ad" d="M0 149q75 1 112 23t139-4 122-10 107-49v135H0Z" />
      <Tower x={24} y={99} size={.88} />
      <Tower x={139} y={121} size={.65} />
      <Tower x={79} y={52} size={1.1} />
      <Tower x={358} y={114} size={.7} />
      <Tower x={420} y={61} size={1.05} />
      <Tower x={472} y={93} size={.84} />
      <path fill="#3e236f" d="M0 164h160l30 31h100l31-31h159v82H0Z" />
      <path stroke="#f3bf50" strokeWidth="6" d="M0 164h160l30 31h100l31-31h159" />
      <path fill="#4c278c" d="M0 191h480v79H0Z" />
      <path fill="#9865d5" d="M0 200h480v70H0Z" />
      <path fill="#edb545" d="M165 198h150l162 72H3Z" />
      <path fill="#bd377d" d="M177 198h126l134 72H43Z" />
      <path fill="#eb508c" d="M194 198h92l95 72H99Z" />
      <path stroke="#ffe59a" strokeWidth="3" d="m11 239 18-12 17 12-17 12Zm421 0 18-12 18 12-18 12ZM0 202h127m226 0h127" />
      <path stroke="#ffeaa6" strokeWidth="2.4" strokeDasharray="6 5" d="M178 202 64 270m238-68 114 68" />
      <g fill="#ffdc75">
        <path d="m141 244 9-5 9 5-9 5Zm180 0 9-5 9 5-9 5Zm-146-22 6-4 6 4-6 4Zm118 0 6-4 6 4-6 4Z" />
      </g>
      <path fill="#331a5c" d="M0 183q12-11 27-6 14-23 38 4 18-15 31 4 16-13 37 14H0Zm480-2q-19-21-43-6-14-21-42 4-28-9-53 20h138Z" />
    </>
  )
}

const skyline = [[-5, 114], [28, 72], [63, 106], [97, 139], [126, 86], [159, 124],
  [196, 155], [226, 110], [258, 140], [294, 99], [333, 130], [368, 79], [401, 111], [438, 65], [466, 107]]

function ElectricCity() {
  return (
    <>
      <g stroke="#67f7ff" strokeWidth="1.5">
        <path opacity=".6" d="m69 55 34-22 43 13 18-27 40 8" />
        {[[69,55],[103,33],[146,46],[164,19],[204,27]].map(([x, y]) =>
          <circle key={x} cx={x} cy={y} r="3" fill="#dcfcff" />)}
      </g>
      <g className="theme-orbit">
        <circle cx="339" cy="70" r="62" fill="#ff4ff9" opacity=".15" />
        <circle cx="339" cy="70" r="48" fill="#fb51c5" />
        <path fill="#ffb050" d="M293 56a48 48 0 0 1 92 0Zm-1 4h94l1 9h-96Zm0 14h94l-2 7h-91Zm3 13h88l-3 6h-82Z" />
        <path stroke="#7ffbff" strokeWidth="5" strokeLinecap="round" d="M291 77q-67 48 53 0t39-37" />
      </g>
      <path fill="#6922ae" d="M0 110h60V88h17v49h28v-21h43v30h38v-47h24v45h49v-20h32v24h63v-40h38V96h41v21h47v95H0Z" />
      {skyline.map(([x, y], i) =>
        <g key={x} transform={`translate(${x} ${y})`} stroke={i % 2 ? '#68faff' : '#fd65db'}>
          <path fill="#1b1553" strokeWidth="2" d="M0 138V0h27l9 5v133" />
          <path d="M27 0v128M11 0v-13" />
          <path strokeDasharray={i % 3 ? '4 3' : undefined} strokeWidth="3" d="M5 10h18M5 17h18M5 24h18m-18 14h18M5 45h18M5 62h18M5 69h18" />
        </g>)}
      <path fill="#150d39" d="M0 139h54v18h23v-22h33v40h44v-15h16v19h172v-34h21v18h34v-31h38v27h45v111H0Z" />
      <path fill="#321269" d="M0 184h480v86H0Z" />
      <g stroke="#f663ff" strokeWidth="1.6">
        <path stroke="#31faff" strokeWidth="4" d="M0 184h480" />
        <path className="theme-grid" d="M0 188h480M0 196h480M0 208h480M0 225h480M0 248h480" />
        {Array.from({ length: 15 }, (_, i) =>
          <path key={i} d={`M${240 + (i - 7) * 34} 184 L${240 + (i - 7) * 113} 270`} />)}
      </g>
      <path stroke="#45fcff" strokeWidth="5" d="m0 236 89-52m391 52-89-52" />
      <path fill="#140f3e" stroke="#6e4bea" strokeWidth="2" d="m0 219 26 14 8 18 47 19H0Zm480-7-32 6-22 36-64 16h118Z" />
      <path stroke="#28f5ff" strokeWidth="3" d="m0 228 19 10 8 21m453-33-24 4-16 29"/>
    </>
  )
}

export const themeScenes = {
  mono: MoonlitPeaks,
  ocean: CoralReef,
  sunset: GoldenHour,
  royal: Palace,
  neon: ElectricCity,
}
