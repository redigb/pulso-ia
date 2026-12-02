import { ImageResponse } from "next/og";

/** Ícono para la pantalla de inicio de iOS: símbolo Pulso IA sobre navy (iOS no admite transparencia). */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const SYMBOL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 2 104 100" width="130" height="125"><defs><linearGradient id="g" x1="10" y1="80" x2="104" y2="30" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#00DCEB"/></linearGradient></defs><path d="M46 54H30L16 82H42L60 18L76 82H100" fill="none" stroke="url(#g)" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/><circle cx="92" cy="21" r="12" fill="#FFC800"/></svg>`;

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#101F50",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/svg+xml;utf8,${encodeURIComponent(SYMBOL)}`} width={130} height={125} alt="" />
      </div>
    ),
    size,
  );
}
