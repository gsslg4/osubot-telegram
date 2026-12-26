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
const DANSER_OUT_DIR = process.env.DANSER_OUT_DIR || path.join(DANSER_DIR, "videos");
const DANSER_SETTINGS = process.env.DANSER_SETTINGS || "default";

if (!WORKER_SECRET) {
    console.error("WORKER_SECRET env var is required");
    process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ensureBeatmap(beatmapSetId) {
    if (!beatmapSetId || !DANSER_SONGS_DIR) {
        return;
    }
    try {
        const entries = await fs.readdir(DANSER_SONGS_DIR);
        const prefix = `${beatmapSetId} `;
        const exists = entries.some((name) => name === String(beatmapSetId) || name.startsWith(prefix) || name.startsWith(`${beatmapSetId}.`));
        if (exists) {
            return;
        }
    } catch {
        return;
    }

    const mirrors = [
        `https://catboy.best/d/${beatmapSetId}`,
        `https://api.nerinyan.moe/d/${beatmapSetId}`,
    ];
    for (const url of mirrors) {
        try {
            console.log(`Downloading beatmapset ${beatmapSetId} from ${url}...`);
            const resp = await fetch(url, { redirect: "follow" });
            if (!resp.ok) continue;
            const buf = Buffer.from(await resp.arrayBuffer());
            if (buf.length < 1024) continue;
            await fs.writeFile(path.join(DANSER_SONGS_DIR, `${beatmapSetId}.osz`), buf);
            console.log(`Saved ${beatmapSetId}.osz`);
            return;
        } catch (err) {
            console.warn(`Mirror failed (${url}):`, err.message);
        }
    }
}

function runDanser(replayPath, outName, settings) {
    return new Promise((resolve, reject) => {
        const args = [
            "-replay", replayPath,
            "-out", outName,
            "-settings", DANSER_SETTINGS,
            "-noupdatecheck",
            "-quickstart",
        ];
        if (settings?.skin && settings.skin !== "default") {
            args.push("-skin", settings.skin);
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
    try {
        await fs.writeFile(tmpReplay, Buffer.from(job.replayBase64, "base64"));
        await ensureBeatmap(job.beatmapSetId);
        await runDanser(tmpReplay, job.jobId, job.settings);

        const videoBuf = await fs.readFile(outFile);
        console.log(`Uploading rendered video (${(videoBuf.length / 1024 / 1024).toFixed(2)} MB)...`);
        const up = await fetch(`${WORKER_URL}/render-worker/result/${job.jobId}`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${WORKER_SECRET}`,
                "Content-Type": "video/mp4",
                "X-Video-Width": "1920",
                "X-Video-Height": "1080",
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
    }
}

async function loop() {
    console.log(`danser worker connected to ${WORKER_URL} (${process.platform})`);
    while (true) {
        try {
            const resp = await fetch(`${WORKER_URL}/render-worker/poll`, {
                headers: { Authorization: `Bearer ${WORKER_SECRET}` },
            });
            if (resp.status === 204) {
                continue;
            }
            if (!resp.ok) {
                console.warn(`Poll HTTP ${resp.status}, retrying in 5s...`);
                await sleep(5000);
                continue;
            }
            const job = await resp.json();
            if (job?.jobId) {
                await processJob(job);
            }
        } catch (err) {
            console.warn(`Poll error: ${err.message}, retrying in 5s...`);
            await sleep(5000);
        }
    }
}

loop();
