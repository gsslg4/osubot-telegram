import type { CSSProperties } from "react";
import { IMd3Palette } from "presentation/cards/satori/IMd3Palette";

export const MD3_FONT = "Nunito, NotoSansSC";

export const WIDE_CHAR_RE = /[⺀-鿿぀-ヿ가-힯豈-﫿＀-￯]/;

export function formatGradeDisplay(grade?: string): string {
    const g = (grade ?? "").toUpperCase();
    if (g === "XH" || g === "SSH" || g === "X" || g === "SS") {
        return "SS";
    }
    if (g === "SH") {
        return "S";
    }
    return g || "?";
}

export function gradeColors(
    grade: string | undefined,
    palette: IMd3Palette
): { fill: string; stroke: string; text: string } {
    const g = (grade ?? "").toUpperCase();
    if (g === "F") {
        return {
            fill: palette.errorContainer,
            stroke: palette.onErrorContainer,
            text: palette.onErrorContainer,
        };
    }
    if (g === "XH" || g === "SSH" || g === "X" || g === "SS") {
        return {
            fill: palette.primaryContainer,
            stroke: palette.primary,
            text: palette.onPrimaryContainer,
        };
    }
    return {
        fill: palette.tertiaryContainer,
        stroke: palette.tertiary,
        text: palette.onTertiaryContainer,
    };
}

export function Md3Pill({
    text,
    bg,
    color,
    dot,
    border,
    height = 30,
    fontSize = 15,
}: {
    text: string;
    bg: string;
    color: string;
    dot?: string;
    border?: string;
    height?: number;
    fontSize?: number;
}) {
    return (
        <div
            style={{
                display: "flex",
                alignItems: "center",
                height,
                padding: "0 13px",
                borderRadius: 999,
                background: bg,
                border: border ? `1px solid ${border}` : undefined,
            }}
        >
            {dot ? (
                <div
                    style={{
                        display: "flex",
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        background: dot,
                        marginRight: 8,
                    }}
                />
            ) : null}
            <span
                style={{
                    fontSize,
                    fontWeight: 800,
                    color,
                    fontFamily: MD3_FONT,
                    lineHeight: 1,
                    letterSpacing: 0.3,
                    whiteSpace: "nowrap",
                }}
            >
                {text}
            </span>
        </div>
    );
}

export function BentoTile({
    label,
    value,
    sub,
    bg,
    labelColor,
    valueColor,
    position = "middle",
    valueSize = 26,
    align = "flex-start",
    style,
}: {
    label: string;
    value: string;
    sub?: string;
    bg: string;
    labelColor: string;
    valueColor: string;
    position?: "first" | "middle" | "last" | "single";
    valueSize?: number;
    align?: "flex-start" | "center" | "flex-end";
    style?: CSSProperties;
}) {
    const borderRadius =
        position === "single"
            ? "26px"
            : position === "first"
              ? "26px 10px 10px 26px"
              : position === "last"
                ? "10px 26px 26px 10px"
                : "10px";

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                alignItems: align,
                flex: 1,
                flexBasis: 0,
                minWidth: 0,
                background: bg,
                borderRadius,
                padding: "13px 18px",
                gap: 5,
                ...style,
            }}
        >
            <span
                style={{
                    fontSize: 13,
                    fontWeight: 800,
                    color: labelColor,
                    fontFamily: MD3_FONT,
                    lineHeight: 1,
                    letterSpacing: 0.7,
                    textTransform: "uppercase",
                    whiteSpace: "nowrap",
                }}
            >
                {label}
            </span>
            <div style={{ display: "flex", alignItems: "baseline", gap: 6, minWidth: 0 }}>
                <span
                    style={{
                        fontSize: valueSize,
                        fontWeight: 900,
                        color: valueColor,
                        fontFamily: MD3_FONT,
                        lineHeight: 1,
                        letterSpacing: -0.4,
                        whiteSpace: "nowrap",
                    }}
                >
                    {value}
                </span>
                {sub ? (
                    <span
                        style={{
                            fontSize: 14,
                            fontWeight: 700,
                            color: labelColor,
                            fontFamily: MD3_FONT,
                            lineHeight: 1,
                            whiteSpace: "nowrap",
                        }}
                    >
                        {sub}
                    </span>
                ) : null}
            </div>
        </div>
    );
}

