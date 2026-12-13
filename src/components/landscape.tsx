export function Landscape() {
  return (
    <svg aria-hidden="true" viewBox="0 0 640 400" preserveAspectRatio="none"
      className="pointer-events-none absolute bottom-0 left-0 -z-10 h-44 w-full lg:h-[43%] lg:w-[48%]">
      <defs>
        <linearGradient id="sea" x2="1" y2="1">
          <stop stopColor="#5ee5eb" />
          <stop offset="1" stopColor="#00818b" />
        </linearGradient>
      </defs>
      <circle cx="258" cy="72" r="46" fill="#93eff2" />
      <path fill="#cff5fa" d="M0 260 Q160 300 380 125 T640 50 V400 H0Z" />
      <path fill="#67e8f9" opacity=".55" d="M0 165 C180 -40 300 320 640 120 V400 H0Z" />
      <path fill="url(#sea)" d="M0 270 C300 345 380 20 640 210 V400 H0Z" />
      <path fill="#007984" opacity=".75" d="M0 320 C150 190 220 395 415 255 Q520 180 640 250 V400 H0Z" />
      <path fill="#004e56" d="M0 380 C210 350 320 125 640 310 V400 H0Z" />
      <g fill="none" stroke="white" strokeOpacity=".52">
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} transform={`translate(0 ${i * 12})`}
            d="M0 150 C205 -40 211 332 428 143 Q540 42 640 140 M0 302 C205 242 220 428 415 287 Q540 196 640 270" />
        ))}
      </g>
    </svg>
  );
}
