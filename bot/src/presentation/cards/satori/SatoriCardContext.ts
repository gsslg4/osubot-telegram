import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { runtimePaths } from "application/RuntimePaths";
import { downloadRemoteImage } from "infrastructure/http/RemoteImage";
import { extractSeedFromImage } from "presentation/cards/satori/Md3Palette";

const IMAGE_TIMEOUT_MS = 2200;
const RENDER_SCALE = 2;
const IMAGE_CACHE_TTL_MS = 15 * 60 * 1000;
const IMAGE_CACHE_LIMIT = 150;
const CJK_RE = /[⺀-鿿぀-ヿ가-힯豈-﫿＀-￯]/;

const BASE_FONT_SPECS: Array<{ name: string; file: string; weights: readonly number[] }> = [
    { name: "Nunito", file: "Nunito-Medium.ttf", weights: [400, 500] },
    { name: "Nunito", file: "Nunito-Bold.ttf", weights: [700] },
    { name: "Nunito", file: "Nunito-ExtraBold.ttf", weights: [800] },
    { name: "Nunito", file: "Nunito-Black.ttf", weights: [900] },
];

type SatoriFont = Parameters<typeof satori>[1]["fonts"][number];

interface CachedImage {
    value: { dataUri: string; seed?: number };
    expiresAt: number;
}

function elementContainsCjk(node: unknown): boolean {
    if (typeof node === "string") {
        return CJK_RE.test(node);
    }
    if (Array.isArray(node)) {
        return node.some(elementContainsCjk);
    }
    if (node && typeof node === "object" && "props" in node) {
        const props = (node as { props?: { children?: unknown } }).props;
        if (props?.children !== undefined) {
            return elementContainsCjk(props.children);
        }
    }
    return false;
}

/** Общая обвязка карточек на satori: шрифты, кэш картинок и растеризация. */
export class SatoriCardContext {
    private baseFonts?: SatoriFont[];
    private cjkFont?: SatoriFont;
    private readonly imageCache = new Map<string, CachedImage>();

    async toPng(element: React.ReactElement, width: number, height: number): Promise<Buffer> {
        const needsCjk = elementContainsCjk(element);
        const fonts = await this.loadFonts(needsCjk);
        const svg = await satori(element, { width, height, fonts });
        const rendered = new Resvg(svg, { fitTo: { mode: "width", value: width * RENDER_SCALE } }).render();
        return await sharp(rendered.pixels, {
            raw: { width: rendered.width, height: rendered.height, channels: 4 },
        })
            .flatten({ background: "#161018" })
            .jpeg({ quality: 92, mozjpeg: false })
            .toBuffer();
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
        const cacheKey = `${url}|${width}|${withSeed ? 1 : 0}`;
        const cached = this.imageCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
            return cached.value;
        }
        if (cached) {
            this.imageCache.delete(cacheKey);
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
            const encoded = await sharp(image)
                .resize({ width, withoutEnlargement: true })
                .jpeg({ quality: 84, mozjpeg: false })
                .toBuffer();
            const seed = withSeed ? await extractSeedFromImage(encoded) : undefined;
            const value = {
                dataUri: `data:image/jpeg;base64,${encoded.toString("base64")}`,
                seed,
            };
            this.rememberImage(cacheKey, value);
            return value;
        } catch (error) {
            global.logger.warn(`Failed to prepare a card image from ${url}`, error);
            return undefined;
        }
    }

    private rememberImage(key: string, value: { dataUri: string; seed?: number }): void {
        const now = Date.now();
        if (this.imageCache.size >= IMAGE_CACHE_LIMIT) {
            for (const [k, entry] of this.imageCache) {
                if (entry.expiresAt <= now) {
                    this.imageCache.delete(k);
                }
            }
            if (this.imageCache.size >= IMAGE_CACHE_LIMIT) {
                const oldest = this.imageCache.keys().next().value;
                if (oldest !== undefined) {
                    this.imageCache.delete(oldest);
                }
            }
        }
        this.imageCache.set(key, { value, expiresAt: now + IMAGE_CACHE_TTL_MS });
    }

    private async loadFonts(includeCjk: boolean): Promise<SatoriFont[]> {
        if (!this.baseFonts) {
            const loaded: SatoriFont[] = [];
            for (const spec of BASE_FONT_SPECS) {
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
            this.baseFonts = loaded;
        }

        if (!includeCjk) {
            return this.baseFonts;
        }

        if (!this.cjkFont) {
            try {
                const data = await fs.readFile(path.join(runtimePaths.assets, "NotoSansSC-Regular.ttf"));
                this.cjkFont = { name: "NotoSansSC", data, weight: 400, style: "normal" } as SatoriFont;
            } catch (error) {
                global.logger.error("Card font 'NotoSansSC-Regular.ttf' is missing", error);
            }
        }

        return this.cjkFont ? [...this.baseFonts, this.cjkFont] : this.baseFonts;
    }
}
