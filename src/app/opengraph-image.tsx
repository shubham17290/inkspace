import { ImageResponse } from "next/og";
import { SITE_DESCRIPTION, SITE_NAME } from "@/backend/lib/constants";

/**
 * Default social card (Phase 07.6/07.7) for pages without their own
 * image (homepage, author profiles, tag filters). Article pages with
 * covers override this via their metadata images. Generated at the
 * edge by next/og — no binary asset to maintain.
 */
export const alt = `${SITE_NAME} — independent editorial blogging`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          justifyContent: "center",
          padding: "80px",
          backgroundColor: "#faf6ef",
          color: "#1c1917",
          fontFamily: "Georgia, serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            marginBottom: "36px",
          }}
        >
          <div
            style={{
              width: "14px",
              height: "56px",
              backgroundColor: "#c2410c",
              borderRadius: "4px",
            }}
          />
          <div
            style={{
              fontSize: "30px",
              letterSpacing: "6px",
              textTransform: "uppercase",
              color: "#c2410c",
              fontWeight: 700,
            }}
          >
            InkSpace Journal
          </div>
        </div>
        <div
          style={{
            fontSize: "76px",
            lineHeight: 1.05,
            fontWeight: 700,
            maxWidth: "950px",
          }}
        >
          {SITE_NAME}
        </div>
        <div
          style={{
            marginTop: "28px",
            fontSize: "34px",
            lineHeight: 1.35,
            color: "#57534e",
            maxWidth: "900px",
          }}
        >
          {SITE_DESCRIPTION}
        </div>
      </div>
    ),
    { ...size },
  );
}
