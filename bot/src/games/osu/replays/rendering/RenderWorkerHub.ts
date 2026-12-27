import { randomUUID } from "node:crypto";
import { Request, Response } from "express";
import { IRenderResponse } from "games/osu/replays/rendering/IRenderResponse";
import { IRenderSettings } from "games/osu/replays/rendering/IRenderSettings";

const WORKER_ONLINE_WINDOW_MS = 35_000;
const POLL_TIMEOUT_MS = 25_000;
const JOB_TIMEOUT_MS = 180_000;
const VIDEO_TTL_MS = 5 * 60_000;

export interface RenderJobMeta {
    beatmapSetId?: number;
    beatmapId?: number;
}

interface PendingJob {
    jobId: string;
    replayBase64: string;
    settings: IRenderSettings;
    beatmapSetId?: number;
    beatmapId?: number;
}

interface ActiveJob {
    resolve: (result: IRenderResponse) => void;
    timer: NodeJS.Timeout;
}

interface WaitingPoll {
    res: Response;
    timer: NodeJS.Timeout;
}

interface StoredVideo {
    data: Buffer;
    expiresAt: number;
}

export class RenderWorkerHub {
    static readonly shared = new RenderWorkerHub();

    private lastPollAt = 0;
    private readonly queue: PendingJob[] = [];
    private readonly active = new Map<string, ActiveJob>();
    private readonly videos = new Map<string, StoredVideo>();
    private waitingPoll?: WaitingPoll;
    private localSkins: string[] = [];

    private get secret(): string {
        return process.env.RENDER_WORKER_SECRET?.trim() ?? "";
    }

    isEnabled(): boolean {
        return this.secret.length > 0;
    }

    isOnline(): boolean {
        return this.isEnabled() && Date.now() - this.lastPollAt < WORKER_ONLINE_WINDOW_MS;
    }

    isAuthorized(req: Request): boolean {
        const expected = this.secret;
        if (!expected) {
            return false;
        }
        const auth = req.headers.authorization;
        return auth === `Bearer ${expected}`;
    }

    getLocalSkins(): readonly string[] {
        return this.localSkins;
    }

    handleSkins(req: Request, res: Response): void {
        if (!this.isAuthorized(req)) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }
        const raw = (req.body as { skins?: unknown })?.skins;
        if (!Array.isArray(raw)) {
            res.status(400).json({ error: "skins array required" });
            return;
        }
        this.localSkins = Array.from(
            new Set(
                raw
                    .filter((s): s is string => typeof s === "string")
                    .map((s) => s.trim())
                    .filter((s) => s.length > 0)
            )
        ).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
        res.status(200).json({ ok: true, count: this.localSkins.length });
    }

    handlePoll(req: Request, res: Response): void {
        if (!this.isAuthorized(req)) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }

        this.lastPollAt = Date.now();

        const nextJob = this.queue.shift();
        if (nextJob) {
            res.status(200).json(nextJob);
            return;
        }

        if (this.waitingPoll) {
            clearTimeout(this.waitingPoll.timer);
            if (!this.waitingPoll.res.headersSent) {
                this.waitingPoll.res.status(204).end();
            }
            this.waitingPoll = undefined;
        }

        const timer = setTimeout(() => {
            if (this.waitingPoll?.res === res) {
                this.waitingPoll = undefined;
            }
            if (!res.headersSent) {
                res.status(204).end();
            }
        }, POLL_TIMEOUT_MS);

        const entry: WaitingPoll = { res, timer };
        this.waitingPoll = entry;

        req.on("close", () => {
            if (this.waitingPoll === entry) {
                clearTimeout(timer);
                this.waitingPoll = undefined;
            }
        });
    }

    handleResult(req: Request, res: Response): void {
        if (!this.isAuthorized(req)) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }

        const jobId = String(req.params.jobId ?? "");
        const job = this.active.get(jobId);
        if (!job) {
            res.status(404).json({ error: "Unknown or expired job" });
            return;
        }

        clearTimeout(job.timer);
        this.active.delete(jobId);

        if (Buffer.isBuffer(req.body) && req.body.length > 0) {
            const videoId = randomUUID();
            this.pruneVideos();
            this.videos.set(videoId, { data: req.body, expiresAt: Date.now() + VIDEO_TTL_MS });

            const width = Number(req.headers["x-video-width"]) || 1920;
            const height = Number(req.headers["x-video-height"]) || 1080;
            const base = (process.env.RENDER_VIDEO_BASE_URL?.trim() || `http://osubot:${process.env.APP_PORT || 3000}`).replace(/\/+$/, "");

            job.resolve({
                success: true,
                video: {
                    url: `${base}/render-videos/${videoId}.mp4`,
                    width,
                    height,
                    duration: Number(req.headers["x-video-duration"]) || 0,
                },
            });
            res.status(200).json({ ok: true });
            return;
        }

        const errMsg =
            typeof req.body === "object" && req.body && "error" in req.body
                ? String((req.body as { error?: unknown }).error)
                : "Worker returned an empty result";

        job.resolve({ success: false, error: errMsg });
        res.status(200).json({ ok: true });
    }

    getVideo(id: string): Buffer | undefined {
        const entry = this.videos.get(id);
        if (!entry) {
            return undefined;
        }
        if (entry.expiresAt <= Date.now()) {
            this.videos.delete(id);
            return undefined;
        }
        return entry.data;
    }

    async render(file: Buffer, settings: IRenderSettings, meta?: RenderJobMeta): Promise<IRenderResponse> {
        if (!this.isOnline()) {
            return { success: false, error: "Render worker is offline" };
        }

        const jobId = randomUUID();
        const payload: PendingJob = {
            jobId,
            replayBase64: file.toString("base64"),
            settings,
            beatmapSetId: meta?.beatmapSetId,
            beatmapId: meta?.beatmapId,
        };

        return await new Promise<IRenderResponse>((resolve) => {
            const timer = setTimeout(() => {
                this.active.delete(jobId);
                const idx = this.queue.findIndex((j) => j.jobId === jobId);
                if (idx >= 0) {
                    this.queue.splice(idx, 1);
                }
                resolve({ success: false, error: "Render worker timed out" });
            }, JOB_TIMEOUT_MS);

            this.active.set(jobId, { resolve, timer });

            if (this.waitingPoll && !this.waitingPoll.res.headersSent) {
                const { res, timer: pollTimer } = this.waitingPoll;
                clearTimeout(pollTimer);
                this.waitingPoll = undefined;
                res.status(200).json(payload);
            } else {
                this.queue.push(payload);
            }
        });
    }

    private pruneVideos(): void {
        const now = Date.now();
        for (const [id, entry] of this.videos) {
            if (entry.expiresAt <= now) {
                this.videos.delete(id);
            }
        }
    }
}
