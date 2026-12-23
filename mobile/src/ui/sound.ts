import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Directory, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { RECORDINGS } from '@/content/recordings';
import type { Word } from '@/core/types';
import { HAS_SERVER, serverUrl } from '@/data/api';

import { notify } from './notify';

export type Spoken = { text: string; audio?: string | null };

let player: AudioPlayer | null = null;
let playing: string | null = null;
/** Goes up with every tap, so work that finishes late can see that it is no longer wanted. */
let turn = 0;

const listeners = new Set<() => void>();
function setPlaying(text: string | null) {
  playing = text;
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useIsPlaying = (text: string) => useSyncExternalStore(subscribe, () => playing === text, () => false);

/** The recording inside the app. One that is newer than the app is downloaded the first time it is needed. */
async function recording(path: string): Promise<number | { uri: string }> {
  if (RECORDINGS[path] !== undefined) return RECORDINGS[path];
  if (!HAS_SERVER) throw new Error(`No recording ${path}`);
  if (Platform.OS === 'web') return { uri: serverUrl(path) };
  const folder = new Directory(Paths.cache, 'audio');
  folder.create({ idempotent: true, intermediates: true });
  const file = new File(folder, path.slice(path.lastIndexOf('/') + 1));
  if (!file.exists) {
    try {
      await File.downloadFileAsync(serverUrl(path), file);
    } catch (error) {
      if (file.exists) file.delete();
      throw error;
    }
  }
  return { uri: file.uri };
}

/** Downloads what is missing of a lesson's recordings before they are needed, so the lesson also has sound on the metro. */
export async function prepareSound(words: Word[]): Promise<void> {
  if (Platform.OS === 'web') return;
  for (const audio of words.flatMap((word) => [word.audio, ...word.examples.map((example) => example.audio)])) {
    if (!audio) continue;
    try {
      await recording(audio);
    } catch {
      return; // Offline. The recording is fetched when it is tapped.
    }
  }
}

export async function speak({ text, audio }: Spoken): Promise<void> {
  stopSpeaking();
  const mine = turn;
  setPlaying(text);
  if (audio) {
    try {
      const source = await recording(audio);
      if (mine !== turn) return;
      player = createAudioPlayer(source);
      player.addListener('playbackStatusUpdate', (status) => {
        if (mine !== turn) return;
        if (status.error) void speakWithDevice(text, mine);
        else if (status.didJustFinish) stopSpeaking();
      });
      player.play();
      return;
    } catch (error) {
      if (__DEV__) console.warn('Recording failed:', error);
    }
  }
  if (mine === turn) await speakWithDevice(text, mine);
}

/** Only with an English voice: without one, some devices read English aloud as if it were Turkish. */
async function speakWithDevice(text: string, mine: number): Promise<void> {
  const voices = await Speech.getAvailableVoicesAsync().catch(() => []);
  if (mine !== turn) return;
  const english = voices.filter((voice) => /^en\b/i.test(voice.language.replace('_', '-')));
  const voice = english.find((v) => /^en-us/i.test(v.language.replace('_', '-'))) ?? english[0];
  if (!voice) {
    stopSpeaking();
    notify('Ses açılamadı', HAS_SERVER ? 'İnternet bağlantını kontrol edip yeniden dene.' : 'Uygulamayı kapatıp yeniden aç.');
    return;
  }
  const done = () => { if (mine === turn) setPlaying(null); };
  Speech.speak(text, { voice: voice.identifier, language: voice.language, rate: 0.9, onDone: done, onStopped: done, onError: done });
}

export function stopSpeaking(): void {
  turn++;
  void Speech.stop();
  player?.remove();
  player = null;
  if (playing !== null) setPlaying(null);
}

// Taps on "listen" are a clear wish to hear it, so it also plays with the ringer off. Music gets quieter, not stopped.
void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' }).catch(() => undefined);
