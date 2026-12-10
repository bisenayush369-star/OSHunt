/**
 * The OSHunt mark: the striped shield from the logo files and the wordmark, both drawn as plain vectors so they stay
 * sharp at every size, need no font download and look the same in the navbar, the footer and the social image.
 *
 * Colours come from the brand files: "OS" and the shield in the brand lime (--os-brand, which a page accent such as amber on Trending does not change), "Hunt" in off-white.
 * The footer uses the one-colour version (`mono`), like the white logo on the live site.
 *
 * The wordmark is Outfit Bold turned into outlines (tracking -0.01em, matched to the brand image), so the logo does
 * not depend on any font being loaded.
 */
const SHIELD =
  "M0 0 0 17.84 68.69 61.95 62.25 70.52 0 30.55 0 44.72 64.43 86.09 85.46 58.12 13.8 12.11 33.87 12.11 89.6 47.89 89.6 0 53.87 0 72.73 12.11 77.51 12.11 77.51 25.85 37.24 0ZM0 56.64 0 70.5 45.95 100 45.95 86.14Z"

const WORD_OS = "M405 718Q325 718 257.5 690Q190 662 139 612Q88 562 60 495.5Q32 429 32 352Q32 274 60 208Q88 142 138 92.5Q188 43 255.5 15.5Q323 -12 403 -12Q482 -12 549.5 15.5Q617 43 667.5 92.5Q718 142 746 208.5Q774 275 774 353Q774 430 746 496.5Q718 563 668 612.5Q618 662 550.5 690Q483 718 405 718ZM403 575Q466 575 513.5 547Q561 519 587 468.5Q613 418 613 352Q613 302 598 261.5Q583 221 555 191.5Q527 162 488.5 146.5Q450 131 403 131Q340 131 292.5 158.5Q245 186 219 235.5Q193 285 193 352Q193 402 208 443Q223 484 250.5 513.5Q278 543 317 559Q356 575 403 575ZM1060 717Q973 717 910.5 688.5Q848 660 796 602L898 501Q932 540 973.5 561.5Q1015 583 1070 583Q1120 583 1147.5 565Q1175 547 1175 515Q1175 486 1157 468Q1139 450 1109.5 437Q1080 424 1044.5 412Q1009 400 974 384.5Q939 369 909.5 345.5Q880 322 862 286.5Q844 251 844 197Q844 132 875.5 85Q907 38 963 13.5Q1019 -11 1092 -11Q1166 -11 1227.5 15Q1289 41 1329 86L1227 187Q1195 154 1162.5 138Q1130 122 1089 122Q1048 122 1024 137.5Q1000 153 1000 182Q1000 209 1018 225.5Q1036 242 1065.5 254Q1095 266 1130.5 278Q1166 290 1201 306Q1236 322 1265.5 346.5Q1295 371 1313 408.5Q1331 446 1331 501Q1331 602 1259 659.5Q1187 717 1060 717Z"
const WORD_HUNT = "M1421 706V0H1578V275H1858V0H2016V706H1858V411H1578V706ZM2343 717Q2276 717 2224.5 689.5Q2173 662 2144 613.5Q2115 565 2115 502V220H2268V500Q2268 525 2276.5 543Q2285 561 2302 571Q2319 581 2343 581Q2377 581 2397 559.5Q2417 538 2417 500V220H2570V501Q2570 565 2541 613.5Q2512 662 2461 689.5Q2410 717 2343 717ZM2977 706V429Q2977 391 2953.5 367.5Q2930 344 2894 344Q2869 344 2850 354.5Q2831 365 2820 384.5Q2809 404 2809 429V706H2656V220H2809V258Q2825 244 2845 233Q2889 210 2945 210Q2999 210 3040.5 235.5Q3082 261 3106 303Q3130 345 3130 395V706ZM3281 706V350H3171V220H3281V19H3434V220H3544V350H3434V706Z"

type Tone = { mono?: boolean }

export function BrandMark({ className = "", mono = false }: { className?: string } & Tone) {
  return (
    <svg viewBox="0 0 89.6 100" className={className} aria-hidden="true" focusable="false" style={{ fill: mono ? "currentColor" : "var(--os-brand, #a8ff3e)" }}>
      <path d={SHIELD} />
    </svg>
  )
}

/** "OSHunt" as outlines. Height sets the size; the width follows. */
export function Wordmark({ className = "", mono = false }: { className?: string } & Tone) {
  return (
    <svg viewBox="32 -12 3512 730" className={className} aria-hidden="true" focusable="false">
      <path d={WORD_OS} style={{ fill: mono ? "currentColor" : "var(--os-brand, #a8ff3e)" }} />
      <path d={WORD_HUNT} fill="currentColor" />
    </svg>
  )
}

/**
 * The shield and the name together. The navbar draws the coloured one, the footer the one-colour one (`mono`), and
 * both are this component, so the two can never drift apart. Text colour is inherited for "Hunt" and for `mono`.
 */
export function BrandLockup({ mono = false }: Tone) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrandMark className="h-[26px] w-[23.3px] shrink-0" mono={mono} />
      <Wordmark className="h-[17px] w-auto shrink-0" mono={mono} />
      <span className="sr-only">OSHunt</span>
    </span>
  )
}