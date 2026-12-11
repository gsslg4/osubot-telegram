import { IBeatmapCardModel } from "presentation/cards/satori/IBeatmapCardModel";
import { IMd3Palette } from "presentation/cards/satori/IMd3Palette";
import { DEFAULT_MD3_PALETTE, hexWithAlpha } from "presentation/cards/satori/Md3Palette";
import {
    BentoTile,
    MD3_FONT,
    Md3Pill,
    StarIcon,
    WIDE_CHAR_RE,
    WavyProgressBar,
} from "presentation/cards/satori/Md3Primitives";

/*
 * MD3 Expressive карточка карты / PP-расчёта для satori → resvg. Холст 1000×360.
 * Вариант A: Hero Map Cover Header + компактные Wavy Difficulty Bars + Segmented PP Grid.
 */

export const BEATMAP_CARD_WIDTH = 1000;
export const BEATMAP_CARD_HEIGHT = 360;

export interface IBeatmapCardProps {
    model: IBeatmapCardModel;
    palette?: IMd3Palette;
}

const BAR_LABELS = new Set(["CS", "AR", "OD", "HP"]);

function titleSize(title: string): number {
    let units = 0;
    for (const ch of title) {
        units += WIDE_CHAR_RE.test(ch) ? 1 : 0.58;
    }
    return Math.max(24, Math.min(38, Math.floor(820 / Math.max(units, 1))));
}

function difficultyPercent(label: string, raw: string): number {
    const num = parseFloat(raw);
    if (!Number.isFinite(num)) {
        return 50;
    }
    const max = label === "AR" || label === "OD" ? 11 : 10;
    return Math.max(4, Math.min(100, (num / max) * 100));
}

