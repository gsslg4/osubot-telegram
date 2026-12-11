import { IScoreListCardModel } from "presentation/cards/satori/IScoreListCardModel";
import { IScoreListRow } from "presentation/cards/satori/IScoreListRow";
import { IMd3Palette } from "presentation/cards/satori/IMd3Palette";
import { DEFAULT_MD3_PALETTE, hexWithAlpha } from "presentation/cards/satori/Md3Palette";
import {
    MD3_FONT,
    Md3Pill,
    WIDE_CHAR_RE,
    formatGradeDisplay,
    gradeColors,
} from "presentation/cards/satori/Md3Primitives";

/*
 * MD3 Expressive список скоров (топы игрока или лидерборд карты) для satori → resvg.
 * Ширина 1000, высота считается по числу строк. Segmented list rows + Hero Banner Header.
 */

export const ROW_HEIGHT = 86;
export const ROW_GAP = 6;
export const HEADER_HEIGHT = 114;
export const CARD_PADDING = 28;

export interface IScoreListCardProps {
    model: IScoreListCardModel;
    height: number;
    palette?: IMd3Palette;
}

function titleSize(title: string): number {
    let units = 0;
    for (const ch of title) {
        units += WIDE_CHAR_RE.test(ch) ? 1 : 0.56;
    }
    return Math.max(17, Math.min(23, Math.floor(470 / Math.max(units, 1))));
}

function Row({
    row,
    index,
    total,
    palette,
}: {
    row: IScoreListRow;
    index: number;
    total: number;
    palette: IMd3Palette;
}) {
    const isFirst = index === 0;
    const isLast = index === total - 1;
    const isTopOne = row.place === "#1";
    const borderRadius =
        total === 1
            ? "24px"
            : isFirst
              ? "24px 24px 10px 10px"
              : isLast
                ? "10px 10px 24px 24px"
                : "10px";

    const gradeStyle = gradeColors(row.grade, palette);
    const gradeText = formatGradeDisplay(row.grade);

    return (
        <div
            style={{
                display: "flex",
                alignItems: "center",
                width: "100%",
                height: ROW_HEIGHT,
                background: isTopOne ? palette.surfaceHigh : palette.surfaceContainer,
                borderRadius,
                padding: "0 18px",
                gap: 14,
                boxSizing: "border-box",
            }}
        >
            {/* Place Pill */}
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    minWidth: 52,
                    height: 36,
                    padding: "0 10px",
                    borderRadius: 999,
                    background: isTopOne ? palette.primaryContainer : palette.surfaceLow,
                    flexShrink: 0,
                }}
            >
                <span
                    style={{
                        fontSize: 17,
                        fontWeight: 900,
                        color: isTopOne ? palette.onPrimaryContainer : palette.onSurfaceVariant,
                        fontFamily: MD3_FONT,
                        lineHeight: 1,
                    }}
                >
                    {row.place}
                </span>
            </div>

            {/* Optional Map Cover Thumbnail */}
            {row.cover ? (
                <img
                    src={row.cover}
                    width={78}
                    height={54}
                    style={{
                        width: 78,
                        height: 54,
                        borderRadius: 14,
                        objectFit: "cover",
                        flexShrink: 0,
                    }}
                />
            ) : null}

            {/* Primary & Secondary Text */}
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                    minWidth: 0,
                    gap: 5,
                }}
            >
                <span
                    style={{
                        fontSize: titleSize(row.primary),
                        fontWeight: 900,
                        color: palette.onSurface,
                        fontFamily: MD3_FONT,
                        lineHeight: 1.1,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                    }}
                >
                    {row.primary}
                </span>
                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                    {row.secondary ? (
                        <span
                            style={{
                                fontSize: 15,
                                fontWeight: 700,
                                color: palette.onSurfaceVariant,
                                fontFamily: MD3_FONT,
                                lineHeight: 1.1,
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                            }}
                        >
                            {row.secondary}
                        </span>
                    ) : null}
                    {row.mods ? (
                        <Md3Pill
                            text={row.mods}
                            bg={palette.tertiaryContainer}
                            color={palette.onTertiaryContainer}
                            height={22}
                            fontSize={12}
                        />
                    ) : null}
                </div>
            </div>

            {/* Grade Pill */}
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 44,
                    height: 44,
                    borderRadius: 16,
                    background: gradeStyle.fill,
                    border: `2px solid ${gradeStyle.stroke}`,
                    flexShrink: 0,
                }}
            >
                <span
                    style={{
                        fontSize: gradeText.length >= 2 ? 17 : 21,
                        fontWeight: 900,
                        color: gradeStyle.text,
                        fontFamily: MD3_FONT,
                        lineHeight: 1,
                    }}
                >
                    {gradeText}
                </span>
            </div>

            {/* Accuracy & Combo */}
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-end",
                    minWidth: 112,
                    gap: 4,
                    flexShrink: 0,
                }}
            >
                <span
                    style={{
                        fontSize: 18,
                        fontWeight: 900,
                        color: palette.onSurface,
                        fontFamily: MD3_FONT,
                        lineHeight: 1,
                    }}
                >
                    {row.accuracy}
                </span>
                <span
                    style={{
                        fontSize: 14,
                        fontWeight: 700,
                        color: palette.onSurfaceVariant,
                        fontFamily: MD3_FONT,
                        lineHeight: 1,
                    }}
                >
                    {row.combo}
                </span>
            </div>

            {/* PP Pill */}
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-end",
                    justifyContent: "center",
                    minWidth: 118,
                    height: 56,
                    padding: "0 14px",
                    borderRadius: 18,
                    background: isTopOne ? palette.primaryContainer : palette.secondaryContainer,
                    flexShrink: 0,
                    gap: 3,
                }}
            >
                <span
                    style={{
                        fontSize: 21,
                        fontWeight: 900,
                        color: isTopOne ? palette.onPrimaryContainer : palette.onSecondaryContainer,
                        fontFamily: MD3_FONT,
                        lineHeight: 1,
                        whiteSpace: "nowrap",
                    }}
                >
                    {row.pp ? `${row.pp} pp` : "—"}
                </span>
                {row.fcPp ? (
                    <span
                        style={{
                            fontSize: 12,
                            fontWeight: 800,
                            color: hexWithAlpha(
                                isTopOne ? palette.onPrimaryContainer : palette.onSecondaryContainer,
                                0.78
                            ),
                            fontFamily: MD3_FONT,
                            lineHeight: 1,
                            whiteSpace: "nowrap",
                        }}
                    >
                        FC {row.fcPp}
                    </span>
                ) : null}
            </div>
        </div>
    );
}

