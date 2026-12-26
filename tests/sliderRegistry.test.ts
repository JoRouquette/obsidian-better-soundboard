import { describe, expect, it } from 'vitest';
import { SliderRegistry } from '../util/sliderRegistry';

function slider(connected = true) {
  return { isConnected: connected, value: '1' };
}

describe('SliderRegistry', () => {
  it('mirrors the volume on other sliders of the same path, not on the source', () => {
    const reg = new SliderRegistry();
    const a = slider();
    const b = slider();
    const other = slider();
    reg.register('x.mp3', a);
    reg.register('x.mp3', b);
    reg.register('y.mp3', other);

    reg.sync('x.mp3', 0.4, a);

    expect(a.value).toBe('1');
    expect(b.value).toBe('0.4');
    expect(other.value).toBe('1');
  });

  it('drops disconnected sliders while syncing', () => {
    const reg = new SliderRegistry();
    reg.register('x.mp3', slider(false));
    const live = slider();
    reg.register('x.mp3', live);
    reg.sync('x.mp3', 0.2);
    expect(reg.size).toBe(1);
    expect(live.value).toBe('0.2');
  });

  it('forgets a path once all its sliders are gone', () => {
    const reg = new SliderRegistry();
    reg.register('x.mp3', slider(false));
    reg.sync('x.mp3', 0.5);
    expect(reg.size).toBe(0);
  });

  it('clear empties the registry and ignores empty paths', () => {
    const reg = new SliderRegistry();
    reg.register('', slider());
    reg.register('x.mp3', slider());
    expect(reg.size).toBe(1);
    reg.clear();
    expect(reg.size).toBe(0);
  });
});
