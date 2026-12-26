import { describe, expect, it, vi } from 'vitest';
import type BetterSoundboardPlugin from '../main';
import IsolatedPlayer from '../ui/page/IsolatedPlayer';
import { TFile } from './stubs/obsidian';

function fakeAudio() {
  const listeners = new Map<string, () => void>();
  return {
    volume: 1,
    src: '',
    addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
    fire: (type: string) => listeners.get(type)?.(),
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(),
    removeAttribute: vi.fn(),
    load: vi.fn(),
    remove: vi.fn(),
  };
}

function setup(createAudio: () => unknown) {
  // As in Obsidian, createEl appends to its owner, which a document refuses
  // for a second root element.
  const host = {
    createEl: createAudio,
    doc: {
      createEl: () => {
        throw new Error('HierarchyRequestError');
      },
    },
  };
  const plugin = {
    findLibraryFileByPath: () => new TFile('audio/rain.mp3'),
    app: { vault: { getResourcePath: () => 'app://rain.mp3' } },
  };
  return new IsolatedPlayer(
    host as unknown as HTMLElement,
    plugin as unknown as BetterSoundboardPlugin,
  );
}

describe('isolated player of the page', () => {
  it('plays the sound', () => {
    const audio = fakeAudio();
    const player = setup(() => audio);

    player.start('audio/rain.mp3');
    audio.fire('playing');

    expect(audio.src).toBe('app://rain.mp3');
    expect(audio.play).toHaveBeenCalledOnce();
    expect(player.getState()).toEqual({ status: 'playing', path: 'audio/rain.mp3' });
  });

  it('removes the audio element when the listening stops', () => {
    const audio = fakeAudio();
    const player = setup(() => audio);

    player.start('audio/rain.mp3');
    player.stop();

    expect(audio.pause).toHaveBeenCalled();
    expect(audio.remove).toHaveBeenCalledOnce();
  });

  it('shows an error instead of loading forever when the element cannot be made', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const player = setup(() => {
      throw new Error('no element');
    });

    player.start('audio/rain.mp3');

    expect(player.getState()).toMatchObject({ status: 'error', path: 'audio/rain.mp3' });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it('removes the element and logs when playing is refused', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const audio = fakeAudio();
    audio.play.mockImplementation(() => Promise.reject(new Error('NotAllowedError')));
    const player = setup(() => audio);

    player.start('audio/rain.mp3');
    await vi.waitFor(() => expect(player.getState().status).toBe('error'));

    expect(audio.remove).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it('replaces the element of the previous sound', () => {
    const first = fakeAudio();
    const second = fakeAudio();
    const elements = [first, second];
    const player = setup(() => elements.shift());

    player.start('audio/rain.mp3');
    player.start('audio/rain.mp3');
    first.fire('ended');

    expect(first.remove).toHaveBeenCalledOnce();
    expect(second.remove).not.toHaveBeenCalled();
    expect(player.getState().status).toBe('loading');
  });
});
