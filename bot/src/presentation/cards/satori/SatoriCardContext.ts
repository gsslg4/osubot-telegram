import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { runtimePaths } from "application/RuntimePaths";
import { downloadRemoteImage } from "infrastructure/http/RemoteImage";
import { extractSeedFromImage } from "presentation/cards/satori/Md3Palette";

const IMAGE_TIMEOUT_MS = 4000;
const RENDER_SCALE = 2;

const FONT_SPECS: Array<{ name: string; file: string; weights: readonly number[] }> = [
    { name: "Nunito", file: "Nunito-Medium.ttf", weights: [400, 500] },
    { name: "Nunito", file: "Nunito-Bold.ttf", weights: [700] },
    { name: "Nunito", file: "Nunito-ExtraBold.ttf", weights: [800] },
    { name: "Nunito", file: "Nunito-Black.ttf", weights: [900] },
    { name: "NotoSansSC", file: "NotoSansSC-Regular.ttf", weights: [400, 700, 800, 900] },
];

type SatoriFont = Parameters<typeof satori>[1]["fonts"][number];

/** Общая обвязка карточек на satori: шрифты, картинки и растеризация. */
export class SatoriCardContext {
    private fonts?: SatoriFont[];

    async toPng(element: React.ReactElement, width: number, height: number): Promise<Buffer> {
        const svg = await satori(element, { width, height, fonts: await this.loadFonts() });
        return Buffer.from(new Resvg(svg, { fitTo: { mode: "width", value: width * RENDER_SCALE } }).render().asPng());
    }

    async toDataUri(url: string | undefined, width: number): Promise<string | undefined> {
        const prepared = await this.prepareImage(url, width, false);
        return prepared?.dataUri;
    }

    async prepareImage(
        url: string | undefined,
        width: number,
        withSeed: boolean = true
    ): Promise<{ dataUri: string; seed?: number } | undefined> {
        if (!url) {
            return undefined;
        }
        try {
            const image = await Promise.race([
                downloadRemoteImage(url),
                new Promise<never>((_, reject) =>
                    setTimeout(() => reject(new Error("image download timed out")), IMAGE_TIMEOUT_MS)
                ),
            ]);
            if (!image?.length) {
                return undefined;
            }
            const [png, seed] = await Promise.all([
                sharp(image).resize({ width, withoutEnlargement: true }).png({ compressionLevel: 6 }).toBuffer(),
                withSeed ? extractSeedFromImage(image) : Promise.resolve(undefined),
            ]);
            return {
                dataUri: `data:image/png;base64,${png.toString("base64")}`,
                seed,
            };
        } catch (error) {
            global.logger.warn(`Failed to prepare a card image from ${url}`, error);
            return undefined;
        }
    }

    private async loadFonts(): Promise<SatoriFont[]> {
        if (this.fonts) {
            return this.fonts;
        }

        const loaded: SatoriFont[] = [];
        for (const spec of FONT_SPECS) {
            let data: Buffer;
            try {
                data = await fs.readFile(path.join(runtimePaths.assets, spec.file));
            } catch (error) {
                global.logger.error(`Card font '${spec.file}' is missing`, error);
                continue;
            }
            for (const weight of spec.weights) {
                loaded.push({ name: spec.name, data, weight, style: "normal" } as SatoriFont);
            }
        }

        if (loaded.length === 0) {
            throw new Error("No fonts available for satori cards");
        }

        this.fonts = loaded;
        return loaded;
    }
}
