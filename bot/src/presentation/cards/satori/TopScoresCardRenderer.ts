import { ILocalizer } from "localization/ILocalizer";
import { IGameUser } from "games/users/IGameUser";
import { IGameScore } from "games/scores/IGameScore";
import { IBeatmap } from "games/IBeatmap";
import { IScoreListCardModel } from "presentation/cards/satori/IScoreListCardModel";
import { IScoreListRow } from "presentation/cards/satori/IScoreListRow";
import {
    CARD_PADDING,
    HEADER_HEIGHT,
    OsuScoreListCard,
    ROW_GAP,
    ROW_HEIGHT,
} from "presentation/cards/satori/OsuScoreListCard";
import { SatoriCardContext } from "presentation/cards/satori/SatoriCardContext";
import { buildMd3Palette } from "presentation/cards/satori/Md3Palette";
import { BanchoPerformanceCalculator } from "games/osu/performance/bancho/BanchoPerformanceCalculator";
import { resolveScorePp, shouldDisplayPpEstimate } from "games/osu/performance/PPDisplay";
import { Util } from "shared/Util";

const CARD_WIDTH = 1000;
const COVER_WIDTH = 220;

export class TopScoresCardRenderer {
    constructor(private readonly context: SatoriCardContext) {}

    async render(
        scores: IGameScore[],
        maps: IBeatmap[],
        user: IGameUser,
        l: ILocalizer,
        startNumber: number = 1
    ): Promise<Buffer> {
        const [banner, builtRows] = await Promise.all([
            this.context.prepareImage(user.profileBackgroundUrl, CARD_WIDTH * 2, true),
            Promise.all(
                scores.map((score, index) =>
                    this.buildRow(score, maps[index], startNumber + index, index === 0)
                )
            ),
        ]);

        const rows = builtRows.map((entry) => entry.row);
        const seed = banner?.seed ?? builtRows[0]?.seed;
        const palette = await buildMd3Palette(seed);

        const model: IScoreListCardModel = {
            header: l.tr("top-scores-card-header"),
            subheader: l.tr("top-scores-card-subheader", {
                player: user.nickname,
                date: Util.formatDate(new Date()),
            }),
            headerCover: banner?.dataUri,
            rows,
        };

        const gaps = Math.max(0, rows.length - 1) * ROW_GAP;
        const height = HEADER_HEIGHT + 6 + rows.length * ROW_HEIGHT + gaps + CARD_PADDING;
        return await this.context.toPng(OsuScoreListCard({ model, height, palette }), CARD_WIDTH, height);
    }

    private async buildRow(
        score: IGameScore,
        beatmap: IBeatmap,
        place: number,
        withSeed: boolean
    ): Promise<{ row: IScoreListRow; seed?: number }> {
        const [pp, cover] = await Promise.all([
            resolveScorePp(score, new BanchoPerformanceCalculator(beatmap, score.mods)),
            this.context.prepareImage(beatmap.coverUrl, COVER_WIDTH, withSeed),
        ]);

        return {
            seed: cover?.seed,
            row: {
                place: `#${place}`,
                primary: beatmap.title,
                secondary: beatmap.version,
                mods: score.mods?.toString() ?? "",
                grade: score.rank,
                pp: pp.actual !== undefined ? pp.actual.toFixed(0) : undefined,
                fcPp: shouldDisplayPpEstimate(pp.actual, pp.calculated, pp.fc) ? pp.fc.toFixed(0) : undefined,
                accuracy: `${(score.accuracy() * 100).toFixed(2)}%`,
                combo: Util.formatCombo(score.combo, beatmap.maxCombo),
                cover: cover?.dataUri,
            },
        };
    }
}
