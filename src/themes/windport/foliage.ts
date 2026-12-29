export type SeasonalArt = "quay" | "market" | "square" | "homes" | "alley" | "headland" | "pasture" | "wheat" | "springhead" | "meadow" | "brook" | "grove" | "rapids" | "ruins" | "valley" | "lake";

function isCanopy(art: SeasonalArt, x: number, y: number) {
  switch (art) {
    case "grove":
      return x > 280 && x < 935 && y < 156;
    case "ruins":
      return x > 485 && x < 981 && y < 200;
    case "brook":
    case "rapids":
      return false;
    case "pasture":
      return x > 95 && x < 610 && y < 215;
    case "springhead":
      return x > 610 && x < 1250 && y < 210;
    case "headland":
    case "wheat":
    case "quay":
    case "market":
      return false;
    case "square":
      return y < 250 && ((x > 245 && x < 512) || x > 1220);
    case "homes":
      return x > 1160 && y < 207;
    case "lake":
      // Continue the valley oak across the seam. Keep the willow green in spring.
      return (x < 165 && y < 310) || (x < 453 && y < 205) || (x < 790 && y < 112);
    case "valley":
      return x > 1800 && y < 310;
    case "meadow":
      return x > 1875 && y < 310;
    case "alley":
      return (x > 1740 && x < 1984 && y < 305) || (x >= 1970 && x < 2150 && y > 248 && y < 391);
  }
}

// Native panorama coordinates. Only tree crowns use blossom and maple colours.
// Vines, planters and pasture get the milder ground palette.
export function tintLeaves(
  pixels: Uint8ClampedArray, width: number, art: SeasonalArt, spring: boolean,
) {
  for (let i = 0; i < pixels.length; i += 4) {
    const x = (i / 4) % width, y = Math.floor(i / 4 / width);
    const crown = isCanopy(art, x, y);
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    const green = Math.min(g - b, g - r + (crown ? 15 : 5));
    const fruit = spring && crown && (art === "homes" || (art === "alley" && x > 1970)) && r > 110 && g > b + 32;
    const amount = fruit ? 1 : Math.min(1, green / 16);
    if (amount <= 0) continue;
    const light = 0.25 * r + 0.65 * g + 0.1 * b;
    let red, blue, mid;
    if (spring && crown) {
      red = light * 1.38 + 75;
      mid = light * 1.13 + 7;
      blue = light * 0.9 + 67;
    } else if (spring) {
      red = r + 16;
      mid = g + 20;
      blue = b + 12;
    } else if (crown) {
      const amber = art === "alley" && x > 1980;
      red = light * 1.42 + 30;
      mid = light * (amber ? 1.09 : 0.85) - 15;
      blue = light * 0.32 + 8;
    } else {
      red = light * 1.32 + 6;
      mid = light * 0.98 - 5;
      blue = light * 0.45;
    }
    pixels[i] += (red - r) * amount;
    pixels[i + 1] += (mid - g) * amount;
    pixels[i + 2] += (blue - b) * amount;
  }
}

// Use the winter painting only to estimate where snow settles. Every output
// pixel keeps the base painting's silhouette and surface detail.
export function settleSnow(base: Uint8ClampedArray, winter: Uint8ClampedArray, width: number) {
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  const stride = width * 4;
  // Read the row above before it has been tinted.
  for (let i = base.length - 4; i >= 0; i -= 4) {
    if (!base[i + 3]) continue;
    const r = base[i], g = base[i + 1], b = base[i + 2];
    const light = 0.25 * r + 0.6 * g + 0.15 * b;
    const above = Math.max(0, i - stride);
    const foliage = g > b + 12 && g > r * 0.86;
    const petal = (r > g * 1.22 && r > b * 0.8) || (b > g * 1.18 && r > g * 1.08)
      || (r > 145 && g > 105 && b < g * 0.54);
    const snowLight = Math.min(winter[i] + 17, winter[i + 1], winter[i + 2]);
    const deposit = clamp((snowLight - 118) / 93) * clamp((winter[i + 2] - winter[i] + 19) / 25);
    const relief = base[above + 3] === 0 ? 1 : clamp((g - base[above + 1] + 9) / 45);
    const tips = foliage ? clamp((light - 42) / 100) * (0.63 + relief * 0.37) : 0;
    let cover = Math.max(tips, deposit * clamp((light - 23) / 105));
    if (petal && !foliage) cover *= 0.12 + relief * 0.26;
    const shade = 0.45 * light + 139;
    base[i] += (Math.min(250, shade + 19) - r) * cover;
    base[i + 1] += (Math.min(253, shade + 29) - g) * cover;
    base[i + 2] += (Math.min(255, shade + 48) - b) * cover;
  }
}

export function landscape(canvas: HTMLCanvasElement, art: SeasonalArt, season: string, snow?: HTMLImageElement) {
  if (!snow && season !== "spring" && season !== "autumn") return canvas;
  const ctx = canvas.getContext("2d")!;
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  if (snow) {
    ctx.drawImage(snow, 0, 0, canvas.width, canvas.height);
    const guide = ctx.getImageData(0, 0, canvas.width, canvas.height);
    settleSnow(frame.data, guide.data, canvas.width);
  } else {
    tintLeaves(frame.data, canvas.width, art, season === "spring");
  }
  ctx.putImageData(frame, 0, 0);
  return canvas;
}
