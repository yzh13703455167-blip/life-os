export function Sky() {
  return (
    <svg
      className="sky"
      viewBox="0 0 900 230"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="air" x2="0" y2="1">
          <stop stopColor="var(--zenith, #a9b6ed)" />
          <stop offset=".49" stopColor="var(--horizon, #f1d8e4)" />
          <stop offset=".8" stopColor="var(--dusk, #ffe5ba)" />
        </linearGradient>
        <linearGradient id="fade">
          <stop stopColor="var(--base, #f0efff)" />
          <stop
            offset=".28"
            stopColor="var(--base, #f0efff)"
            stopOpacity=".93"
          />
          <stop offset=".64" stopColor="var(--base, #f0efff)" stopOpacity="0" />
        </linearGradient>
        <filter id="grain">
          <feTurbulence
            baseFrequency=".64"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <path
          id="fir"
          d="M0 0l-6 18 3-1-7 14 5-2-9 16 12-2v8h4v-8l12 2-8-16 5 2-8-14 3 1Z"
        />
        <path
          id="spark"
          d="M0-6Q1 0 5 0Q0 1 0 6Q-1 0-5 0Q0-1 0-6"
          fill="#fff"
        />
      </defs>
      <path fill="url(#air)" d="M0 0H900V230H0z" />
      <circle cx="677" cy="89" r="56" fill="#ffefcc" opacity=".22" />
      <circle cx="677" cy="89" r="40" fill="#fff6d4" />
      {Array.from({ length: 54 }, (_, i) => (
        <circle
          key={i}
          cx={335 + ((i * 153.3) % 570)}
          cy={7 + ((i * i * 21) % 93)}
          r={(i % 3) * 0.5 + 0.45}
          fill="white"
          opacity=".84"
        />
      ))}
      {[
        [445, 48],
        [568, 31],
        [763, 52],
        [826, 22],
        [593, 90],
        [507, 77],
      ].map(([x, y]) => (
        <use key={x} href="#spark" x={x} y={y} />
      ))}
      <path
        fill="#fff3ed"
        opacity=".72"
        d="M441 90q22-9 34-7 15-22 40-5 21-4 36 8l28 3zm271-4q16-8 27-6 17-15 32-4 24-5 37 7zm-150 23q32-10 68-4l33 4z"
      />
      <path
        fill="#b2acda"
        d="M0 180L420 95 552 155 606 139 648 147 810 97 900 123V230H0"
      />
      <path
        fill="#898fcc"
        d="M0 120Q320 78 480 124T700 155Q800 144 900 84V230H0"
      />
      <path fill="#737bb7" d="M300 210Q500 105 619 156T900 134V230H300" />
      {Array.from({ length: 60 }, (_, i) => (
        <use
          key={i}
          href="#fir"
          fill="#676fa7"
          transform={
            "translate(" +
            (450 + i * 8) +
            " " +
            (136 + Math.sin(i / 12) * 32 - ((i * 31) % 17)) +
            ") scale(" +
            (0.49 + (i % 5) / 10) +
            ")"
          }
        />
      ))}
      <path fill="#555f99" d="M200 194Q430 127 580 180T900 135V230H200" />
      <path fill="#424e87" d="M355 230Q450 206 590 196T900 141V230Z" />
      <g transform="translate(715 139)">
        <path d="M0 23L21 0 42 23V49H0" fill="#a66c66" />
        <path fill="#624969" d="M41 20H84V47L41 49Z" />
        <path
          fill="#373963"
          d="M60 0h7v19h-7zM-6 25L19-4H66L90 23H40L20 2 1 25Z"
        />
        <path
          stroke="#f6ac72"
          strokeWidth="2"
          fill="none"
          d="M-4 24L20-3 42 24"
        />
        <path
          fill="#ffcf80"
          d="M6 29h9v10H6zm20-1h10v20H26zm24 0h10v10H50zm17 0h10v10H67zM17 13h6v7h-6z"
        />
        <path stroke="#835e59" d="M10 29v10m45-11v10m17-10v10" />
        <path
          d="M63-1q-14-13 5-20t1-22"
          stroke="white"
          strokeWidth="5"
          opacity=".36"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <path
        d="M745 187Q650 193 719 204T709 230H653Q769 213 706 207T745 187"
        fill="#e7b294"
      />
      {[
        [440, 130, 2],
        [493, 153, 1.6],
        [540, 173, 1.2],
        [815, 125, 1.5],
        [853, 67, 2.9],
        [895, 98, 2.7],
        [602, 166, 1.3],
        [638, 183, 1.1],
        [795, 167, 1.5],
      ].map(([x, y, s]) => (
        <use
          key={x}
          href="#fir"
          transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
          fill="#323d72"
        />
      ))}
      <path
        fill="#323d72"
        d="M0 230V194Q500 170 648 230M770 230Q838 196 900 185V230Z"
      />
      <path d="M0 0H900V230H0Z" filter="url(#grain)" opacity=".13" />
      <path fill="url(#fade)" d="M0 0H900V230H0Z" />
    </svg>
  );
}
