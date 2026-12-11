import type * as McuModule from "@material/material-color-utilities";
import sharp from "sharp";
import { IMd3Palette } from "presentation/cards/satori/IMd3Palette";

// Morasooma / osu! pink fallback when an avatar or beatmap cover is unavailable.
const DEFAULT_SEED_ARGB = 0xffff66ab;

export const DEFAULT_MD3_PALETTE: IMd3Palette = {
    surfaceLowest: "#161018",
    surfaceLow: "#201824",
    surfaceContainer: "#281e2d",
    surfaceHigh: "#332739",
    surfaceHighest: "#3f3146",
    onSurface: "#f7ecf9",
    onSurfaceVariant: "#cbbcd1",
    outlineVariant: "rgba(235, 195, 245, 0.22)",
    primary: "#ff8dc4",
    primaryContainer: "#8e1d5c",
    onPrimaryContainer: "#ffd8e9",
    secondaryContainer: "#4a3556",
    onSecondaryContainer: "#f0d7ff",
    tertiary: "#ffb86c",
    tertiaryContainer: "#6d4310",
    onTertiaryContainer: "#ffddb8",
    errorContainer: "#93000a",
    onErrorContainer: "#ffdad6",
    scrimTop: "rgba(22, 16, 24, 0.16)",
    scrimMid: "rgba(22, 16, 24, 0.56)",
    scrimBottom: "#161018",
};

type Mcu = typeof McuModule;
let mcuPromise: Promise<Mcu> | undefined;

const dynamicImport = new Function("specifier", "return import(specifier)") as (specifier: string) => Promise<Mcu>;

function loadMcu(): Promise<Mcu> {
    if (!mcuPromise) {
        mcuPromise = dynamicImport("@material/material-color-utilities");
    }
    return mcuPromise;
}

export function hexWithAlpha(hex: string, alpha: number): string {
    const clean = hex.replace("#", "");
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export async function extractSeedFromImage(image: Buffer): Promise<number | undefined> {
    try {
        const [{ data }, mcu] = await Promise.all([
            sharp(image).resize(48, 48, { fit: "inside" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
            loadMcu(),
        ]);

        const pixels: number[] = [];
        for (let i = 0; i < data.length; i += 4) {
            const a = data[i + 3];
            if (a < 180) {
                continue;
            }
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            pixels.push(((a & 0xff) << 24) | ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff));
        }

        if (pixels.length === 0) {
            return undefined;
        }

        const quantized = mcu.QuantizerCelebi.quantize(pixels, 32);
        const ranked = mcu.Score.score(quantized, {
            desired: 1,
            fallbackColorARGB: DEFAULT_SEED_ARGB,
            filter: true,
        });
        return ranked[0] ?? DEFAULT_SEED_ARGB;
    } catch {
        return undefined;
    }
}

export async function buildMd3Palette(seedArgb?: number): Promise<IMd3Palette> {
    if (seedArgb === undefined) {
        return DEFAULT_MD3_PALETTE;
    }
    try {
        const mcu = await loadMcu();
        // SchemeVibrant keeps the exact dominant hue of the artwork with rich
        // expressive chroma (unlike SchemeExpressive which shifts hue by +240 deg).
        const scheme = new mcu.SchemeTonalSpot(mcu.Hct.fromInt(seedArgb), true, 0);
        const surfaceLowest = mcu.hexFromArgb(mcu.MaterialDynamicColors.surfaceContainerLowest.getArgb(scheme));
        const outlineVariantHex = mcu.hexFromArgb(mcu.MaterialDynamicColors.outlineVariant.getArgb(scheme));

        return {
            surfaceLowest,
            surfaceLow: mcu.hexFromArgb(mcu.MaterialDynamicColors.surfaceContainerLow.getArgb(scheme)),
            surfaceContainer: mcu.hexFromArgb(mcu.MaterialDynamicColors.surfaceContainer.getArgb(scheme)),
            surfaceHigh: mcu.hexFromArgb(mcu.MaterialDynamicColors.surfaceContainerHigh.getArgb(scheme)),
            surfaceHighest: mcu.hexFromArgb(mcu.MaterialDynamicColors.surfaceContainerHighest.getArgb(scheme)),
            onSurface: mcu.hexFromArgb(mcu.MaterialDynamicColors.onSurface.getArgb(scheme)),
            onSurfaceVariant: mcu.hexFromArgb(mcu.MaterialDynamicColors.onSurfaceVariant.getArgb(scheme)),
            outlineVariant: hexWithAlpha(outlineVariantHex, 0.36),
            primary: mcu.hexFromArgb(mcu.MaterialDynamicColors.primary.getArgb(scheme)),
            primaryContainer: mcu.hexFromArgb(mcu.MaterialDynamicColors.primaryContainer.getArgb(scheme)),
            onPrimaryContainer: mcu.hexFromArgb(mcu.MaterialDynamicColors.onPrimaryContainer.getArgb(scheme)),
            secondaryContainer: mcu.hexFromArgb(mcu.MaterialDynamicColors.secondaryContainer.getArgb(scheme)),
            onSecondaryContainer: mcu.hexFromArgb(mcu.MaterialDynamicColors.onSecondaryContainer.getArgb(scheme)),
            tertiary: mcu.hexFromArgb(mcu.MaterialDynamicColors.tertiary.getArgb(scheme)),
            tertiaryContainer: mcu.hexFromArgb(mcu.MaterialDynamicColors.tertiaryContainer.getArgb(scheme)),
            onTertiaryContainer: mcu.hexFromArgb(mcu.MaterialDynamicColors.onTertiaryContainer.getArgb(scheme)),
            errorContainer: mcu.hexFromArgb(mcu.MaterialDynamicColors.errorContainer.getArgb(scheme)),
            onErrorContainer: mcu.hexFromArgb(mcu.MaterialDynamicColors.onErrorContainer.getArgb(scheme)),
            scrimTop: hexWithAlpha(surfaceLowest, 0.16),
            scrimMid: hexWithAlpha(surfaceLowest, 0.56),
            scrimBottom: surfaceLowest,
        };
    } catch {
        return DEFAULT_MD3_PALETTE;
    }
}
