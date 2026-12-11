import { ServerModule } from "commands/ServerModule";
import { IGameScore } from "games/scores/IGameScore";
import { IKeyboardButton } from "presentation/keyboard/IKeyboardButton";
import { IKeyboardRow } from "presentation/keyboard/IKeyboardRow";
import { makeKeyboard } from "presentation/keyboard/makeKeyboard";
import { ServerCommand } from "commands/ServerCommand";
import { IBeatmap } from "games/IBeatmap";
import { MessageNotModifiedError } from "core/MessageNotModifiedError";
import { Util } from "shared/Util";

const RECENT_PAGE_LIMIT = 10;

export class RecentCommand extends ServerCommand {
    constructor(module: ServerModule) {
        super(
            ["recent", "r", "rp", "к", "кз", "кусуте"],
            module,
            async (self) => {
                let mode = 0;
                if (self.args.mode !== null) {
                    mode = self.args.mode;
                } else if (self.user.dbUser) {
                    mode = self.user.dbUser.mode || 0;
                }

                const requestedPlace = Math.max(1, self.args.place ?? 1);
                let recent: IGameScore;
                let totalRecent = 1;
                let currentIndex = 0;
                let resolvedUserId: string | number | undefined;
                let targetArg = "";

                if (self.module.api.getUserRecentListById) {
                    if (self.user.username?.startsWith("id:")) {
                        resolvedUserId = self.user.username.slice(3);
                    } else if (self.user.username) {
                        const user = await self.module.api.getUser(self.user.username, mode);
                        resolvedUserId = user.id;
                    } else {
                        resolvedUserId = self.user.id || self.user.dbUser.game_id;
                    }
                    if (resolvedUserId !== undefined) {
                        targetArg = ` id:${resolvedUserId}`;
                    }
                    const list = await self.module.api.getUserRecentListById(
                        resolvedUserId,
                        mode,
                        Math.max(RECENT_PAGE_LIMIT, requestedPlace)
                    );
                    if (list.length === 0) {
                        throw new Error("No recent scores found");
                    }
                    totalRecent = list.length;
                    currentIndex = Math.min(requestedPlace - 1, list.length - 1);
                    recent = list[currentIndex];
                } else if (self.user.username) {
                    recent = await self.module.api.getUserRecent(self.user.username, mode, 1);
                } else {
                    const userId = self.user.id || self.user.dbUser.game_id;
                    recent = await self.module.api.getUserRecentById(userId, mode, 1);
                }

                let map: IBeatmap = recent.beatmap;
                if (!map) {
                    map = await self.module.beatmapProvider.getBeatmapById(recent.beatmapId, recent.mode);
                    await map.applyMods(recent.mods);
                }

                const keyboard: IKeyboardRow[] = [];

                if (totalRecent > 1) {
                    const modeFlag = Util.getModeArg(mode);
                    const navRow: IKeyboardButton[] = [];
                    if (currentIndex > 0) {
                        navRow.push({
                            text: "◀️",
                            command: `${self.module.prefix[0]} r${targetArg} ${modeFlag} \\${currentIndex}`,
                        });
                    }
                    navRow.push({
                        text: `${currentIndex + 1} / ${totalRecent}`,
                        command: `${self.module.prefix[0]} r${targetArg} ${modeFlag} \\${currentIndex + 1}`,
                    });
                    if (currentIndex + 1 < totalRecent) {
                        navRow.push({
                            text: "▶️",
                            command: `${self.module.prefix[0]} r${targetArg} ${modeFlag} \\${currentIndex + 2}`,
                        });
                    }
                    keyboard.push(navRow);
                }

                const beatmapUrl = map.url ?? `${self.module.link}/b/${map.id}`;
                const actionRow: IKeyboardButton[] = [];
                if (self.module.api.getScore !== undefined) {
                    actionRow.push({
                        text: `[${self.module.prefix[0].toUpperCase()}] ${self.ctx.tr("my-score-on-map-button")}`,
                        command: `{map${map.id}}${self.module.prefix[0]} c`,
                    });
                }
                if (beatmapUrl.startsWith("http")) {
                    actionRow.push({
                        text: self.ctx.tr("score-beatmap-link"),
                        command: "",
                        url: beatmapUrl,
                    });
                }
                if (actionRow.length > 0) {
                    keyboard.push(actionRow);
                }

                if (self.module.api.getScore !== undefined) {
                    if (self.ctx.isInGroupChat) {
                        keyboard.push([
                            {
                                text: `[${self.module.prefix[0].toUpperCase()}] ${self.ctx.tr("chat-map-leaderboard-button")}`,
                                command: `{map${map.id}}${self.module.prefix[0]} lb`,
                            },
                        ]);
                    }

                    if (recent.has_replay && recent.api_score_id && self.module.api.downloadReplay) {
                        const settingsAllowed = process.env.RENDER_REPLAYS === "true";
                        if (settingsAllowed) {
                            keyboard.push([
                                {
                                    text: self.ctx.tr("render-replay-button"),
                                    command: `render:${self.module.prefix[0]}:${recent.api_score_id}`,
                                },
                            ]);
                        }
                    }
                }

                const replyData = await this.module.bot.replies.scoreData(
                    self.ctx,
                    self.ctx,
                    recent,
                    map,
                    self.module.link
                );

                const sendOptions = {
                    keyboard: makeKeyboard(keyboard),
                    photo: replyData.photo,
                };

                // Edit in place when paging through recent plays via inline buttons
                if (self.ctx.messagePayload && self.args.place > 0) {
                    try {
                        await self.ctx.edit(replyData.text, sendOptions);
                    } catch (error) {
                        if (!(error instanceof MessageNotModifiedError)) {
                            await self.reply(replyData.text, sendOptions);
                        }
                    }
                } else {
                    await self.reply(replyData.text, sendOptions);
                }

                self.module.bot.chatBeatmaps.setMap(self.ctx.chatId, map);
            },
            true
        );
    }
}
