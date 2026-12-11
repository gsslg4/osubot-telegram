import { IGameUser } from "games/users/IGameUser";
import { IProfileCardLabels } from "presentation/cards/satori/IProfileCardLabels";
import { IMd3Palette } from "presentation/cards/satori/IMd3Palette";
import { DEFAULT_MD3_PALETTE, hexWithAlpha } from "presentation/cards/satori/Md3Palette";
import {
    BentoTile,
    MD3_FONT,
    Md3Pill,
    WIDE_CHAR_RE,
    WavyProgressBar,
} from "presentation/cards/satori/Md3Primitives";

/*
 * MD3 Expressive карточка профиля для satori → resvg. Холст 1000×430.
 * Вариант A: Hero Banner Header + чистый вырез аватарки + segmented tonal bento + wavy level bar.
 */

export const PROFILE_CARD_WIDTH = 1000;
export const PROFILE_CARD_HEIGHT = 400;

export interface IProfileCardProps {
    user: IGameUser;
    labels: IProfileCardLabels;
    serverName: string;
    avatar?: string;
    background?: string;
    palette?: IMd3Palette;
}

const MODES = ["osu!std", "osu!taiko", "osu!catch", "osu!mania"];

const GRADES: Array<[keyof NonNullable<IGameUser["grades"]>, string, string]> = [
    ["ssh", "SS", "#e4ecf6"],
    ["ss", "SS", "#ffd166"],
    ["sh", "S", "#cdd6e2"],
    ["s", "S", "#ffb547"],
    ["a", "A", "#8fe04d"],
];

const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

function nickSize(nick: string): number {
    let units = 0;
    for (const ch of nick) {
        units += WIDE_CHAR_RE.test(ch) ? 1 : 0.6;
    }
    return Math.max(28, Math.min(46, Math.floor(470 / Math.max(units, 1))));
}

function formatPlaytime(playtime: number, labels: IProfileCardLabels): string {
    const hours = Math.floor(playtime / 3600);
    const minutes = Math.floor((playtime % 3600) / 60);
    return `${group(hours)}${labels.hour} ${minutes}${labels.minute}`;
}