export function OsuScoreListCard({ model, height, palette }: IScoreListCardProps) {
    const p = palette ?? DEFAULT_MD3_PALETTE;

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                width: 1000,
                height,
                background: p.surfaceLowest,
                color: p.onSurface,
                fontFamily: MD3_FONT,
                overflow: "hidden",
                boxSizing: "border-box",
            }}
        >
            {/* Hero Header */}
            <div
                style={{
                    position: "relative",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "flex-end",
                    width: 1000,
                    height: HEADER_HEIGHT,
                    padding: "18px 30px 16px",
                    gap: 6,
                    boxSizing: "border-box",
                    overflow: "hidden",
                    background: `linear-gradient(135deg, ${p.primaryContainer} 0%, ${p.surfaceHigh} 55%, ${p.surfaceLowest} 100%)`,
                }}
            >
                {model.headerCover ? (
                    <img
                        src={model.headerCover}
                        width={1000}
                        height={HEADER_HEIGHT}
                        style={{
                            position: "absolute",
                            left: 0,
                            top: 0,
                            width: 1000,
                            height: HEADER_HEIGHT,
                            objectFit: "cover",
                        }}
                    />
                ) : null}

                <div
                    style={{
                        position: "absolute",
                        left: 0,
                        top: 0,
                        width: 1000,
                        height: HEADER_HEIGHT,
                        display: "flex",
                        background: `linear-gradient(180deg, ${p.scrimTop} 0%, ${p.scrimMid} 54%, ${p.scrimBottom} 100%)`,
                    }}
                />

                <span
                    style={{
                        position: "relative",
                        fontSize: 30,
                        fontWeight: 900,
                        color: "#ffffff",
                        fontFamily: MD3_FONT,
                        lineHeight: 1.05,
                        letterSpacing: -0.5,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        textShadow: "0 2px 10px rgba(0, 0, 0, 0.55)",
                    }}
                >
                    {model.header}
                </span>
                <span
                    style={{
                        position: "relative",
                        fontSize: 16,
                        fontWeight: 700,
                        color: hexWithAlpha(p.onSurface, 0.85),
                        fontFamily: MD3_FONT,
                        lineHeight: 1.1,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                    }}
                >
                    {model.subheader}
                </span>
            </div>

            {/* Segmented List Body */}
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    padding: `6px 26px ${CARD_PADDING}px`,
                    gap: ROW_GAP,
                    boxSizing: "border-box",
                }}
            >
                {model.rows.map((row, index) => (
                    <Row
                        key={`${row.place}-${index}`}
                        row={row}
                        index={index}
                        total={model.rows.length}
                        palette={p}
                    />
                ))}
            </div>
        </div>
    );
}
