export default function Printer({
  busy,
  onPrint,
}: {
  busy: boolean;
  onPrint: () => void;
}) {
  return (
    <div className="machine">
      <svg viewBox="0 0 800 350" className="case" aria-hidden="true">
        <defs>
          <linearGradient id="steel">
            <stop stopColor="#332921" />
            <stop offset=".04" stopColor="#efe4d2" />
            <stop offset=".105" stopColor="#948471" />
            <stop offset=".21" stopColor="#39332b" />
            <stop offset=".35" stopColor="#e9dac0" />
            <stop offset=".56" stopColor="#98826a" />
            <stop offset=".74" stopColor="#ffefdd" />
            <stop offset=".93" stopColor="#534636" />
            <stop offset=".98" stopColor="#e0cbb2" />
            <stop offset="1" stopColor="#34271e" />
          </linearGradient>
          <linearGradient id="brass" x2=".12" y2="1">
            <stop stopColor="#302821" />
            <stop offset=".04" stopColor="#ffeed8" />
            <stop offset=".09" stopColor="#b4a28d" />
            <stop offset=".32" stopColor="#726353" />
            <stop offset=".55" stopColor="#e3ccb1" />
            <stop offset=".8" stopColor="#786553" />
            <stop offset=".95" stopColor="#382c20" />
            <stop offset="1" stopColor="#ba9e81" />
          </linearGradient>
          <linearGradient id="cover" x2=".03" y2="1">
            <stop stopColor="#475c5b" />
            <stop offset=".045" stopColor="#b4c6bf" />
            <stop offset=".105" stopColor="#8ea7a5" />
            <stop offset=".22" stopColor="#769190" />
            <stop offset=".52" stopColor="#587473" />
            <stop offset=".93" stopColor="#405b5b" />
            <stop offset=".97" stopColor="#2a4041" />
            <stop offset="1" stopColor="#152321" />
          </linearGradient>
          <linearGradient id="shine">
            <stop stopColor="#172728" stopOpacity=".87" />
            <stop offset=".013" stopColor="#b8c7bd" stopOpacity=".3" />
            <stop offset=".032" stopColor="#fffce3" stopOpacity=".6" />
            <stop offset=".06" stopColor="#c7d7cc" stopOpacity=".09" />
            <stop offset=".72" stopColor="#30403d" stopOpacity="0" />
            <stop offset=".95" stopColor="#1d302e" stopOpacity=".38" />
            <stop offset=".98" stopColor="#3b4e49" stopOpacity=".24" />
            <stop offset="1" stopColor="#122323" stopOpacity=".92" />
          </linearGradient>
          <linearGradient id="badge" x2=".9" y2=".4">
            <stop stopColor="#ad957c" />
            <stop offset=".12" stopColor="#f8ebd3" />
            <stop offset=".64" stopColor="#e9d8bd" />
            <stop offset="1" stopColor="#c7b196" />
          </linearGradient>
          <linearGradient id="rubber" x2="0" y2="1">
            <stop stopColor="#161414" />
            <stop offset=".22" stopColor="#635f55" />
            <stop offset=".45" stopColor="#292721" />
            <stop offset="1" stopColor="#070504" />
          </linearGradient>
          <radialGradient id="screw" cx=".32" cy=".26" r=".75">
            <stop stopColor="white" />
            <stop offset=".25" stopColor="#ddcaae" />
            <stop offset=".72" stopColor="#806b54" />
            <stop offset="1" stopColor="#39291c" />
          </radialGradient>
          <path
            id="base"
            d="M106 85 H694 Q730 85 739 137 L759 298 Q762 319 743 321 H57 Q38 319 41 298 L61 137 Q70 85 106 85Z"
          />
          <path
            id="upper"
            d="M94 119 L106 55 Q112 15 143 15 H657 Q688 15 694 55 L706 119Z"
          />
          <g id="pin">
            <circle r="9" cy="1" fill="#ffefcd" />
            <circle r="9" fill="url(#screw)" stroke="#4c3e30" />
            <path d="M-6 0H6" stroke="#362619" strokeWidth="2.4" />
            <path d="M-6 1.4H6" stroke="#f1dfc6" />
          </g>
        </defs>
        {[72, 632].map((x) => (
          <rect
            key={x}
            x={x}
            y="308"
            width="96"
            height="31"
            rx="11"
            fill="url(#rubber)"
          />
        ))}
        <use
          href="#upper"
          fill="url(#cover)"
          stroke="#334543"
          strokeWidth="2"
        />
        <use href="#upper" fill="url(#shine)" />
        <rect
          x="119"
          y="22"
          width="562"
          height="101"
          rx="23"
          fill="url(#rubber)"
          stroke="url(#brass)"
          strokeWidth="7"
        />
        {[124, 650].map((x) => (
          <g key={x}>
            <path d={`M${x} 116v-58q0-36 17-36h10v94Z`} fill="url(#brass)" />
            <rect
              x={x + 12}
              y="27"
              width="9"
              height="86"
              rx="4"
              fill="#2e2620"
            />
          </g>
        ))}
        <use href="#base" fill="url(#cover)" stroke="#273f3d" strokeWidth="2" />
        <use href="#base" fill="url(#shine)" />
        <path
          d="M52 293L748 293"
          stroke="#bac6bb"
          strokeOpacity=".7"
          strokeWidth="2"
        />
        <path d="M45 298H755" stroke="#182b2b" strokeWidth="4" />
        <path d="M44 301H756" stroke="#b8bdaa" strokeWidth="2" />
        {[100, 700].map((x) => (
          <g key={x} transform={`translate(${x} 241)`}>
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i}>
                <rect
                  x="-28"
                  y={i * 9 + 2}
                  width="56"
                  height="4"
                  rx="2"
                  fill="#92a6a0"
                />
                <rect
                  x="-28"
                  y={i * 9}
                  width="56"
                  height="4"
                  rx="2"
                  fill="#273b39"
                />
              </g>
            ))}
          </g>
        ))}
        <rect
          x="89"
          y="100"
          width="622"
          height="126"
          rx="24"
          fill="#172523"
          opacity=".6"
        />
        <rect
          x="90"
          y="96"
          width="620"
          height="123"
          rx="21"
          fill="url(#brass)"
          stroke="#3e352a"
          strokeWidth="3"
        />
        <rect
          x="99"
          y="105"
          width="602"
          height="105"
          rx="14"
          fill="url(#badge)"
          stroke="#564738"
          strokeWidth="2"
        />
        <rect
          x="104"
          y="110"
          width="592"
          height="95"
          rx="10"
          fill="none"
          stroke="#fff4de"
          strokeOpacity=".7"
        />
        <use href="#pin" transform="translate(126 156) rotate(-39)" />
        <use href="#pin" transform="translate(674 156) rotate(31)" />
        <rect
          x="140"
          y="185"
          width="520"
          height="58"
          rx="12"
          fill="url(#brass)"
          stroke="#584735"
          strokeWidth="2"
        />
        <rect
          x="149"
          y="194"
          width="502"
          height="41"
          rx="7"
          fill="#170f0a"
          stroke="#231a10"
          strokeWidth="4"
        />
        <path d="M154 232H646" stroke="#8a7760" strokeWidth="3" />
      </svg>
      <div className="brandplate">BriefReady</div>
      <span className="lamp" />
      <button
        type="button"
        className="lever"
        aria-label="Pull lever to generate draft"
        title="Generate draft"
        disabled={busy}
        onClick={onPrint}
      >
        <span />
      </button>
    </div>
  );
}
