import { useSyncExternalStore } from "react";

const KEY = "boredgamz-sound";
let enabled = read();
const listeners = new Set<() => void>();
let context: AudioContext | null = null;

function read() {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSound(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    return;
  } finally {
    listeners.forEach((listener) => listener());
  }
}

export function useSound() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => enabled,
  );
}

function tone(frequency: number, seconds: number, type: OscillatorType, gain: number, delay = 0) {
  if (!enabled) return;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(gain, start);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(volume).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds);
  } catch {
    enabled = false;
  }
}

export const sounds = {
  wood() {
    tone(180, 0.08, "sine", 0.28);
    tone(900, 0.02, "square", 0.025);
  },
  clack() {
    tone(420, 0.05, "triangle", 0.2);
    tone(1500, 0.015, "square", 0.035);
  },
  pen() {
    tone(280, 0.09, "sawtooth", 0.025);
  },
  pick() {
    tone(660, 0.04, "sine", 0.07);
  },
  win() {
    [523, 659, 784, 1047].forEach((frequency, index) => tone(frequency, 0.2, "sine", 0.11, index * 0.11));
  },
  lose() {
    [392, 330, 262].forEach((frequency, index) => tone(frequency, 0.22, "sine", 0.08, index * 0.13));
  },
};
