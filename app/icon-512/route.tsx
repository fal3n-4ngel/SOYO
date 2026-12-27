import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#f2ebdc",
          borderRadius: 112,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 320,
            height: 320,
            borderRadius: 56,
            backgroundColor: "#23201c",
            color: "#f5efe2",
            fontSize: 180,
            fontWeight: 500,
          }}
        >
          夢
        </div>
      </div>
    ),
    { ...size }
  );
}
