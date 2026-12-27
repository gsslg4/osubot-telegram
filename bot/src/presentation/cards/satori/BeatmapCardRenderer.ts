import { ILocalizer } from "localization/ILocalizer";
import { IBeatmap } from "games/IBeatmap";
import { IBeatmapCardModel } from "presentation/cards/satori/IBeatmapCardModel";
import { IPerformanceRequest } from "games/osu/performance/IPerformanceRequest";
import { BEATMAP_CARD_HEIGHT, BEATMAP_CARD_WIDTH, OsuBeatmapCard } from "presentation/cards/satori/OsuBeatmapCard";
import { SatoriCardContext } from "presentation/cards/satori/SatoriCardContext";
import { buildMd3Palette } from "presentation/cards/satori/Md3Palette";
import { BanchoPerformanceCalculator } from "games/osu/performance/bancho/BanchoPerformanceCalculator";
import { Util } from "shared/Util";

const COVER_WIDTH = BEATMAP_CARD_WIDTH;
const INFO_ACCURACIES = [0.95, 0.98, 0.99, 1];

interface IBeatmapNumbers {
    stars?: number;
    bpm?: number;
    length?: number;
    ar?: number;
    cs?: number;
    od?: number;
    hp?: number;
}

export class BeatmapCardRenderer {
    constructor(private readonly context: SatoriCardContext) {}

    /** Инфо о карте: PP на 95/98/99/100% текущими модами. */
    async renderInfo(beatmap: IBeatmap): Promise<Buffer> {
        const calculator = new BanchoPerformanceCalculator(beatmap, beatmap.currentMods);
        const [preparedCover, results] = await Promise.all([
            this.context.prepareImage(beatmap.coverUrl, COVER_WIDTH, true),
            Promise.all(
                INFO_ACCURACIES.map((accuracy) => {
                    const args = Util.createPPArgs(
                        {
                            acc: accuracy,
                            combo: beatmap.maxCombo,
                            hits: beatmap.hitObjectsCount,
                            miss: 0,
                            mods: beatmap.currentMods,
                            counts: { 50: 0 },
                        },
                        beatmap.mode
                    );
                    return calculator.calculate(args);
                })
            ),
        ]);

        const pp: IBeatmapCardModel["pp"] = INFO_ACCURACIES.map((accuracy, index) => ({
            label: `${Math.round(accuracy * 100)}%`,
            value: results[index].pp.toFixed(0),
        }));

        return await this.draw(beatmap, pp, undefined, preparedCover);
    }

    /** PP-карточка: один расчёт по тому, что попросил пользователь. */
    async renderPp(beatmap: IBeatmap, l: ILocalizer, args?: IPerformanceRequest): Promise<Buffer> {
        const calculator = new BanchoPerformanceCalculator(beatmap, beatmap.currentMods);
        const request = Util.createPPArgs(args, beatmap.mode);
        const [preparedCover, result] = await Promise.all([
            this.context.prepareImage(beatmap.coverUrl, COVER_WIDTH, true),
            calculator.calculate(request),
        ]);

        const parts: string[] = [];
        if (args?.acc !== undefined) {
            parts.push(`${l.tr("score-accuracy")} ${(args.acc * 100).toFixed(2)}%`);
        }
        if (args?.combo !== undefined) {
            parts.push(`${l.tr("score-combo")} ${args.combo}x`);
        }
        if (args?.miss) {
            parts.push(`${args.miss} ${l.tr("score-misses")}`);
        }

        return await this.draw(
            beatmap,
            [{ label: "PP", value: result.pp.toFixed(0) }],
            parts.length > 0 ? parts.join(" · ") : undefined,
            preparedCover
        );
    }

    private async draw(
        beatmap: IBeatmap,
        pp: IBeatmapCardModel["pp"],
        note?: string,
        preparedCover?: { dataUri: string; seed?: number }
    ): Promise<Buffer> {
        const cover = preparedCover ?? (await this.context.prepareImage(beatmap.coverUrl, COVER_WIDTH, true));
        const palette = await buildMd3Palette(cover?.seed);
        const stats = beatmap.stats as unknown as IBeatmapNumbers;

        const facts: IBeatmapCardModel["facts"] = [];
        if (stats?.stars !== undefined) {
            facts.push({ label: "★", value: stats.stars.toFixed(2) });
        }
        if (stats?.bpm !== undefined) {
            facts.push({ label: "BPM", value: String(Math.round(stats.bpm)) });
        }
        if (stats?.length !== undefined) {
            facts.push({ label: "LEN", value: Util.formatBeatmapLength(stats.length) });
        }
        for (const [label, value] of [
            ["CS", stats?.cs],
            ["AR", stats?.ar],
            ["OD", stats?.od],
            ["HP", stats?.hp],
        ] as const) {
            if (value !== undefined) {
                facts.push({ label, value: Util.round(value, 1).toString() });
            }
        }

        const model: IBeatmapCardModel = {
            title: beatmap.title,
            artist: beatmap.artist,
            mapper: beatmap.author,
            version: beatmap.version,
            status: beatmap.status,
            mods: beatmap.currentMods?.toString() ?? "",
            facts,
            pp,
            note,
            cover: cover?.dataUri,
        };

        return await this.context.toPng(
            OsuBeatmapCard({ model, palette }),
            BEATMAP_CARD_WIDTH,
            BEATMAP_CARD_HEIGHT
        );
    }
}
