import { describe, expect, it } from 'vitest';
import {
  EMERGENCY_WINDOW_MS,
  effectiveMasterVolume,
  emergencyWindowMs,
  globalPauseAction,
  isBlockedByLock,
  nextPauseStep,
} from '../util/globalControls';

describe('globalPauseAction', () => {
  it('does nothing without sound', () => {
    expect(globalPauseAction('none')).toBe('none');
  });

  it('resumes only when everything is paused', () => {
    expect(globalPauseAction('paused')).toBe('resume');
    expect(globalPauseAction('playing')).toBe('pause');
    expect(globalPauseAction('mixed')).toBe('pause');
  });
});

describe('nextPauseStep', () => {
  it('fades a first pause', () => {
    expect(nextPauseStep('playing', undefined, 1000)).toBe('pause-fade');
  });

  it('cuts at once on a second pause inside the window', () => {
    const last = { action: 'pause' as const, at: 1000 };
    expect(nextPauseStep('playing', last, 1000 + EMERGENCY_WINDOW_MS)).toBe('pause-now');
  });

  it('fades again when the second pause comes too late', () => {
    const last = { action: 'pause' as const, at: 1000 };
    expect(nextPauseStep('playing', last, 1000 + EMERGENCY_WINDOW_MS + 1)).toBe('pause-fade');
  });

  it('ignores a pause that follows a resume at once', () => {
    const last = { action: 'resume' as const, at: 1000 };
    expect(nextPauseStep('playing', last, 1100)).toBe('ignore');
    expect(nextPauseStep('playing', last, 5000)).toBe('pause-fade');
  });

  it('ignores a resume that follows a pause inside the window', () => {
    const last = { action: 'pause' as const, at: 1000 };
    expect(nextPauseStep('paused', last, 1100)).toBe('ignore');
    expect(nextPauseStep('paused', last, 1000 + EMERGENCY_WINDOW_MS)).toBe('ignore');
  });

  it('resumes with a fade once the window is over', () => {
    const last = { action: 'pause' as const, at: 1000 };
    expect(nextPauseStep('paused', last, 1000 + EMERGENCY_WINDOW_MS + 1)).toBe('resume-fade');
    expect(nextPauseStep('paused', undefined, 1000)).toBe('resume-fade');
  });

  it('resumes after a resume without waiting', () => {
    const last = { action: 'resume' as const, at: 1000 };
    expect(nextPauseStep('paused', last, 1100)).toBe('resume-fade');
  });

  it('does nothing without sound', () => {
    expect(nextPauseStep('none', undefined, 0)).toBe('none');
  });

  it('treats a clock that went back as an old click', () => {
    const last = { action: 'pause' as const, at: 5000 };
    expect(nextPauseStep('playing', last, 1000)).toBe('pause-fade');
  });

  it('keeps the long window for the cut only, not for the ignored clicks', () => {
    const paused = { action: 'pause' as const, at: 0 };
    expect(nextPauseStep('playing', paused, 2500, 3000)).toBe('pause-now');
    expect(nextPauseStep('paused', paused, 2500, 3000)).toBe('resume-fade');
    const resumed = { action: 'resume' as const, at: 0 };
    expect(nextPauseStep('playing', resumed, 2500, 3000)).toBe('pause-fade');
    expect(nextPauseStep('playing', resumed, 100, 3000)).toBe('ignore');
  });

  it('uses a custom window', () => {
    const last = { action: 'pause' as const, at: 0 };
    expect(nextPauseStep('playing', last, 50, 100)).toBe('pause-now');
    expect(nextPauseStep('playing', last, 150, 100)).toBe('pause-fade');
  });
});

describe('emergencyWindowMs', () => {
  it('never goes under the default window', () => {
    expect(emergencyWindowMs(0)).toBe(EMERGENCY_WINDOW_MS);
    expect(emergencyWindowMs(100)).toBe(EMERGENCY_WINDOW_MS);
    expect(emergencyWindowMs(-5)).toBe(EMERGENCY_WINDOW_MS);
    expect(emergencyWindowMs(Number.NaN)).toBe(EMERGENCY_WINDOW_MS);
  });

  it('follows a fade longer than the default window', () => {
    expect(emergencyWindowMs(2000)).toBe(2000);
  });
});

describe('effectiveMasterVolume', () => {
  it('keeps the master volume while the duck is off', () => {
    expect(effectiveMasterVolume(0.8, false, 0.3)).toBe(0.8);
  });

  it('multiplies by the duck level while the duck is on', () => {
    expect(effectiveMasterVolume(0.8, true, 0.5)).toBeCloseTo(0.4);
  });

  it('clamps out of range and non finite values', () => {
    expect(effectiveMasterVolume(2, true, 2)).toBe(1);
    expect(effectiveMasterVolume(-1, false, 0.3)).toBe(0);
    expect(effectiveMasterVolume(Number.NaN, false, 0.3)).toBe(1);
    expect(effectiveMasterVolume(0.5, true, Number.NaN)).toBe(0.5);
    expect(effectiveMasterVolume(1, true, 0)).toBe(0);
  });
});

describe('isBlockedByLock', () => {
  it('blocks the buttons that cut or remove sounds', () => {
    for (const action of ['stop-all', 'clear', 'close'] as const) {
      expect(isBlockedByLock(action, true)).toBe(true);
      expect(isBlockedByLock(action, false)).toBe(false);
    }
  });

  it('keeps pause, loop, volume and duck usable', () => {
    for (const action of ['pause', 'loop', 'volume', 'duck'] as const) {
      expect(isBlockedByLock(action, true)).toBe(false);
    }
  });
});
