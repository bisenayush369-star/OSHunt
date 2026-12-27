import { ImageResponse } from "next/og"
import { SITE_URL } from "@/components/site/config"

export const alt = "OSHunt: find open-source work you can finish"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

// "OSHunt" in Inter Bold, the face the footer uses, drawn as outlines so this image needs no font file. OS takes the accent colour.
const WORDMARK = {
  box: "94 -1510 7414.2 1532",
  os: "M789 20Q592 20 434.5 -70Q277 -160 185.5 -331Q94 -502 94 -744Q94 -987 185.5 -1158.5Q277 -1330 434.5 -1420Q592 -1510 789 -1510Q987 -1510 1144 -1420Q1301 -1330 1392.5 -1158.5Q1484 -987 1484 -744Q1484 -502 1392.5 -331Q1301 -160 1144 -70Q987 20 789 20ZM789 -251Q905 -251 991.5 -307.5Q1078 -364 1126 -474.5Q1174 -585 1174 -744Q1174 -905 1126 -1015.5Q1078 -1126 991.5 -1182.5Q905 -1239 789 -1239Q674 -1239 587 -1182Q500 -1125 452 -1014.5Q404 -904 404 -744Q404 -585 452 -475Q500 -365 587 -308Q674 -251 789 -251ZM2218 22Q2039 22 1906.5 -33Q1774 -88 1700 -196Q1626 -304 1622 -462H1919Q1925 -387 1964 -336.5Q2003 -286 2068 -261Q2133 -236 2215 -236Q2297 -236 2357.5 -259.5Q2418 -283 2452 -326Q2486 -369 2486 -426Q2486 -477 2455.5 -511.5Q2425 -546 2368 -571Q2311 -596 2229 -615L2065 -656Q1876 -702 1769 -800.5Q1662 -899 1662 -1061Q1662 -1196 1734.5 -1297Q1807 -1398 1933.5 -1454Q2060 -1510 2222 -1510Q2387 -1510 2510 -1453.5Q2633 -1397 2702 -1296.5Q2771 -1196 2773 -1065H2478Q2470 -1155 2401.5 -1204Q2333 -1253 2219 -1253Q2142 -1253 2087 -1231Q2032 -1209 2003.5 -1170Q1975 -1131 1975 -1081Q1975 -1026 2008 -989.5Q2041 -953 2096 -930.5Q2151 -908 2213 -893L2348 -860Q2442 -839 2523 -803Q2604 -767 2665 -714.5Q2726 -662 2759.5 -590Q2793 -518 2793 -424Q2793 -289 2725 -188.5Q2657 -88 2528 -33Q2399 22 2218 22Z",
  hunt: "M2972.1 0V-1490H3277.1V-888H3926.1V-1490H4232.1V0H3926.1V-635H3277.1V0ZM4839.1 14Q4723.1 14 4636.1 -36.5Q4549.1 -87 4501.6 -181.5Q4454.1 -276 4454.1 -407V-1118H4754.1V-459Q4754.1 -355 4808.1 -296Q4862.1 -237 4956.1 -237Q5020.1 -237 5069.1 -264.5Q5118.1 -292 5145.6 -344.5Q5173.1 -397 5173.1 -471V-1118H5474.1V0H5190.1L5187.1 -233Q5144.1 -125 5069.1 -62Q4978.1 14 4839.1 14ZM5988.2 -647V0H5688.2V-1118H5971.2L5975.2 -887Q6018.2 -993 6092.2 -1056Q6181.2 -1132 6323.2 -1132Q6439.2 -1132 6525.7 -1081.5Q6612.2 -1031 6659.7 -936.5Q6707.2 -842 6707.2 -711V0H6407.2V-659Q6407.2 -763 6353.7 -822Q6300.2 -881 6205.2 -881Q6142.2 -881 6092.7 -853.5Q6043.2 -826 6015.7 -774Q5988.2 -722 5988.2 -647ZM7477.2 -1118V-889H7268.2V-327Q7268.2 -274 7291.7 -248.5Q7315.2 -223 7370.2 -223Q7387.2 -223 7418.2 -227.5Q7449.2 -232 7465.2 -236L7508.2 -11Q7458.2 4 7408.7 10Q7359.2 16 7314.2 16Q7146.2 16 7057.2 -66Q6968.2 -148 6968.2 -301V-889H6814.2V-1118H6968.2V-1384H7268.2V-1118Z",
}
const TOOLS = ["Discovery", "Trending", "Hunt", "GitLense"]

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          padding: "72px 80px",
          background: "#090909",
          color: "#ededed",
        }}
      >
        <svg width={503} height={104} viewBox={WORDMARK.box}>
          <path d={WORDMARK.os} fill="#a8ff3e" />
          <path d={WORDMARK.hunt} fill="#ededed" />
        </svg>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", whiteSpace: "nowrap", fontSize: 68, lineHeight: 1.12, letterSpacing: -2 }}>Find open-source work</div>
          <div style={{ display: "flex", whiteSpace: "nowrap", fontSize: 68, lineHeight: 1.12, letterSpacing: -2 }}>you can finish.</div>
          <div style={{ display: "flex", whiteSpace: "nowrap", marginTop: 22, fontSize: 28, color: "#a1a1a8" }}>
            A project, an issue, and a briefing on the repo before you start.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex" }}>
            {TOOLS.map((tool) => (
              <div
                key={tool}
                style={{
                  display: "flex",
                  marginRight: 14,
                  padding: "10px 18px",
                  border: "1px solid #2a2a2d",
                  borderRadius: 6,
                  background: "#0f0f10",
                  fontSize: 24,
                  color: "#c8c8cc",
                }}
              >
                {tool}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "#a1a1a8" }}>{new URL(SITE_URL).host}</div>
        </div>
      </div>
    ),
    { ...size },
  )
}