import type { Step } from "../photo";
import type { Letter, Project } from "../types";
import { STUCK, type Asks, type FromWorker, type Kind, type Sent } from "./ask";

type Waiting = { done: (answer: never) => void; failed: (e: Error) => void; step?: (s: Step) => void };
let worker: Worker | null = null, last = 0;
const waiting = new Map<number, Waiting>();

function start(): Worker {
  const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    const job = waiting.get(data.id);
    if (!job) return;
    if ("step" in data) return job.step?.(data.step);
    waiting.delete(data.id);
    if ("error" in data) job.failed(new Error(data.error));
    else job.done(data.answer as never);
  };
  // A worker that dies (usually for lack of memory) must not leave the page waiting for ever.
  w.onerror = (e) => {
    worker?.terminate();
    worker = held = null;
    for (const job of waiting.values()) job.failed(new Error(e.message || "The background worker stopped."));
    waiting.clear();
  };
  return w;
}

/** Has the background worker do something heavy, so that the page never freezes. After `stop` no answer comes. */
export function ask<K extends Kind>(kind: K, what: Asks[K]["ask"], step?: (s: Step) => void, stop?: AbortSignal): Promise<Asks[K]["answer"]> {
  worker ??= start();
  const id = ++last;
  return new Promise((done, failed) => {
    waiting.set(id, { done, failed, step });
    worker!.postMessage({ id, kind, ask: what });
    stop?.addEventListener("abort", () => {
      if (!waiting.delete(id) || waiting.size) return;
      // Without the internet some hosts do not let the browser start a new one. The old one goes on, and the next photo waits for it, unless it hangs.
      if (navigator.onLine === false && stop.reason !== STUCK) return;
      // A worker cannot be interrupted, so it makes way for a new one. Otherwise the next photo would have to wait for this one.
      worker?.terminate();
      held = null;
      worker = start();
    });
  });
}
let held: Letter[] | null = null;
/** Prepares a project for the worker, leaving out the letters when it already has them. */
export function pack(project: Project): Sent {
  const { letters, ...rest } = project;
  if (worker && held === letters) return rest;
  held = letters;
  return project;
}
/** Starts the worker and loads what it needs before the visitor does anything. */
export const warmUp = () => void (worker ??= start());
