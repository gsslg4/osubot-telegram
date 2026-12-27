import { IMessageContext } from "core/IMessageContext";
import { MediaFile } from "core/MediaFile";
import fs from "fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Command } from "commands/Command";
import { SimpleCommandsModule } from "commands/modules/simple/SimpleCommandsModule";
import { ServerModule } from "commands/ServerModule";
import { Util } from "shared/Util";
import { IKeyboard } from "presentation/keyboard/IKeyboard";
import { makeKeyboard } from "presentation/keyboard/makeKeyboard";
import { IReplayRenderer } from "games/osu/replays/rendering/IReplayRenderer";
import { IRenderSettings } from "games/osu/replays/rendering/IRenderSettings";
import { IssouBestRenderer } from "games/osu/replays/rendering/IssouBestRenderer";
import { OsrReplay } from "games/osu/replays/OsrReplay";
import { ExperimentalRenderer } from "games/osu/replays/rendering/ExperimentalRenderer";
import { RenderWorkerHub } from "games/osu/replays/rendering/RenderWorkerHub";
import { decodeReplay, readReplayHeader } from "games/osu/performance/OfficialCalculator";
import { runtimePaths } from "application/RuntimePaths";
import { BanchoPerformanceCalculator } from "games/osu/performance/bancho/BanchoPerformanceCalculator";
import { resolveScorePp, shouldDisplayPpEstimate } from "games/osu/performance/PPDisplay";
import { IBeatmap } from "games/IBeatmap";
import { IScorePpDisplay } from "games/osu/performance/IScorePpDisplay";

