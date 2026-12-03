export function PlantIllustration() {
  return (
    <svg
      width="82"
      height="90"
      viewBox="0 0 150 165"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Ilustrasi tanaman indoor"
    >
      {/* Soft shadow */}
      <ellipse cx="75" cy="150" rx="38" ry="7" fill="#C4C4C4" />

      {/* Center stem & leaves */}
      <path
        d="M75 106V52"
        stroke="#6B8E6E"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M75 74C57 68 44 54 44 38C60 38 72 52 75 74Z"
        fill="#8FB792"
      />
      <path
        d="M75 66C94 60 108 46 108 30C91 30 78 44 75 66Z"
        fill="#7CA67F"
      />
      <path
        d="M75 52C67 34 71 18 81 12C88 22 86 38 75 52Z"
        fill="#9CC39F"
      />
      <path
        d="M75 88C61 86 50 78 46 67C58 65 70 74 75 88Z"
        fill="#7CA67F"
      />
      <path
        d="M75 86C90 84 102 76 106 64C93 63 81 72 75 86Z"
        fill="#8FB792"
      />

      {/* Terracotta / Blush Pot */}
      <path d="M46 104H104L96 146H54L46 104Z" fill="#E3B1AE" />
      <rect x="41" y="96" width="68" height="12" rx="5" fill="#DFA8A8" />
    </svg>
  );
}
