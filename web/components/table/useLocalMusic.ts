"use client";

import { useEffect, useRef, useState } from "react";

const LOCAL_VOLUME_KEY = "dnd-call-music-local";
const MAX_FILES = 40;
const TITLE_MAX = 120;

type Handlers = {
  onActive: (active: boolean) => void;
  onTitle: (title: string | null) => void;
};

type Graph = {
  context: AudioContext;
  audio: HTMLAudioElement;
  gain: GainNode;
  destination: MediaStreamAudioDestinationNode;
  url: string | null;
  tabStream: MediaStream | null;
  tabSource: MediaStreamAudioSourceNode | null;
};

type Item = {
  title: string;
  file: File | null;
  url: string | null;
};

export type LocalMusic = {
  title: string;
  paused: boolean;
  count: number;
  localVolume: number;
  setLocalVolume: (value: number) => void;
  load: (files: File[]) => Promise<void>;
  loadTrack: (title: string, url: string) => Promise<void>;
  shareTab: () => Promise<void>;
  stopShare: () => void;
  sharing: boolean;
  canShareTab: boolean;
  toggle: () => Promise<void>;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  stop: (options?: { silent?: boolean }) => boolean;
  stream: () => MediaStream | null;
};

export function canShareTabAudio(): boolean {
  if (typeof navigator === "undefined" || !navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== "function") {
    return false;
  }
  const ua = navigator.userAgent;
  const desktop = !/Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const chromium = /Chrome|Edg|Chromium/i.test(ua) && !/Firefox|FxiOS/i.test(ua);
  return desktop && chromium;
}

function clampVolume(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

function isAudioFile(file: File): boolean {
  if (file.type.startsWith("audio/")) return true;
  return /\.(aac|flac|m4a|mp3|mpeg|ogg|wav|webm)$/i.test(file.name);
}

function trackTitle(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[\u0000-\u001F]/g, "").replace(/\s+/g, " ").trim();
  return (base || "Music").slice(0, TITLE_MAX);
}

function fadeElement(audio: HTMLAudioElement, target: number): Promise<void> {
  const start = audio.volume;
  const steps = 6;
  return new Promise((resolve) => {
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      audio.volume = start + ((target - start) * step) / steps;
      if (step >= steps) {
        window.clearInterval(timer);
        audio.volume = target;
        resolve();
      }
    }, 40);
  });
}

function hostedMusicUrl(path: string): string {
  if (!/^\/music\/(?:(?:scenes|orchestra)\/[a-z0-9-]+\.(?:ogg|mp3)|tabletop\/[a-z0-9-]+\.mp3)$/.test(path)) {
    throw new Error("Could not play that track.");
  }
  return path;
}