/**
 * MD3 Expressive wavy progress indicator rendered as inline SVG for Satori.
 */
export function WavyProgressBar({
    progress,
    width,
    height = 16,
    activeColor,
    trackColor,
    strokeWidth = 4.5,
    wavelength = 22,
    amplitude = 4.5,
}: {
    progress: number;
    width: number;
    height?: number;
    activeColor: string;
    trackColor: string;
    strokeWidth?: number;
    wavelength?: number;
    amplitude?: number;
}) {
    const clamped = Math.max(0, Math.min(100, progress));
    const pad = Math.ceil(strokeWidth);
    const usable = Math.max(10, width - pad * 2);
    const activeEnd = pad + (usable * clamped) / 100;
    const midY = height / 2;
    const half = wavelength / 2;

    let d = "";
    if (clamped > 1) {
        let x = pad;
        d = `M ${x.toFixed(1)} ${midY.toFixed(1)}`;
        let sign = -1;
        while (x + half <= activeEnd) {
            const cx = x + half / 2;
            const cy = midY + sign * amplitude;
            const nx = x + half;
            d += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)}, ${nx.toFixed(1)} ${midY.toFixed(1)}`;
            x = nx;
            sign = -sign;
        }
        if (activeEnd - x > 2) {
            const rem = activeEnd - x;
            const cx = x + rem / 2;
            const cy = midY + sign * amplitude * (rem / half);
            d += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)}, ${activeEnd.toFixed(1)} ${midY.toFixed(1)}`;
        }
    }

    const trackStart = Math.min(width - pad, activeEnd + (clamped > 1 ? 8 : 0));

    return (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
            {trackStart < width - pad - 2 ? (
                <line
                    x1={trackStart}
                    y1={midY}
                    x2={width - pad}
                    y2={midY}
                    stroke={trackColor}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                />
            ) : null}
            {d ? (
                <path
                    d={d}
                    fill="none"
                    stroke={activeColor}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            ) : null}
        </svg>
    );
}

/**
 * MD3 Expressive 10-lobe scalloped cookie badge for osu! score grades.
 */
export function ScallopedGradeBadge({
    grade,
    palette,
    size = 92,
}: {
    grade?: string;
    palette: IMd3Palette;
    size?: number;
}) {
    const label = formatGradeDisplay(grade);
    const colors = gradeColors(grade, palette);
    const fontSize = label.length >= 2 ? Math.round(size * 0.38) : Math.round(size * 0.46);

    return (
        <div
            style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: size,
                height: size,
                flexShrink: 0,
            }}
        >
            <svg
                width={size}
                height={size}
                viewBox="0 0 100 100"
                style={{ position: "absolute", left: 0, top: 0 }}
            >
                <path
                    fill={colors.fill}
                    stroke={colors.stroke}
                    strokeWidth="3"
                    d="M50,4 C56,4 60,11 66,13 C72,15 79,11 84,16 C89,21 85,28 87,34 C89,40 96,44 96,50 C96,56 89,60 87,66 C85,72 89,79 84,84 C79,89 72,85 66,87 C60,89 56,96 50,96 C44,96 40,89 34,87 C28,85 21,89 16,84 C11,79 15,72 13,66 C11,60 4,56 4,50 C4,44 11,40 13,34 C15,28 11,21 16,16 C21,11 28,15 34,13 C40,11 44,4 50,4 Z"
                />
            </svg>
            <span
                style={{
                    position: "relative",
                    fontSize,
                    fontWeight: 900,
                    color: colors.text,
                    fontFamily: MD3_FONT,
                    lineHeight: 1,
                    letterSpacing: -1,
                }}
            >
                {label}
            </span>
        </div>
    );
}

export function StarIcon({ size = 15, color }: { size?: number; color: string }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
            <path
                fill={color}
                d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.12 6.5L12 17.3l-5.85 3.07 1.12-6.5-4.72-4.6 6.53-.95L12 2.4z"
            />
        </svg>
    );
}
