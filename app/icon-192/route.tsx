import { ImageResponse } from "next/og";

export const size = { width: 192, height: 192 };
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
          borderRadius: 42,
          border: "4px solid #dcd2bf",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 120,
            height: 120,
            borderRadius: 20,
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