// Plays local files for the GM and exposes one full-level stream for the call.
// Local volume is a separate gain, so turning it down does not quiet the players.
export function useLocalMusic(handlers: Handlers): LocalMusic {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const graph = useRef<Graph | null>(null);
  const items = useRef<Item[]>([]);
  const index = useRef(0);
  const generation = useRef(0);
  const active = useRef(false);
  const ignoreEnded = useRef(false);
  const volumeRef = useRef(0.8);
  const [title, setTitle] = useState("");
  const [paused, setPaused] = useState(false);
  const [count, setCount] = useState(0);
  const [localVolume, setLocalVolumeState] = useState(0.8);
  const [sharing, setSharing] = useState(false);
  const [canShareTab, setCanShareTab] = useState(false);

  useEffect(() => {
    setCanShareTab(canShareTabAudio());
  }, []);

  useEffect(() => {
    const stored = localStorage.getItem(LOCAL_VOLUME_KEY);
    if (stored === null) return;
    const next = clampVolume(Number(stored), 0.8);
    volumeRef.current = next;
    setLocalVolumeState(next);
  }, []);

  function stream(): MediaStream | null {
    const media = graph.current?.destination.stream ?? null;
    const track = media?.getAudioTracks()[0];
    if (!media || !track || track.readyState !== "live") return null;
    return media;
  }

  function ensureGraph(): Graph {
    if (graph.current) return graph.current;
    const context = new AudioContext();
    try {
      const audio = new Audio();
      audio.preload = "auto";
      const source = context.createMediaElementSource(audio);
      const gain = context.createGain();
      gain.gain.value = volumeRef.current;
      const destination = context.createMediaStreamDestination();
      const track = destination.stream.getAudioTracks()[0];
      if (track) track.contentHint = "music";
      source.connect(destination);
      source.connect(gain);
      gain.connect(context.destination);
      audio.onended = () => {
        if (audio.loop || ignoreEnded.current) return;
        void playAt(index.current + 1);
      };
      const created: Graph = { context, audio, gain, destination, url: null, tabStream: null, tabSource: null };
      graph.current = created;
      return created;
    } catch (err) {
      void context.close();
      throw err;
    }
  }

  function disconnectTab(current: Graph) {
    if (current.tabSource) {
      current.tabSource.disconnect();
      current.tabSource = null;
    }
    if (current.tabStream) {
      for (const track of current.tabStream.getTracks()) track.stop();
      current.tabStream = null;
    }
  }

  function closeGraph() {
    const current = graph.current;
    generation.current += 1;
    if (!current) return;
    disconnectTab(current);
    current.audio.onended = null;
    current.audio.pause();
    if (current.url) URL.revokeObjectURL(current.url);
    current.url = null;
    current.audio.removeAttribute("src");
    current.audio.load();
    graph.current = null;
    void current.context.close();
    setSharing(false);
  }

  function dispose(silent: boolean): boolean {
    const wasActive = active.current;
    const hadGraph = graph.current !== null || items.current.length > 0;
    items.current = [];
    index.current = 0;
    if (wasActive) {
      active.current = false;
      if (!silent) handlersRef.current.onTitle(null);
      handlersRef.current.onActive(false);
    }
    closeGraph();
    if (!wasActive && !hadGraph) return false;
    setTitle("");
    setPaused(false);
    setCount(0);
    setSharing(false);
    return wasActive;
  }

  function useSource(current: Graph, item: Item) {
    if (current.url) URL.revokeObjectURL(current.url);
    current.url = null;
    if (item.file) {
      const url = URL.createObjectURL(item.file);
      current.url = url;
      current.audio.src = url;
      return;
    }
    if (!item.url) throw new Error("Could not play that track.");
    current.audio.src = item.url;
  }

  async function playAt(nextIndex: number): Promise<void> {
    const list = items.current;
    if (list.length === 0) return;
    const wrapped = ((nextIndex % list.length) + list.length) % list.length;
    const item = list[wrapped];
    if (!item) return;
    const token = generation.current + 1;
    generation.current = token;
    const created = graph.current === null;
    let current: Graph;
    try {
      current = ensureGraph();
      await current.context.resume();
      if (token !== generation.current) return;
      current.audio.loop = list.length === 1;
      ignoreEnded.current = true;
      if (!created && current.audio.src && !current.audio.paused) {
        await fadeElement(current.audio, 0);
        if (token !== generation.current) return;
      }
      useSource(current, item);
      current.audio.volume = 0;
      await current.audio.play();
      await fadeElement(current.audio, 1);
      ignoreEnded.current = false;
    } catch (err) {
      ignoreEnded.current = false;
      if (graph.current) graph.current.audio.volume = 1;
      if (created) dispose(true);
      throw err instanceof Error ? err : new Error("Could not play that file.");
    }
    if (token !== generation.current) return;
    index.current = wrapped;
    setPaused(false);
    if (!active.current) {
      active.current = true;
      handlersRef.current.onActive(true);
    }
    publishTitle();
  }

  async function start(list: Item[]): Promise<void> {
    if (list.length === 0) throw new Error("Choose an audio file.");
    items.current = list;
    setCount(list.length);
    try {
      await playAt(0);
    } catch (err) {
      dispose(true);
      throw err instanceof Error ? err : new Error("Could not play that file.");
    }
  }

  async function load(picked: File[]): Promise<void> {
    const playable = picked.filter(isAudioFile).slice(0, MAX_FILES);
    await start(playable.map((file) => ({ title: trackTitle(file.name), file, url: null })));
  }

  async function loadTrack(title: string, url: string): Promise<void> {
    const safe = hostedMusicUrl(url);
    await start([{ title: trackTitle(title), file: null, url: safe }]);
  }

  function publishTitle() {
    const item = items.current[index.current];
    const libraryTitle = item && !graph.current?.audio.paused ? item.title : "";
    const tabTitle = graph.current?.tabStream ? "Shared tab" : "";
    const next = [libraryTitle, tabTitle].filter(Boolean).join(" · ") || null;
    if (next) setTitle(next);
    handlersRef.current.onTitle(next);
  }

  async function shareTab(): Promise<void> {
    if (!canShareTabAudio()) {
      throw new Error("Tab audio needs desktop Chrome or Edge.");
    }
    let captured: MediaStream;
    try {
      captured = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
    } catch (err) {
      if (err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "AbortError")) {
        throw new Error("Tab sharing was cancelled.");
      }
      throw new Error("Could not share that tab's audio.");
    }
    for (const track of captured.getVideoTracks()) {
      track.stop();
      captured.removeTrack(track);
    }
    const audioTrack = captured.getAudioTracks()[0];
    if (!audioTrack) {
      for (const track of captured.getTracks()) track.stop();
      throw new Error("That share did not include tab audio. Pick a browser tab and turn on Share tab audio.");
    }
    const created = graph.current === null;
    let current: Graph;
    try {
      current = ensureGraph();
      await current.context.resume();
      disconnectTab(current);
      const source = current.context.createMediaStreamSource(new MediaStream([audioTrack]));
      source.connect(current.destination);
      source.connect(current.gain);
      current.tabStream = captured;
      current.tabSource = source;
      audioTrack.addEventListener("ended", () => {
        stopShare();
      });
    } catch (err) {
      for (const track of captured.getTracks()) track.stop();
      if (created) dispose(true);
      throw err instanceof Error ? err : new Error("Could not share that tab's audio.");
    }
    setSharing(true);
    if (!active.current) {
      active.current = true;
      handlersRef.current.onActive(true);
    }
    publishTitle();
  }

  function stopShare() {
    const current = graph.current;
    if (!current || !current.tabStream) {
      setSharing(false);
      return;
    }
    disconnectTab(current);
    setSharing(false);
    if (items.current.length === 0) {
      dispose(false);
      return;
    }
    publishTitle();
  }

  async function toggle(): Promise<void> {
    const current = graph.current;
    const item = items.current[index.current];
    if (!current || !item) return;
    if (current.audio.paused) {
      await current.context.resume();
      await current.audio.play();
      setPaused(false);
      publishTitle();
      return;
    }
    current.audio.pause();
    setPaused(true);
    publishTitle();
  }

  function setLocalVolume(value: number) {
    const next = clampVolume(value, volumeRef.current);
    volumeRef.current = next;
    setLocalVolumeState(next);
    localStorage.setItem(LOCAL_VOLUME_KEY, String(next));
    if (graph.current) graph.current.gain.gain.value = next;
  }

  useEffect(() => () => closeGraph(), []);

  return {
    title,
    paused,
    count,
    localVolume,
    setLocalVolume,
    load,
    loadTrack,
    shareTab,
    stopShare,
    sharing,
    canShareTab,
    toggle,
    next: () => playAt(index.current + 1),
    previous: () => playAt(index.current - 1),
    stop: (options) => dispose(Boolean(options?.silent)),
    stream,
  };
}
