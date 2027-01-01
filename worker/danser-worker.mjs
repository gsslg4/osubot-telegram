#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";

const WORKER_URL = (process.env.WORKER_URL || "https://gsslg4.ulan-u.de").replace(/\/+$/, "");
const WORKER_SECRET = process.env.WORKER_SECRET || "";
const DANSER_BIN = process.env.DANSER_BIN || (process.platform === "win32" ? "danser-cli.exe" : "danser-cli");
const DANSER_DIR = process.env.DANSER_DIR || path.dirname(DANSER_BIN);
const DANSER_SONGS_DIR = process.env.DANSER_SONGS_DIR || "";
const DANSER_OSU_SONGS_DIR = process.env.DANSER_OSU_SONGS_DIR || "";
const DANSER_SKINS_DIR =
    process.env.DANSER_SKINS_DIR ||
    (DANSER_SONGS_DIR ? path.join(path.dirname(DANSER_SONGS_DIR), "Skins") : "");
const LAZER_EXPORTS_DIR = process.env.LAZER_EXPORTS_DIR || "";
const DANSER_OUT_DIR = process.env.DANSER_OUT_DIR || path.join(DANSER_DIR, "videos");
const DANSER_SETTINGS = process.env.DANSER_SETTINGS || "default";
const SONGS_CACHE_MAX_AGE_HOURS = Number(process.env.SONGS_CACHE_MAX_AGE_HOURS ?? 48);
const CACHE_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

let isRendering = false;

if (!WORKER_SECRET) {
    console.error("WORKER_SECRET env var is required");
    process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function findBeatmapDir(dir, beatmapSetId) {
    if (!dir) return null;
    try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        const exact = String(beatmapSetId);
        const prefix = `${beatmapSetId} `;
        const match = entries.find(
            (entry) => entry.isDirectory() && (entry.name === exact || entry.name.startsWith(prefix))
        );
        return match ? path.join(dir, match.name) : null;
    } catch {
        return null;
    }
}

async function touchDir(dir) {
    const now = new Date();
    await fs.utimes(dir, now, now).catch(() => {});
}

async function ensureBeatmap(beatmapSetId) {
    if (!beatmapSetId || !DANSER_SONGS_DIR) {
        return;
    }
    await fs.mkdir(DANSER_SONGS_DIR, { recursive: true }).catch(() => {});
    const existing = await findBeatmapDir(DANSER_SONGS_DIR, beatmapSetId);
    if (existing) {
        await touchDir(existing);
        return;
    }

    if (DANSER_OSU_SONGS_DIR && path.resolve(DANSER_OSU_SONGS_DIR) !== path.resolve(DANSER_SONGS_DIR)) {
        const localDir = await findBeatmapDir(DANSER_OSU_SONGS_DIR, beatmapSetId);
        if (localDir) {
            const destDir = path.join(DANSER_SONGS_DIR, path.basename(localDir));
            try {
                await fs.cp(localDir, destDir, { recursive: true });
                await touchDir(destDir);
                console.log(`Copied local beatmapset ${beatmapSetId} into ${destDir}`);
                return;
            } catch (err) {
                console.warn(`Failed to copy local beatmapset ${beatmapSetId}:`, err.message);
                await fs.rm(destDir, { recursive: true, force: true }).catch(() => {});
            }
        }
    }

    const targetDir = path.join(DANSER_SONGS_DIR, String(beatmapSetId));
    const tmpZip = path.join(os.tmpdir(), `osubot_map_${beatmapSetId}_${Date.now()}.zip`);
    const mirrors = [
        `https://catboy.best/d/${beatmapSetId}`,
        `https://api.nerinyan.moe/d/${beatmapSetId}`,
        `https://osu.direct/api/d/${beatmapSetId}`,
    ];
    for (const url of mirrors) {
        try {
            console.log(`Downloading beatmapset ${beatmapSetId} from ${url}...`);
            const resp = await fetch(url, {
                redirect: "follow",
                headers: { "User-Agent": "osubot-danser-worker/1.0" },
            });
            if (!resp.ok) {
                console.warn(`Mirror returned HTTP ${resp.status} (${url})`);
                continue;
            }
            const buf = Buffer.from(await resp.arrayBuffer());
            if (buf.length < 1024) {
                console.warn(`Mirror returned tiny body (${buf.length}B) (${url})`);
                continue;
            }
            await fs.writeFile(tmpZip, buf);
            await fs.mkdir(targetDir, { recursive: true });
            await extractArchive(tmpZip, targetDir);
            console.log(`Extracted beatmapset ${beatmapSetId} into ${targetDir}`);
            return;
        } catch (err) {
            console.warn(`Mirror failed (${url}):`, err.message);
            await fs.rm(targetDir, { recursive: true, force: true }).catch(() => {});
        } finally {
            await fs.rm(tmpZip, { force: true }).catch(() => {});
        }
    }
}