function escapeHtml(text: string): string {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function buildRenderVideoCaption(
    replay: OsrReplay,
    beatmap: IBeatmap,
    pp: IScorePpDisplay,
    ctx: IMessageContext
): string {
    const beatmapUrl = beatmap.url ?? `https://osu.ppy.sh/b/${beatmap.id}`;
    const stats = beatmap.stats as unknown as {
        stars?: number;
        bpm?: number;
        ar?: number;
        cs?: number;
        od?: number;
        hp?: number;
    };

    const metaParts: string[] = [];
    if (beatmap.author) metaParts.push(`<i>by ${escapeHtml(beatmap.author)}</i>`);
    if (beatmap.status) metaParts.push(escapeHtml(beatmap.status));
    if (stats?.stars !== undefined) metaParts.push(`★ ${stats.stars.toFixed(2)}`);
    if (stats?.bpm !== undefined) metaParts.push(`${Math.round(stats.bpm)} BPM`);

    const diffParts: string[] = [];
    for (const [label, val] of [
        ["CS", stats?.cs],
        ["AR", stats?.ar],
        ["OD", stats?.od],
        ["HP", stats?.hp],
    ] as const) {
        if (val !== undefined) {
            diffParts.push(`${label} ${Util.round(val, 1)}`);
        }
    }

    const acc = `${(replay.accuracy() * 100).toFixed(2)}%`;
    const ppMain = pp.actual !== undefined ? `<b>${pp.actual.toFixed(0)}pp</b>` : undefined;
    const ppFc = shouldDisplayPpEstimate(pp.actual, pp.calculated, pp.fc)
        ? `(${pp.fc.toFixed(0)}pp FC)`
        : undefined;
    const ppStr = [ppMain, ppFc].filter(Boolean).join(" ");
    const modsStr = escapeHtml(replay.mods?.toString() || "NM");

    const scoreHeader = [
        `<b>${escapeHtml(replay.player)}</b>`,
        `<b>${escapeHtml(replay.rank ?? "?")}</b>`,
        `<b>${acc}</b>`,
        ppStr,
        modsStr,
    ]
        .filter(Boolean)
        .join(" · ");

    const comboStr = Util.formatCombo(replay.combo, beatmap.maxCombo);
    const scoreStr = replay.score?.toLocaleString() ?? "0";
    const hitsStr = replay.counts
        .getCountNames(ctx)
        .map((c) => c.value ?? 0)
        .join(" / ");

    const headerLines = [
        `<a href="${escapeHtml(beatmapUrl)}"><b>${escapeHtml(beatmap.artist)} - ${escapeHtml(beatmap.title)} [${escapeHtml(beatmap.version)}]</b></a>`,
        metaParts.join(" · "),
        diffParts.join(" · "),
    ].filter(Boolean);

    const quoteLines = [
        scoreHeader,
        `Combo: <b>${escapeHtml(comboStr)}</b> · Score: <b>${escapeHtml(scoreStr)}</b>`,
        escapeHtml(hitsStr),
    ];

    return `${headerLines.join("\n")}\n\n<blockquote>${quoteLines.join("\n")}</blockquote>`;
}

export class OsuReplay extends Command {
    private static cachedRenderingAnimationId?: string;
    private static cachedRenderingAnimationBuf?: Buffer;
    renderer: IReplayRenderer;
    experimental_renderer: IReplayRenderer;
    rate = {};
    private readonly pendingReplays = new Map<string, { data: Buffer; expiresAt: number }>();

    constructor(module: SimpleCommandsModule) {
        super(["osu_replay"], module, async (ctx) => {
            const MAX_FILE_SIZE = 5 * 1024 * 1024;

            let file: Buffer;
            if (ctx.messagePayload) {
                const messagePayload = ctx.messagePayload.split(":");
                if (messagePayload.length < 2) {
                    return;
                }
                switch (messagePayload[0]) {
                    // Payload kept for buttons sent before the server was encoded.
                    case "render_bancho": {
                        const scoreId = Number(messagePayload[1]);
                        if (isNaN(scoreId)) {
                            return;
                        }
                        file = await this.module.bot.api.bancho.downloadReplay(scoreId);
                        break;
                    }
                    case "render": {
                        if (messagePayload.length < 3) {
                            return;
                        }
                        const scoreId = Number(messagePayload[2]);
                        if (isNaN(scoreId)) {
                            return;
                        }
                        const server = this.module.bot.modules.find(
                            (candidate): candidate is ServerModule =>
                                candidate instanceof ServerModule && candidate.prefix[0] === messagePayload[1]
                        );
                        if (!server?.api.downloadReplay) {
                            return;
                        }
                        file = await server.api.downloadReplay(scoreId);
                        break;
                    }
                    case "render_file": {
                        const cached = this.getPendingReplay(messagePayload[1]);
                        if (!cached) {
                            await ctx.reply(ctx.tr("cant-render"));
                            return;
                        }
                        file = cached;
                        break;
                    }
                    default:
                        return;
                }
            } else {
                if (ctx.getFileSize() > MAX_FILE_SIZE) {
                    await ctx.reply(ctx.tr("file-is-too-big-render"));
                    return;
                }

                const localPath = await ctx.downloadFile();
                try {
                    file = await fs.readFile(localPath);
                } finally {
                    await ctx.removeFile();
                }
            }

            const header = await readReplayHeader(file);
            const beatmap = await module.bot.osuBeatmapProvider.getBeatmapByHash(header.beatmap_hash, header.mode);
            const replay = new OsrReplay(await decodeReplay(file, beatmap));
            await beatmap.applyMods(replay.mods);

            const keyboardRows = [
                ["B", "s"],
                ["G", "g"],
                ["R", "r"],
            ].map((group) => [
                {
                    text: `[${group[0]}] ${ctx.tr("my-score-on-map-button")}`,
                    command: `${group[1]} c ${Util.getModeArg(replay.mode)}`,
                },
                ...(ctx.isInGroupChat
                    ? [
                          {
                              text: `[${group[0]}] ${ctx.tr("chat-map-leaderboard-button")}`,
                              command: `${group[1]} lb ${Util.getModeArg(replay.mode)}`,
                          },
                      ]
                    : []),
            ]);

            const settings = await ctx.userSettings();
            let settingsAllowed = settings.render_enabled || !!ctx.messagePayload;
            if (ctx.isInGroupChat && settingsAllowed && !ctx.messagePayload) {
                const chatSettings = await ctx.chatSettings();
                settingsAllowed = settingsAllowed && chatSettings.render_enabled;
            }

            const fallbackToExperimental =
                !settings.experimental_renderer &&
                !this.renderer.supportGameMode(replay.mode) &&
                this.experimental_renderer.supportGameMode(replay.mode);

            const useExperimental = settings.experimental_renderer || fallbackToExperimental;

            const renderer = useExperimental ? this.experimental_renderer : this.renderer;
            const canRender =
                process.env.RENDER_REPLAYS === "true" && settingsAllowed && renderer.supportGameMode(replay.mode);
            if (
                !ctx.messagePayload &&
                !canRender &&
                process.env.RENDER_REPLAYS === "true" &&
                renderer.supportGameMode(replay.mode) &&
                replay.frameCount >= 1
            ) {
                const token = this.savePendingReplay(file);
                keyboardRows.unshift([
                    {
                        text: ctx.tr("render-replay-button"),
                        command: `render_file:${token}`,
                    },
                ]);
            }
            const keyboard = makeKeyboard(keyboardRows);
            let renderAdditional = canRender
                ? ""
                : ctx.messagePayload
                  ? ctx.tr("cant-render")
                  : "";

            if (canRender && useExperimental) {
                renderAdditional += "\n" + ctx.tr("experimental-renderer-warning");
            }
            let needRender = canRender;
            if (
                needRender &&
                !(useExperimental && ctx.isFromOwner) &&
                !(!useExperimental && RenderWorkerHub.shared.isOnline())
            ) {
                if (this.checkLimit(ctx.senderId)) {
                    needRender = false;
                    renderAdditional =
                        "\n\n" +
                        ctx.tr("render-timeout-warning-minutes", {
                            minutes: 5,
                        });
                } else {
                    this.setLimit(ctx.senderId);
                }
            }

            if (needRender && replay.frameCount < 1) {
                renderAdditional = "\n\n" + ctx.tr("renderer-no-replay-frames");
                needRender = false;
                this.removeLimit(ctx.senderId);
            }

            if (needRender) {
                const rendererAvailable = await renderer.available();
                if (!rendererAvailable) {
                    needRender = false;
                    if (fallbackToExperimental) {
                        renderAdditional = "\n\n" + ctx.tr("experimental-gamemode-unavailable");
                    } else {
                        const rendererName = useExperimental ? "experimental" : "o!rdr";
                        renderAdditional =
                            "\n\n" +
                            ctx.tr("renderer-unavailable", {
                                renderer: rendererName,
                            });
                    }

                    this.removeLimit(ctx.senderId);
                }
            }

            const maxSongLengthMinutes = 15;
            if (needRender && beatmap.stats.length > maxSongLengthMinutes * 60) {
                renderAdditional =
                    "\n\n" +
                    ctx.tr("renderer-max-length-exceeded", {
                        max_minutes: maxSongLengthMinutes,
                    });
                needRender = false;
                this.removeLimit(ctx.senderId);
            }

            let maxStarrate: number;
            switch (beatmap.mode) {
                case 0:
                case 1:
                case 2:
                case 3:
                default:
                    // TODO: adjust by mode and renderer
                    maxStarrate = 20;
                    break;
            }
            if (needRender && beatmap.stats.stars > maxStarrate) {
                renderAdditional =
                    "\n\n" +
                    ctx.tr("renderer-max-starrate-exceeded", {
                        max_stars: maxStarrate,
                    });
                needRender = false;
                this.removeLimit(ctx.senderId);
            }

            const renderHeader =
                ctx.tr("player-name", {
                    player_name: replay.player,
                }) + "\n\n";

            let fullBody = renderAdditional.trim();
            let cover: MediaFile;
            if (!ctx.messagePayload) {
                const replyData = await this.module.bot.replies.scoreData(
                    ctx,
                    ctx,
                    replay,
                    beatmap,
                    "https://osu.ppy.sh"
                );
                fullBody = renderHeader + replyData.text + renderAdditional;
                cover = replyData.photo;
                await ctx.reply(fullBody, {
                    photo: cover,
                    keyboard,
                });
            }
            module.bot.chatBeatmaps.setMap(ctx.chatId, beatmap);

            if (!needRender) {
                if (ctx.messagePayload && fullBody) {
                    await ctx.reply(fullBody);
                }
                return;
            }

            if (ctx.messagePayload) {
                await ctx.answer("").catch(() => {});
            }

            const waitingText = useExperimental
                ? `rendering...\n${ctx.tr("experimental-renderer-warning")}`
                : "rendering...";
            const animation = ctx.platform === "telegram" ? await this.getRenderingAnimation() : undefined;
            const sentRenderMsg = await ctx.reply(waitingText, { animation });
            const sentAnimId = (sentRenderMsg as { animation?: { file_id?: string } } | undefined)?.animation?.file_id;
            if (sentAnimId) {
                OsuReplay.cachedRenderingAnimationId = sentAnimId;
            }

            const renderSettings: IRenderSettings = {
                skin: settings.ordr_skin,
                video: settings.ordr_video,
                storyboard: settings.ordr_storyboard,
                dim: settings.ordr_bgdim,
                pp_counter: settings.ordr_pp_counter,
                ur_counter: settings.ordr_ur_counter,
                hit_counter: settings.ordr_hit_counter,
                strain_graph: settings.ordr_strain_graph,
                isSkinCustom: settings.ordr_is_skin_custom,
                masterVolume: settings.ordr_master_volume,
                musicVolume: settings.ordr_music_volume,
                effectsVolume: settings.ordr_effects_volume,
                scrollSpeed: settings.experimental_scroll_speed,
            };

            await this.module.bot.storage.telemetry.logRenderStart(ctx, replay.mode, useExperimental);
            const ppPromise = resolveScorePp(replay, new BanchoPerformanceCalculator(beatmap, replay.mods)).catch(
                () => ({}) as IScorePpDisplay
            );
            let replayResponse =
                !useExperimental && RenderWorkerHub.shared.isOnline()
                    ? await RenderWorkerHub.shared.render(file, renderSettings, {
                          beatmapSetId: beatmap.setId,
                          beatmapId: beatmap.id,
                      })
                    : undefined;
            if (!replayResponse?.success) {
                if (replayResponse && !replayResponse.success) {
                    global.logger.warn(`Remote render worker failed (${replayResponse.error}), falling back to o!rdr`);
                }
                replayResponse = await renderer.render(file, renderSettings);
            }

            if (replayResponse.success) {
                await this.module.bot.storage.telemetry.logRenderSuccess(ctx, replay.mode, useExperimental);
                const pp = await ppPromise;
                const caption = buildRenderVideoCaption(replay, beatmap, pp, ctx);
                const videoMeta = {
                    url: replayResponse.video.url,
                    width: replayResponse.video.width,
                    height: replayResponse.video.height,
                    duration: Math.ceil(beatmap.stats.length),
                };
                const edited =
                    sentRenderMsg && ctx.editSent
                        ? await ctx.editSent(sentRenderMsg, caption, { video: videoMeta, parseMode: "HTML" })
                        : false;
                if (!edited) {
                    await ctx.reply(caption, {
                        video: videoMeta,
                        parseMode: "HTML",
                    });
                }
            } else {
                await this.module.bot.storage.telemetry.logRenderFailed(
                    ctx,
                    replay.mode,
                    replayResponse.error,
                    useExperimental
                );
                this.removeLimit(ctx.senderId);
                let errorText: string;
                let errorKeyboard: IKeyboard = undefined;
                if (replayResponse.error.includes("This replay is already rendering or in queue")) {
                    errorText = ctx.tr("already-rendering-warning");
                    if (ctx.isInGroupChat) {
                        errorText += "\n\n" + ctx.tr("already-rendering-warning-chat");
                        errorKeyboard = [[{ text: ctx.tr("chat-settings-button"), command: "osu settings" }]];
                    }
                } else if (replayResponse.error.includes("This player is banned from o!rdr")) {
                    errorText = ctx.tr("ordr-ban-warning");
                } else if (replayResponse.error.includes("o!rdr is not ready to take render jobs at the moment")) {
                    const rendererName = useExperimental ? "experimental" : "o!rdr";
                    errorText = ctx.tr("renderer-unavailable", {
                        renderer: rendererName,
                    });
                } else if (replayResponse.error.includes("This skin does not exist")) {
                    const settings = await ctx.userSettings(true);
                    settings.ordr_skin = "whitecatCK1.0";
                    settings.ordr_is_skin_custom = false;
                    await ctx.updateUserSettings(settings);
                    errorText = ctx.tr("renderer-unknown-skin-restored-default");
                } else {
                    errorText = ctx.tr("render-error-text", {
                        error: replayResponse.error,
                    });
                }

                const edited =
                    sentRenderMsg && ctx.editSent
                        ? await ctx.editSent(sentRenderMsg, errorText, { keyboard: errorKeyboard })
                        : false;
                if (!edited) {
                    await ctx.reply(errorText, { keyboard: errorKeyboard });
                }
            }
        });

        this.renderer = new IssouBestRenderer();
        this.experimental_renderer = new ExperimentalRenderer();
    }

    check(name: string, ctx: IMessageContext): boolean {
        return (
            (ctx.hasFile() && ctx.getFileName()?.endsWith(".osr")) ||
            (ctx.messagePayload &&
                (ctx.messagePayload.startsWith("render_bancho:") || ctx.messagePayload.startsWith("render:") || ctx.messagePayload.startsWith("render_file:")))
        );
    }

    private savePendingReplay(data: Buffer): string {
        const now = Date.now();
        for (const [key, entry] of this.pendingReplays) {
            if (entry.expiresAt <= now) {
                this.pendingReplays.delete(key);
            }
        }
        if (this.pendingReplays.size >= 100) {
            const oldest = this.pendingReplays.keys().next().value;
            if (oldest) {
                this.pendingReplays.delete(oldest);
            }
        }
        const token = randomUUID().slice(0, 12);
        this.pendingReplays.set(token, { data, expiresAt: now + 30 * 60 * 1000 });
        return token;
    }

    private getPendingReplay(token?: string): Buffer | undefined {
        if (!token) {
            return undefined;
        }
        const entry = this.pendingReplays.get(token);
        if (!entry) {
            return undefined;
        }
        if (entry.expiresAt <= Date.now()) {
            this.pendingReplays.delete(token);
            return undefined;
        }
        return entry.data;
    }

    private checkLimit(user: number) {
        const TIMEOUT = 300; // 5 mins
        const u = this.rate[user];
        const date = new Date().getTime();
        if (u) {
            return date - u < TIMEOUT * 1000;
        }

        return false;
    }

    private setLimit(user: number) {
        this.rate[user] = new Date().getTime();
    }

    private removeLimit(user: number) {
        this.rate[user] = 0;
    }

    private async getRenderingAnimation(): Promise<MediaFile | undefined> {
        if (OsuReplay.cachedRenderingAnimationId) {
            return OsuReplay.cachedRenderingAnimationId;
        }
        if (!OsuReplay.cachedRenderingAnimationBuf) {
            try {
                OsuReplay.cachedRenderingAnimationBuf = await fs.readFile(
                    path.join(runtimePaths.assets, "rendering.mp4")
                );
            } catch (error) {
                global.logger.warn("Rendering animation asset missing", error);
                return undefined;
            }
        }
        return OsuReplay.cachedRenderingAnimationBuf;
    }
}
