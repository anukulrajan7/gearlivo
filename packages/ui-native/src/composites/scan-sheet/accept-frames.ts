export interface FrameReading {
  value: string;
  format: string;
}

export interface AcceptState {
  candidate: string | undefined;
  seen: number;
  locked: string | undefined;
}

export const initialAcceptState: AcceptState = { candidate: undefined, seen: 0, locked: undefined };

// DS-075: the same QR value must be read in this many consecutive frames before it counts.
export const REQUIRED_FRAMES = 2;

export interface AcceptStep {
  state: AcceptState;
  accepted: string | undefined;
}

// Pure on purpose (DST-095): a barcode that is not a QR code is ignored, a value seen in one frame only
// is dropped, a different value restarts the count, and an accepted value is not accepted again until
// the camera has lost it.
export function nextAcceptState(state: AcceptState, frame: readonly FrameReading[], required = REQUIRED_FRAMES): AcceptStep {
  const value = frame.find((reading) => reading.format === 'qr-code' && reading.value !== '')?.value;
  if (value === undefined) return { state: initialAcceptState, accepted: undefined };
  if (state.locked === value) return { state, accepted: undefined };
  const seen = state.candidate === value ? state.seen + 1 : 1;
  if (seen >= required) return { state: { candidate: value, seen, locked: value }, accepted: value };
  return { state: { candidate: value, seen, locked: undefined }, accepted: undefined };
}