function runCmd(cmd, args) {
    return new Promise((resolve, reject) => {
        const child = spawn(cmd, args, { stdio: "ignore" });
        child.on("error", reject);
        child.on("exit", (code) => {
            if (code === 0) resolve();
            else reject(new Error(`${cmd} exited with code ${code}`));
        });
    });
}

async function extractArchive(archivePath, destDir) {
    if (process.platform === "win32") {
        try {
            await runCmd("tar", ["-xf", archivePath, "-C", destDir]);
            return;
        } catch (err) {
            console.warn(`tar extract failed (${err.message}), falling back to PowerShell...`);
            await runCmd("powershell", [
                "-NoProfile",
                "-Command",
                `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`,
            ]);
            return;
        }
    }
    await runCmd("unzip", ["-oq", archivePath, "-d", destDir]);
}

async function ensureSkin(settings) {
    const rawSkin = String(settings?.skin || "").trim();
    if (!rawSkin || rawSkin === "default" || !DANSER_SKINS_DIR) {
        return "default";
    }

    const safeName = rawSkin.replace(/[<>:"/\\|?*]+/g, "_");
    const targetDir = path.join(DANSER_SKINS_DIR, safeName);
    try {
        const stat = await fs.stat(targetDir);
        if (stat.isDirectory()) {
            return safeName;
        }
    } catch {
        // Not present locally — try downloading from o!rdr
    }

    const urls = settings?.isSkinCustom
        ? [
              `https://apis.issou.best/ordr/customskins/${encodeURIComponent(rawSkin)}`,
              `https://dl.issou.best/ordr/customskins/${encodeURIComponent(rawSkin)}.osk`,
          ]
        : [`https://dl.issou.best/ordr/skins/${encodeURIComponent(rawSkin)}.osk`];

    const tmpZip = path.join(os.tmpdir(), `osubot_skin_${Date.now()}.zip`);
    for (const url of urls) {
        try {
            console.log(`Downloading skin ${rawSkin} from ${url}...`);
            const resp = await fetch(url, { redirect: "follow" });
            if (!resp.ok) continue;
            const buf = Buffer.from(await resp.arrayBuffer());
            if (buf.length < 512) continue;

            await fs.writeFile(tmpZip, buf);
            await fs.mkdir(targetDir, { recursive: true });
            await extractArchive(tmpZip, targetDir);
            console.log(`Installed skin ${safeName} into ${targetDir}`);
            return safeName;
        } catch (err) {
            console.warn(`Skin download failed (${url}):`, err.message);
            await fs.rm(targetDir, { recursive: true, force: true }).catch(() => {});
        } finally {
            await fs.rm(tmpZip, { force: true }).catch(() => {});
        }
    }

    console.warn(`Skin ${rawSkin} unavailable locally or on o!rdr, falling back to default`);
    return "default";
}

async function createJobSettings(jobId, settings) {
    const settingsDir = path.join(DANSER_DIR !== "." ? DANSER_DIR : process.cwd(), "settings");
    const baseFile = path.join(settingsDir, `${DANSER_SETTINGS}.json`);
    const jobName = `_job_${jobId}`;
    const jobFile = path.join(settingsDir, `${jobName}.json`);

    try {
        const raw = await fs.readFile(baseFile, "utf-8");
        const cfg = JSON.parse(raw);

        cfg.General ??= {};
        if (DANSER_SONGS_DIR) {
            cfg.General.OsuSongsDir = DANSER_SONGS_DIR;
        }
        if (DANSER_SKINS_DIR) {
            cfg.General.OsuSkinsDir = DANSER_SKINS_DIR;
        }

        if (settings) {
            cfg.Audio ??= {};
            if (typeof settings.masterVolume === "number") {
                cfg.Audio.GeneralVolume = Math.max(0, Math.min(1, settings.masterVolume / 100));
            }
            if (typeof settings.musicVolume === "number") {
                cfg.Audio.MusicVolume = Math.max(0, Math.min(1, settings.musicVolume / 100));
            }
            if (typeof settings.effectsVolume === "number") {
                cfg.Audio.SampleVolume = Math.max(0, Math.min(1, settings.effectsVolume / 100));
            }

            cfg.Playfield ??= {};
            cfg.Playfield.Background ??= {};
            if (typeof settings.video === "boolean") {
                cfg.Playfield.Background.LoadVideos = settings.video;
            }
            if (typeof settings.storyboard === "boolean") {
                cfg.Playfield.Background.LoadStoryboards = settings.storyboard;
            }
            if (typeof settings.dim === "number") {
                cfg.Playfield.Background.Dim ??= {};
                cfg.Playfield.Background.Dim.Normal = Math.max(0, Math.min(1, settings.dim / 100));
            }

            cfg.Gameplay ??= {};
            if (typeof settings.pp_counter === "boolean") {
                cfg.Gameplay.PPCounter ??= {};
                cfg.Gameplay.PPCounter.Show = settings.pp_counter;
            }
            if (typeof settings.hit_counter === "boolean") {
                cfg.Gameplay.HitCounter ??= {};
                cfg.Gameplay.HitCounter.Show = settings.hit_counter;
            }
            if (typeof settings.strain_graph === "boolean") {
                cfg.Gameplay.StrainGraph ??= {};
                cfg.Gameplay.StrainGraph.Show = settings.strain_graph;
            }
            if (typeof settings.ur_counter === "boolean") {
                cfg.Gameplay.HitErrorMeter ??= {};
                cfg.Gameplay.HitErrorMeter.ShowUnstableRate = settings.ur_counter;
            }
        }

        await fs.writeFile(jobFile, JSON.stringify(cfg, null, 2));
        return {
            settingsName: jobName,
            jobFile,
            width: Number(cfg?.Recording?.FrameWidth) || 1280,
            height: Number(cfg?.Recording?.FrameHeight) || 720,
        };
    } catch (err) {
        console.warn(`Could not create per-job settings (${err.message}), using ${DANSER_SETTINGS}`);
        return { settingsName: DANSER_SETTINGS, jobFile: null, width: 1280, height: 720 };
    }
}

function runDanser(replayPath, outName, skinName, settingsName) {
    return new Promise((resolve, reject) => {
        const args = [
            "-replay", replayPath,
            "-out", outName,
            "-settings", settingsName,
            "-noupdatecheck",
            "-quickstart",
        ];
        if (skinName && skinName !== "default") {
            args.push("-skin", skinName);
        }
        console.log(`Spawning: ${DANSER_BIN} ${args.join(" ")}`);
        const child = spawn(DANSER_BIN, args, {
            cwd: DANSER_DIR !== "." ? DANSER_DIR : undefined,
            stdio: "inherit",
        });
        child.on("error", reject);
        child.on("exit", (code) => {
            if (code === 0) resolve();
            else reject(new Error(`danser exited with code ${code}`));
        });
    });
}

async function processJob(job) {
    const tmpReplay = path.join(os.tmpdir(), `osubot_${job.jobId}.osr`);
    const outFile = path.join(DANSER_OUT_DIR, `${job.jobId}.mp4`);
    let jobSettingsFile = null;
    try {
        await fs.writeFile(tmpReplay, Buffer.from(job.replayBase64, "base64"));
        await ensureBeatmap(job.beatmapSetId);
        const skinName = await ensureSkin(job.settings);
        const { settingsName, jobFile, width, height } = await createJobSettings(job.jobId, job.settings);
        jobSettingsFile = jobFile;
        await runDanser(tmpReplay, job.jobId, skinName, settingsName);

        const videoBuf = await fs.readFile(outFile);
        console.log(`Uploading rendered video (${(videoBuf.length / 1024 / 1024).toFixed(2)} MB)...`);
        const up = await fetch(`${WORKER_URL}/render-worker/result/${job.jobId}`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${WORKER_SECRET}`,
                "Content-Type": "video/mp4",
                "X-Video-Width": String(width),
                "X-Video-Height": String(height),
            },
            body: videoBuf,
        });
        if (!up.ok) {
            throw new Error(`Upload failed with HTTP ${up.status}`);
        }
        console.log(`Job ${job.jobId} completed!`);
    } catch (err) {
        console.error(`Job ${job.jobId} failed:`, err);
        await fetch(`${WORKER_URL}/render-worker/result/${job.jobId}`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${WORKER_SECRET}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ error: err.message || "Render failed" }),
        }).catch(() => {});
    } finally {
        await fs.rm(tmpReplay, { force: true }).catch(() => {});
        await fs.rm(outFile, { force: true }).catch(() => {});
        if (jobSettingsFile) {
            await fs.rm(jobSettingsFile, { force: true }).catch(() => {});
        }
    }
}

async function importLazerExportedSkins() {
    if (!LAZER_EXPORTS_DIR || !DANSER_SKINS_DIR) {
        return;
    }
    try {
        await fs.mkdir(DANSER_SKINS_DIR, { recursive: true });
        const entries = await fs.readdir(LAZER_EXPORTS_DIR, { withFileTypes: true });
        for (const entry of entries) {
            if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".osk")) continue;
            const rawName = entry.name.slice(0, -4).trim();
            const safeName = rawName.replace(/[<>:"/\\|?*]+/g, "_");
            if (!safeName) continue;
            const targetDir = path.join(DANSER_SKINS_DIR, safeName);
            const exists = await fs.stat(targetDir).then((s) => s.isDirectory()).catch(() => false);
            if (exists) continue;
            const oskPath = path.join(LAZER_EXPORTS_DIR, entry.name);
            try {
                await fs.mkdir(targetDir, { recursive: true });
                await extractArchive(oskPath, targetDir);
                console.log(`Imported lazer skin ${safeName} from exports`);
            } catch (err) {
                console.warn(`Failed to import lazer skin ${entry.name}:`, err.message);
                await fs.rm(targetDir, { recursive: true, force: true }).catch(() => {});
            }
        }
    } catch {
        // exports folder missing or unreadable
    }
}

async function reportLocalSkins() {
    if (!DANSER_SKINS_DIR) {
        return;
    }
    try {
        await fs.mkdir(DANSER_SKINS_DIR, { recursive: true });
        await importLazerExportedSkins();
        const entries = await fs.readdir(DANSER_SKINS_DIR, { withFileTypes: true });
        const skins = entries.filter((e) => e.isDirectory()).map((e) => e.name);
        const resp = await fetch(`${WORKER_URL}/render-worker/skins`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${WORKER_SECRET}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ skins }),
        });
        if (resp.ok) {
            console.log(`Synced ${skins.length} local skins to bot`);
        }
    } catch (err) {
        console.warn(`Could not sync local skins:`, err.message);
    }
}

async function cleanupOldEntries(dir, maxAgeMs, filterFn) {
    try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        const cutoff = Date.now() - maxAgeMs;
        let removed = 0;
        for (const entry of entries) {
            if (!filterFn(entry)) continue;
            const fullPath = path.join(dir, entry.name);
            try {
                const stat = await fs.stat(fullPath);
                if (stat.mtimeMs < cutoff) {
                    await fs.rm(fullPath, { recursive: true, force: true });
                    removed++;
                }
            } catch {}
        }
        return removed;
    } catch {
        return 0;
    }
}

async function cleanupCache() {
    if (isRendering) return;

    if (
        SONGS_CACHE_MAX_AGE_HOURS > 0 &&
        DANSER_SONGS_DIR &&
        DANSER_OSU_SONGS_DIR &&
        path.resolve(DANSER_OSU_SONGS_DIR) !== path.resolve(DANSER_SONGS_DIR)
    ) {
        const removedMaps = await cleanupOldEntries(
            DANSER_SONGS_DIR,
            SONGS_CACHE_MAX_AGE_HOURS * 60 * 60 * 1000,
            (e) => e.isDirectory()
        );
        if (removedMaps > 0) {
            console.log(`Cleaned ${removedMaps} cached beatmap(s) older than ${SONGS_CACHE_MAX_AGE_HOURS}h`);
        }
    }

    const oneHourMs = 60 * 60 * 1000;
    const settingsDir = path.join(DANSER_DIR !== "." ? DANSER_DIR : process.cwd(), "settings");
    await cleanupOldEntries(settingsDir, oneHourMs, (e) => e.isFile() && e.name.startsWith("_job_") && e.name.endsWith(".json"));
    await cleanupOldEntries(DANSER_OUT_DIR, oneHourMs, (e) => e.isFile() && e.name.endsWith(".mp4"));
}

async function loop() {
    console.log(`danser worker connected to ${WORKER_URL} (${process.platform})`);
    await reportLocalSkins();
    await cleanupCache();
    setInterval(cleanupCache, CACHE_CLEANUP_INTERVAL_MS).unref();
    setInterval(() => void reportLocalSkins(), 5 * 60 * 1000).unref();
    let resyncSkins = false;
    while (true) {
        try {
            if (resyncSkins) {
                await reportLocalSkins();
                resyncSkins = false;
            }
            const resp = await fetch(`${WORKER_URL}/render-worker/poll`, {
                headers: { Authorization: `Bearer ${WORKER_SECRET}` },
            });
            if (resp.status === 204) {
                continue;
            }
            if (!resp.ok) {
                console.warn(`Poll HTTP ${resp.status}, retrying in 5s...`);
                resyncSkins = true;
                await sleep(5000);
                continue;
            }
            const job = await resp.json();
            if (job?.jobId) {
                isRendering = true;
                try {
                    await processJob(job);
                } finally {
                    isRendering = false;
                }
            }
        } catch (err) {
            console.warn(`Poll error: ${err.message}, retrying in 5s...`);
            resyncSkins = true;
            await sleep(5000);
        }
    }
}

loop();