export function OsuBeatmapCard({ model, palette }: IBeatmapCardProps) {
    const p = palette ?? DEFAULT_MD3_PALETTE;
    const barFacts = model.facts.filter((f) => BAR_LABELS.has(f.label));
    const pillFacts = model.facts.filter((f) => !BAR_LABELS.has(f.label));
    const modsText = model.mods.trim();
    const subtitle = `${model.artist} · [${model.version}] · ${model.mapper}`;

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                width: BEATMAP_CARD_WIDTH,
                height: BEATMAP_CARD_HEIGHT,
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
                    flexDirection: "column",
                    justifyContent: "flex-end",
                    width: BEATMAP_CARD_WIDTH,
                    height: 152,
                    padding: "16px 28px 14px",
                    boxSizing: "border-box",
                    overflow: "hidden",
                    background: `linear-gradient(135deg, ${p.primaryContainer} 0%, ${p.surfaceHigh} 55%, ${p.surfaceLowest} 100%)`,
                }}
            >
                {model.cover ? (
                    <img
                        src={model.cover}
                        width={BEATMAP_CARD_WIDTH}
                        height={152}
                        style={{
                            position: "absolute",
                            left: 0,
                            top: 0,
                            width: BEATMAP_CARD_WIDTH,
                            height: 152,
                            objectFit: "cover",
                        }}
                    />
                ) : null}

                <div
                    style={{
                        position: "absolute",
                        left: 0,
                        top: 0,
                        width: BEATMAP_CARD_WIDTH,
                        height: 152,
                        display: "flex",
                        background: `linear-gradient(180deg, ${p.scrimTop} 0%, ${p.scrimMid} 56%, ${p.scrimBottom} 100%)`,
                    }}
                />

                <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 6, width: "100%" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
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
                        {modsText ? (
                            <Md3Pill
                                text={modsText.startsWith("+") ? modsText : `+${modsText}`}
                                bg={p.primaryContainer}
                                color={p.onPrimaryContainer}
                                height={32}
                                fontSize={15}
                            />
                        ) : null}
                    </div>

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
                        {pillFacts.map((fact, idx) =>
                            fact.label === "★" ? (
                                <div
                                    key={fact.label}
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 6,
                                        height: 26,
                                        padding: "0 12px",
                                        borderRadius: 999,
                                        background: p.tertiaryContainer,
                                    }}
                                >
                                    <StarIcon size={14} color={p.onTertiaryContainer} />
                                    <span
                                        style={{
                                            fontSize: 14,
                                            fontWeight: 800,
                                            color: p.onTertiaryContainer,
                                            fontFamily: MD3_FONT,
                                            lineHeight: 1,
                                        }}
                                    >
                                        {fact.value}
                                    </span>
                                </div>
                            ) : (
                                <Md3Pill
                                    key={fact.label}
                                    text={`${fact.label} ${fact.value}`}
                                    bg={idx === 0 ? p.tertiaryContainer : hexWithAlpha(p.surfaceLowest, 0.78)}
                                    color={idx === 0 ? p.onTertiaryContainer : p.onSurface}
                                    border={idx === 0 ? undefined : p.outlineVariant}
                                    height={26}
                                    fontSize={14}
                                />
                            )
                        )}
                        {model.status ? (
                            <Md3Pill
                                text={model.status}
                                bg={p.secondaryContainer}
                                color={p.onSecondaryContainer}
                                height={26}
                                fontSize={14}
                            />
                        ) : null}
                        {model.note ? (
                            <Md3Pill
                                text={model.note}
                                bg={p.surfaceHigh}
                                color={p.onSurface}
                                height={26}
                                fontSize={14}
                            />
                        ) : null}
                    </div>
                </div>
            </div>

            {/* Compact Tonal Body */}
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                    padding: "4px 28px 20px",
                    gap: 12,
                    boxSizing: "border-box",
                }}
            >
                {/* Wavy Difficulty Bars */}
                {barFacts.length > 0 ? (
                    <div style={{ display: "flex", gap: 10, height: 74, width: "100%" }}>
                        {barFacts.map((fact, idx) => (
                            <div
                                key={fact.label}
                                style={{
                                    display: "flex",
                                    flexDirection: "column",
                                    justifyContent: "center",
                                    flex: 1,
                                    flexBasis: 0,
                                    background: p.surfaceLow,
                                    borderRadius: 20,
                                    padding: "10px 16px",
                                    gap: 8,
                                    boxSizing: "border-box",
                                }}
                            >
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                                    <span
                                        style={{
                                            fontSize: 13,
                                            fontWeight: 800,
                                            color: p.onSurfaceVariant,
                                            fontFamily: MD3_FONT,
                                            letterSpacing: 0.8,
                                        }}
                                    >
                                        {fact.label}
                                    </span>
                                    <span
                                        style={{
                                            fontSize: 21,
                                            fontWeight: 900,
                                            color: p.onSurface,
                                            fontFamily: MD3_FONT,
                                            lineHeight: 1,
                                        }}
                                    >
                                        {fact.value}
                                    </span>
                                </div>
                                <WavyProgressBar
                                    progress={difficultyPercent(fact.label, fact.value)}
                                    width={194}
                                    height={14}
                                    activeColor={idx % 2 === 0 ? p.primary : p.tertiary}
                                    trackColor={p.surfaceHighest}
                                    strokeWidth={4}
                                    wavelength={20}
                                    amplitude={3.8}
                                />
                            </div>
                        ))}
                    </div>
                ) : null}

                {/* Segmented PP Grid */}
                <div style={{ display: "flex", gap: 6, height: 98, width: "100%" }}>
                    {model.pp.map((entry, idx) => {
                        const isOnly = model.pp.length === 1;
                        const isLast = idx === model.pp.length - 1;
                        const position = isOnly
                            ? "single"
                            : idx === 0
                              ? "first"
                              : isLast
                                ? "last"
                                : "middle";

                        return (
                            <BentoTile
                                key={entry.label}
                                position={position}
                                align="center"
                                label={entry.label}
                                value={`${entry.value} pp`}
                                bg={isLast ? p.primaryContainer : p.surfaceContainer}
                                labelColor={isLast ? hexWithAlpha(p.onPrimaryContainer, 0.84) : p.onSurfaceVariant}
                                valueColor={isLast ? p.onPrimaryContainer : p.onSurface}
                                valueSize={isOnly ? 44 : 32}
                            />
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