export function OsuProfileCard({ user, labels, serverName, avatar, background, palette }: IProfileCardProps) {
    const p = palette ?? DEFAULT_MD3_PALETTE;
    const first = (Array.from(user.nickname)[0] ?? "?").toUpperCase();
    const ppRounded = Math.round(user.pp ?? 0);
    const ppText = `${group(ppRounded)} pp`;
    const ppFontSize = ppRounded >= 10000 ? 40 : 46;
    const progress = Math.max(2, Math.min(100, Math.round(user.levelProgress ?? 0)));
    const modeName = MODES[user.mode ?? 0] ?? "osu!std";
    const globalRankText = user.rank.total ? `#${group(user.rank.total)}` : "—";
    const countryRankText =
        user.country && user.rank.country ? `${user.country.toUpperCase()} · #${group(user.rank.country)}` : undefined;

    const gradeEntries = user.grades
        ? GRADES.map(([key, label, color]) => ({
              key,
              label,
              color,
              count: user.grades?.[key] ?? 0,
          }))
        : [];

    const hasGrades = gradeEntries.length > 0;
    const wavyWidth = hasGrades ? 345 : 690;

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                width: PROFILE_CARD_WIDTH,
                height: PROFILE_CARD_HEIGHT,
                background: p.surfaceLowest,
                color: p.onSurface,
                fontFamily: MD3_FONT,
                overflow: "hidden",
                boxSizing: "border-box",
            }}
        >
            {/* Hero Banner Header */}
            <div
                style={{
                    position: "relative",
                    display: "flex",
                    alignItems: "flex-end",
                    width: PROFILE_CARD_WIDTH,
                    height: 184,
                    padding: "20px 30px 14px",
                    boxSizing: "border-box",
                    overflow: "hidden",
                    background: `linear-gradient(135deg, ${p.primaryContainer} 0%, ${p.surfaceHigh} 52%, ${p.surfaceLowest} 100%)`,
                }}
            >
                {background ? (
                    <img
                        src={background}
                        width={PROFILE_CARD_WIDTH}
                        height={184}
                        style={{
                            position: "absolute",
                            left: 0,
                            top: 0,
                            width: PROFILE_CARD_WIDTH,
                            height: 184,
                            objectFit: "cover",
                        }}
                    />
                ) : null}

                {/* Smooth tonal scrim melting into surfaceLowest */}
                <div
                    style={{
                        position: "absolute",
                        left: 0,
                        top: 0,
                        width: PROFILE_CARD_WIDTH,
                        height: 184,
                        display: "flex",
                        background: `linear-gradient(180deg, ${p.scrimTop} 0%, ${p.scrimMid} 58%, ${p.scrimBottom} 100%)`,
                    }}
                />

                {/* Header Content */}
                <div
                    style={{
                        position: "relative",
                        display: "flex",
                        alignItems: "center",
                        width: "100%",
                        gap: 20,
                    }}
                >
                    {/* Clean surface-cutout avatar squircle (no gradient ring) */}
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: 108,
                            height: 108,
                            borderRadius: 30,
                            background: p.surfaceHigh,
                            border: `4px solid ${p.surfaceLowest}`,
                            overflow: "hidden",
                            flexShrink: 0,
                            boxShadow: "0 10px 26px rgba(0, 0, 0, 0.48)",
                        }}
                    >
                        {avatar ? (
                            <img
                                src={avatar}
                                width={100}
                                height={100}
                                style={{
                                    width: 100,
                                    height: 100,
                                    objectFit: "cover",
                                    borderRadius: 26,
                                }}
                            />
                        ) : (
                            <span
                                style={{
                                    fontSize: 44,
                                    fontWeight: 900,
                                    color: p.primary,
                                    fontFamily: MD3_FONT,
                                }}
                            >
                                {first}
                            </span>
                        )}
                    </div>

                    {/* Nickname & Tonal Pills */}
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            flex: 1,
                            minWidth: 0,
                            gap: 10,
                        }}
                    >
                        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                            <span
                                style={{
                                    fontSize: nickSize(user.nickname),
                                    fontWeight: 900,
                                    color: "#ffffff",
                                    fontFamily: MD3_FONT,
                                    lineHeight: 1.05,
                                    letterSpacing: -0.8,
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    textShadow: "0 2px 12px rgba(0, 0, 0, 0.6)",
                                }}
                            >
                                {user.nickname}
                            </span>
                            {countryRankText ? (
                                <div
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        height: 28,
                                        padding: "0 10px",
                                        borderRadius: 10,
                                        background: hexWithAlpha(p.surfaceLowest, 0.76),
                                        border: `1px solid ${p.outlineVariant}`,
                                        flexShrink: 0,
                                    }}
                                >
                                    <span
                                        style={{
                                            fontSize: 15,
                                            fontWeight: 800,
                                            color: p.onSurface,
                                            fontFamily: MD3_FONT,
                                            lineHeight: 1,
                                        }}
                                    >
                                        {countryRankText}
                                    </span>
                                </div>
                            ) : null}
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <Md3Pill
                                text={serverName}
                                bg={p.primaryContainer}
                                color={p.onPrimaryContainer}
                                dot={p.primary}
                            />
                            <Md3Pill
                                text={modeName}
                                bg={p.secondaryContainer}
                                color={p.onSecondaryContainer}
                            />
                            {user.is_supporter ? (
                                <Md3Pill
                                    text={labels.supporter}
                                    bg={p.tertiaryContainer}
                                    color={p.onTertiaryContainer}
                                />
                            ) : null}
                        </div>
                    </div>

                    {/* Hero PP Container */}
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "flex-end",
                            justifyContent: "center",
                            background: p.primaryContainer,
                            color: p.onPrimaryContainer,
                            borderRadius: 30,
                            padding: "14px 22px",
                            minWidth: 196,
                            flexShrink: 0,
                            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.36)",
                        }}
                    >
                        <span
                            style={{
                                fontSize: ppFontSize,
                                fontWeight: 900,
                                color: p.onPrimaryContainer,
                                fontFamily: MD3_FONT,
                                lineHeight: 1,
                                letterSpacing: -1.2,
                                whiteSpace: "nowrap",
                            }}
                        >
                            {ppText}
                        </span>
                        <span
                            style={{
                                fontSize: 13,
                                fontWeight: 800,
                                color: hexWithAlpha(p.onPrimaryContainer, 0.8),
                                fontFamily: MD3_FONT,
                                lineHeight: 1,
                                letterSpacing: 1,
                                textTransform: "uppercase",
                                marginTop: 6,
                            }}
                        >
                            PERFORMANCE
                        </span>
                    </div>
                </div>
            </div>

            {/* Tonal Bento Body */}
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                    padding: "2px 30px 20px",
                    gap: 14,
                    boxSizing: "border-box",
                }}
            >
                {/* Segmented Bento Row */}
                <div style={{ display: "flex", gap: 6, width: "100%" }}>
                    <BentoTile
                        position="first"
                        label={labels.globalRank}
                        value={globalRankText}
                        bg={p.secondaryContainer}
                        labelColor={hexWithAlpha(p.onSecondaryContainer, 0.82)}
                        valueColor={p.onSecondaryContainer}
                        valueSize={28}
                    />
                    <BentoTile
                        position="middle"
                        label={labels.accuracy}
                        value={`${(user.accuracy ?? 0).toFixed(2)}%`}
                        bg={p.surfaceContainer}
                        labelColor={p.onSurfaceVariant}
                        valueColor={p.onSurface}
                        valueSize={28}
                    />
                    <BentoTile
                        position="middle"
                        label={labels.playcount}
                        value={group(user.playcount ?? 0)}
                        bg={p.surfaceContainer}
                        labelColor={p.onSurfaceVariant}
                        valueColor={p.onSurface}
                        valueSize={28}
                    />
                    <BentoTile
                        position="last"
                        label={labels.playtime}
                        value={formatPlaytime(user.playtime ?? 0, labels)}
                        bg={p.surfaceContainer}
                        labelColor={p.onSurfaceVariant}
                        valueColor={p.onSurface}
                        valueSize={26}
                    />
                </div>

                {/* Bottom Bar: Wavy Level Progress + Grades */}
                <div style={{ display: "flex", alignItems: "center", gap: 12, width: "100%" }}>
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            flex: 1,
                            height: 54,
                            background: p.surfaceLow,
                            borderRadius: 24,
                            padding: "0 18px",
                            gap: 14,
                            boxSizing: "border-box",
                        }}
                    >
                        <Md3Pill
                            text={`${labels.level} ${Math.floor(user.level ?? 0)}`}
                            bg={p.tertiaryContainer}
                            color={p.onTertiaryContainer}
                            height={32}
                            fontSize={15}
                        />
                        <div style={{ display: "flex", alignItems: "center", flex: 1 }}>
                            <WavyProgressBar
                                progress={progress}
                                width={wavyWidth}
                                height={18}
                                activeColor={p.primary}
                                trackColor={p.surfaceHighest}
                                strokeWidth={4.5}
                                wavelength={22}
                                amplitude={4.5}
                            />
                        </div>
                        <span
                            style={{
                                fontSize: 16,
                                fontWeight: 800,
                                color: p.onSurfaceVariant,
                                fontFamily: MD3_FONT,
                                minWidth: 44,
                                textAlign: "right",
                            }}
                        >
                            {progress}%
                        </span>
                    </div>

                    {hasGrades ? (
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                height: 54,
                                background: p.surfaceLow,
                                borderRadius: 24,
                                padding: "0 18px",
                                gap: 12,
                                boxSizing: "border-box",
                            }}
                        >
                            {gradeEntries.map((g) => (
                                <div key={g.key} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                    <div
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            height: 24,
                                            padding: "0 8px",
                                            borderRadius: 999,
                                            background: g.color,
                                        }}
                                    >
                                        <span
                                            style={{
                                                fontSize: 12,
                                                fontWeight: 900,
                                                color: "#141018",
                                                fontFamily: MD3_FONT,
                                                lineHeight: 1,
                                            }}
                                        >
                                            {g.label}
                                        </span>
                                    </div>
                                    <span
                                        style={{
                                            fontSize: 16,
                                            fontWeight: 800,
                                            color: p.onSurface,
                                            fontFamily: MD3_FONT,
                                            lineHeight: 1,
                                        }}
                                    >
                                        {group(g.count)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
