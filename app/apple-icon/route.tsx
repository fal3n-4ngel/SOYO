import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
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
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 116,
            height: 116,
            borderRadius: 24,
            backgroundColor: "#23201c",
            color: "#f5efe2",
            fontSize: 64,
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
