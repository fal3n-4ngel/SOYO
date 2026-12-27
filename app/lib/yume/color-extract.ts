export function extractDominantColor(imageUrl: string): Promise<string> {
  return new Promise((resolve) => {
    if (!imageUrl || typeof window === "undefined") {
      resolve("#b8867a");
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve("#b8867a");
          return;
        }
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;

        for (let i = 0; i < data.length; i += 4) {
          const pr = data[i];
          const pg = data[i + 1];
          const pb = data[i + 2];
          const max = Math.max(pr, pg, pb);
          const min = Math.min(pr, pg, pb);
          if (max - min > 25 && max > 40) {
            r += pr;
            g += pg;
            b += pb;
            count++;
          }
        }

        if (count === 0) {
          resolve("#b8867a");
          return;
        }

        // Soften saturation slightly for a calm Japanese palette
        const ar = Math.min(205, Math.max(85, Math.round(r / count)));
        const ag = Math.min(205, Math.max(85, Math.round(g / count)));
        const ab = Math.min(205, Math.max(85, Math.round(b / count)));
        resolve(`rgb(${ar}, ${ag}, ${ab})`);
      } catch {
        resolve("#b8867a");
      }
    };
    img.onerror = () => resolve("#b8867a");
    img.src = imageUrl;
  });
}
