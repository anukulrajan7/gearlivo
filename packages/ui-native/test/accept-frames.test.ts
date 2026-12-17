import { initialAcceptState, nextAcceptState } from '../src/composites/scan-sheet/accept-frames.ts';
import type { AcceptState, FrameReading } from '../src/composites/scan-sheet/accept-frames.ts';

function run(frames: readonly (readonly FrameReading[])[]): (string | undefined)[] {
  let state: AcceptState = initialAcceptState;
  return frames.map((frame) => {
    const step = nextAcceptState(state, frame);
    state = step.state;
    return step.accepted;
  });
}

const qr = (value: string): FrameReading => ({ value, format: 'qr-code' });
const barcode = (value: string): FrameReading => ({ value, format: 'code-128' });

describe('accept frames', () => {
  it('DST-095: a barcode is never accepted, a QR seen in one frame only is not accepted, a QR seen in consecutive frames is', () => {
    expect(run([[barcode('GL-LT-00231')], [barcode('GL-LT-00231')], [barcode('GL-LT-00231')]])).toEqual([undefined, undefined, undefined]);
    expect(run([[qr('GL-LT-00231')], [], [qr('GL-LT-00231')]])).toEqual([undefined, undefined, undefined]);
    expect(run([[qr('GL-LT-00231')], [qr('GL-LT-00231')]])).toEqual([undefined, 'GL-LT-00231']);
  });

  it('DST-095: a different value in the next frame restarts the count', () => {
    expect(run([[qr('A')], [qr('B')], [qr('A')]])).toEqual([undefined, undefined, undefined]);
  });

  it('DST-095: an accepted value is not accepted again until the camera loses it', () => {
    expect(run([[qr('A')], [qr('A')], [qr('A')], [], [qr('A')], [qr('A')]])).toEqual([undefined, 'A', undefined, undefined, undefined, 'A']);
  });

  it('DST-095: with several codes in view the first QR code counts', () => {
    expect(run([[barcode('X'), qr('A')], [qr('A'), barcode('X')]])).toEqual([undefined, 'A']);
  });
});
