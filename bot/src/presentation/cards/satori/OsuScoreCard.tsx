import { IScoreCardModel } from "presentation/cards/satori/IScoreCardModel";
import { IMd3Palette } from "presentation/cards/satori/IMd3Palette";
import { DEFAULT_MD3_PALETTE, hexWithAlpha } from "presentation/cards/satori/Md3Palette";
import {
    BentoTile,
    MD3_FONT,
    Md3Pill,
    ScallopedGradeBadge,
    StarIcon,
    WIDE_CHAR_RE,
} from "presentation/cards/satori/Md3Primitives";

/*
 * MD3 Expressive карточка скора для satori → resvg. Холст 1000×410.
 * Вариант A: Hero Map Cover Header + Scalloped Cookie Grade Badge + компактный Hero PP & Bento.
 */

export const SCORE_CARD_WIDTH = 1000;
export const SCORE_CARD_HEIGHT = 410;

export interface IScoreCardProps {
    model: IScoreCardModel;
    palette?: IMd3Palette;
}

const HIT_DOT_COLORS = ["#67d8ff", "#6be2a3", "#ffb86c", "#ff6b8b", "#c5a3ff", "#ffd166"];

function titleSize(title: string): number {
    let units = 0;
    for (const ch of title) {
        units += WIDE_CHAR_RE.test(ch) ? 1 : 0.58;
    }
    return Math.max(24, Math.min(38, Math.floor(760 / Math.max(units, 1))));
}

function splitMods(mods: string): string[] {
    const clean = mods.replace(/^\+/, "").trim();
    if (!clean || clean.toUpperCase() === "NM") {
        return [];
    }
    const tokens = clean.match(/[A-Za-z0-9]{2}/g);
    return tokens && tokens.join("").length === clean.length ? tokens : [clean];
}

