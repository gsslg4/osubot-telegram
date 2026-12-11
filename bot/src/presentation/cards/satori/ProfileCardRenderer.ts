import { ILocalizer } from "localization/ILocalizer";
import { IGameUser } from "games/users/IGameUser";
import { IProfileCardLabels } from "presentation/cards/satori/IProfileCardLabels";
import {
    OsuProfileCard,
    PROFILE_CARD_HEIGHT,
    PROFILE_CARD_WIDTH,
} from "presentation/cards/satori/OsuProfileCard";
import { SatoriCardContext } from "presentation/cards/satori/SatoriCardContext";
import { buildMd3Palette } from "presentation/cards/satori/Md3Palette";

const BACKGROUND_WIDTH = PROFILE_CARD_WIDTH * 2;
const AVATAR_WIDTH = 240;

export class ProfileCardRenderer {
    constructor(private readonly context: SatoriCardContext) {}

    async render(user: IGameUser, l: ILocalizer, serverName: string): Promise<Buffer> {
        const [avatar, background] = await Promise.all([
            this.context.prepareImage(user.profileAvatarUrl, AVATAR_WIDTH, true),
            this.context.prepareImage(user.profileBackgroundUrl, BACKGROUND_WIDTH, true),
        ]);

        const palette = await buildMd3Palette(background?.seed ?? avatar?.seed);

        return await this.context.toPng(
            OsuProfileCard({
                user,
                labels: this.labels(l),
                serverName,
                avatar: avatar?.dataUri,
                background: background?.dataUri,
                palette,
            }),
            PROFILE_CARD_WIDTH,
            PROFILE_CARD_HEIGHT
        );
    }

    private labels(l: ILocalizer): IProfileCardLabels {
        return {
            globalRank: l.tr("card-global-rank"),
            countryRank: l.tr("card-country-rank"),
            accuracy: l.tr("card-accuracy"),
            playcount: l.tr("card-playcount"),
            playtime: l.tr("card-playtime"),
            level: l.tr("card-level"),
            supporter: l.tr("card-supporter"),
            hour: l.tr("card-hour-short"),
            minute: l.tr("card-minute-short"),
        };
    }
}