export function OsuScoreCard({ model, palette }: IScoreCardProps) {
    const p = palette ?? DEFAULT_MD3_PALETTE;
    const mods = splitMods(model.mods);
    const primaryPp = model.pp[0];
    const extraPp = model.pp.slice(1);
    const subtitle = `${model.artist} · [${model.version}] · ${model.mapper}`;

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                width: SCORE_CARD_WIDTH,
                height: SCORE_CARD_HEIGHT,
                background: p.surfaceLowest,
                color: p.onSurface,
                fontFamily: MD3_FONT,
                overflow: "hidden",
                boxSizing: "border-box",
            }}
        >
            {/* Hero Map Cover Header */}
            <div
                style={{
                    position: "relative",
                    display: "flex",
                    alignItems: "flex-end",
                    width: SCORE_CARD_WIDTH,
                    height: 168,
                    padding: "18px 28px 14px",
                    boxSizing: "border-box",
                    overflow: "hidden",
                    background: `linear-gradient(135deg, ${p.primaryContainer} 0%, ${p.surfaceHigh} 55%, ${p.surfaceLowest} 100%)`,
                }}
            >
                {model.cover ? (
                    <img
                        src={model.cover}
                        width={SCORE_CARD_WIDTH}
                        height={168}
                        style={{
                            position: "absolute",
                            left: 0,
                            top: 0,
                            width: SCORE_CARD_WIDTH,
                            height: 168,
                            objectFit: "cover",
                        }}
                    />
                ) : null}

                <div
                    style={{
                        position: "absolute",
                        left: 0,
                        top: 0,
                        width: SCORE_CARD_WIDTH,
                        height: 168,
                        display: "flex",
                        background: `linear-gradient(180deg, ${p.scrimTop} 0%, ${p.scrimMid} 56%, ${p.scrimBottom} 100%)`,
                    }}
                />

                <div
                    style={{
                        position: "relative",
                        display: "flex",
                        alignItems: "center",
                        width: "100%",
                        gap: 18,
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            flex: 1,
                            minWidth: 0,
                            gap: 6,
                        }}
                    >
                        <span
                            style={{
                                fontSize: titleSize(model.title),
                                fontWeight: 900,
                                color: "#ffffff",
                                fontFamily: MD3_FONT,
                                lineHeight: 1.06,
                                letterSpacing: -0.6,
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                            }}
                        >
                            {model.title}
                        </span>
                        <span
                            style={{
                                fontSize: 17,
                                fontWeight: 700,
                                color: hexWithAlpha(p.onSurface, 0.88),
                                fontFamily: MD3_FONT,
                                lineHeight: 1.1,
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                            }}
                        >
                            {subtitle}
                        </span>

                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                            {mods.map((mod) => (
                                <Md3Pill
                                    key={mod}
                                    text={mod}
                                    bg={p.tertiaryContainer}
                                    color={p.onTertiaryContainer}
                                    height={28}
                                    fontSize={14}
                                />
                            ))}
                            {model.status ? (
                                <Md3Pill
                                    text={model.status}
                                    bg={hexWithAlpha(p.surfaceLowest, 0.78)}
                                    color={p.onSurface}
                                    border={p.outlineVariant}
                                    height={28}
                                    fontSize={14}
                                />
                            ) : null}
                            {model.personalTop ? (
                                <Md3Pill
                                    text={model.personalTop}
                                    bg={p.secondaryContainer}
                                    color={p.onSecondaryContainer}
                                    height={28}
                                    fontSize={14}
                                />
                            ) : null}
                            {model.globalRank ? (
                                <Md3Pill
                                    text={`Global ${model.globalRank}`}
                                    bg={p.primaryContainer}
                                    color={p.onPrimaryContainer}
                                    height={28}
                                    fontSize={14}
                                />
                            ) : null}
                            {model.failedAt ? (
                                <Md3Pill
                                    text={model.failedAt}
                                    bg={p.errorContainer}
                                    color={p.onErrorContainer}
                                    height={28}
                                    fontSize={14}
                                />
                            ) : null}
                        </div>
                    </div>

                    <ScallopedGradeBadge grade={model.grade} palette={p} size={96} />
                </div>
            </div>

            {/* Compact Tonal Body */}
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                    padding: "4px 28px 18px",
                    gap: 12,
                    boxSizing: "border-box",
                }}
            >
                {/* Hero PP + Bento Stats + Hits */}
                <div style={{ display: "flex", gap: 12, height: 170, width: "100%" }}>
                    {/* Snug Hero PP Tile */}
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "center",
                            alignItems: "flex-start",
                            background: p.primaryContainer,
                            color: p.onPrimaryContainer,
                            borderRadius: 28,
                            padding: "16px 24px",
                            minWidth: 230,
                            flexShrink: 0,
                            gap: 8,
                        }}
                    >
                        <span
                            style={{
                                fontSize: 13,
                                fontWeight: 800,
                                color: hexWithAlpha(p.onPrimaryContainer, 0.78),
                                fontFamily: MD3_FONT,
                                letterSpacing: 1,
                                textTransform: "uppercase",
                                lineHeight: 1,
                            }}
                        >
                            {primaryPp ? primaryPp.label : "PERFORMANCE"}
                        </span>
                        <span
                            style={{
                                fontSize: 48,
                                fontWeight: 900,
                                color: p.onPrimaryContainer,
                                fontFamily: MD3_FONT,
                                lineHeight: 1,
                                letterSpacing: -1.2,
                                whiteSpace: "nowrap",
                            }}
                        >
                            {primaryPp ? `${primaryPp.value} pp` : "—"}
                        </span>
                        {extraPp.length > 0 ? (
                            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 2 }}>
                                {extraPp.map((entry) => (
                                    <span
                                        key={entry.label}
                                        style={{
                                            fontSize: 15,
                                            fontWeight: 800,
                                            color: hexWithAlpha(p.onPrimaryContainer, 0.86),
                                            fontFamily: MD3_FONT,
                                            lineHeight: 1,
                                            whiteSpace: "nowrap",
                                        }}
                                    >
                                        {entry.label}: {entry.value} pp
                                    </span>
                                ))}
                            </div>
                        ) : null}
                    </div>

                    {/* Right Column: Bento Row + Hits Bar */}
                    <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, gap: 10 }}>
                        <div style={{ display: "flex", gap: 6, height: 108 }}>
                            <BentoTile
                                position="first"
                                label={model.labels.accuracy}
                                value={model.accuracy}
                                bg={p.secondaryContainer}
                                labelColor={hexWithAlpha(p.onSecondaryContainer, 0.82)}
                                valueColor={p.onSecondaryContainer}
                                valueSize={28}
                            />
                            <BentoTile
                                position="middle"
                                label={model.labels.combo}
                                value={model.combo}
                                bg={p.surfaceContainer}
                                labelColor={p.onSurfaceVariant}
                                valueColor={p.onSurface}
                                valueSize={26}
                            />
                            <BentoTile
                                position="last"
                                label={model.labels.score}
                                value={model.score}
                                bg={p.surfaceContainer}
                                labelColor={p.onSurfaceVariant}
                                valueColor={p.onSurface}
                                valueSize={24}
                            />
                        </div>

                        {/* Hits Breakdown Bar */}
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                height: 52,
                                background: p.surfaceLow,
                                borderRadius: 20,
                                padding: "0 20px",
                                gap: 14,
                                boxSizing: "border-box",
                            }}
                        >
                            {model.counts.map((c, idx) => (
                                <div key={`${c.label}-${idx}`} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                    <div
                                        style={{
                                            display: "flex",
                                            width: 10,
                                            height: 10,
                                            borderRadius: 4,
                                            background: HIT_DOT_COLORS[idx % HIT_DOT_COLORS.length],
                                        }}
                                    />
                                    <span
                                        style={{
                                            fontSize: 15,
                                            fontWeight: 700,
                                            color: p.onSurfaceVariant,
                                            fontFamily: MD3_FONT,
                                            lineHeight: 1,
                                        }}
                                    >
                                        {c.label}:
                                    </span>
                                    <span
                                        style={{
                                            fontSize: 17,
                                            fontWeight: 900,
                                            color: p.onSurface,
                                            fontFamily: MD3_FONT,
                                            lineHeight: 1,
                                        }}
                                    >
                                        {c.value}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Clean Bottom Beatmap Facts Strip */}
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "2px 6px 0",
                        boxSizing: "border-box",
                    }}
                >
                    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                        {model.facts.map((fact) => (
                            <div key={fact.label} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                                {fact.label === "★" ? (
                                    <StarIcon size={15} color={p.primary} />
                                ) : (
                                    <span
                                        style={{
                                            fontSize: 14,
                                            fontWeight: 800,
                                            color: p.onSurfaceVariant,
                                            fontFamily: MD3_FONT,
                                            lineHeight: 1,
                                        }}
                                    >
                                        {fact.label}
                                    </span>
                                )}
                                <span
                                    style={{
                                        fontSize: 15,
                                        fontWeight: 900,
                                        color: p.onSurface,
                                        fontFamily: MD3_FONT,
                                        lineHeight: 1,
                                    }}
                                >
                                    {fact.value}
                                </span>
                            </div>
                        ))}
                    </div>
                    {model.date ? (
                        <span
                            style={{
                                fontSize: 14,
                                fontWeight: 700,
                                color: p.onSurfaceVariant,
                                fontFamily: MD3_FONT,
                                lineHeight: 1,
                                whiteSpace: "nowrap",
                            }}
                        >
                            {model.date}
                        </span>
                    ) : null}
                </div>
            </div>
        </div>
    );
}
