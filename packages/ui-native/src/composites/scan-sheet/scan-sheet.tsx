import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import { CodeScanner } from 'react-native-vision-camera-barcode-scanner';
import { useCopy } from '../../copy/copy-provider.tsx';
import { CopyText } from '../../copy/copy-text.tsx';
import { Button } from '../../primitives/button.tsx';
import { Input } from '../../primitives/input.tsx';
import { Sheet } from '../../primitives/sheet.tsx';
import { Text } from '../../primitives/text.tsx';
import { initialAcceptState, nextAcceptState } from './accept-frames.ts';
import type { AcceptState, FrameReading } from './accept-frames.ts';

export interface ScanResultView {
  serial: string;
  businessId: string;
  model: string;
  progress?: { done: number; total: number };
  alreadyScanned?: boolean;
}

export interface QrScanEvent {
  method: 'qr';
  value: string;
}

export interface ManualScanEvent {
  method: 'manual';
  value: string;
  reason: string;
}

interface ScanSheetProps {
  mode: 'lookup' | 'single';
  open: boolean;
  onClose: () => void;
  onScan: (event: QrScanEvent) => void;
  onManual: (event: ManualScanEvent) => void;
  onHaptic?: (kind: 'light' | 'success') => void;
  result?: ScanResultView;
  holdMs?: number;
}

const REASON_REQUIRED_KEY = 'common.scan.manualReasonRequired';
const CAMERA_DENIED_KEY = 'common.scan.cameraDenied';
const NO_CAMERA_KEY = 'common.scan.noCamera';

// DS-075: about 150 ms on the result before the sheet reports it.
const HOLD_MS = 150;

function ScanViewfinder({ active, onFrame, onError }: { active: boolean; onFrame: (readings: FrameReading[]) => void; onError?: () => void }) {
  const { t } = useCopy();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="h-64 overflow-hidden rounded-lg bg-sunken" accessibilityLabel={t('common.scan.ready')}>
      <CodeScanner
        style={{ flex: 1 }}
        isActive={active}
        barcodeFormats={['qr-code']}
        onBarcodeScanned={(barcodes) => {
          onFrame(barcodes.map((barcode) => ({ value: barcode.rawValue ?? barcode.displayValue ?? '', format: barcode.format })));
        }}
        onError={() => {
          onError?.();
        }}
      />
    </View>
  );
}

function ScanFeedback({ copyKey, serial }: { copyKey: string; serial?: string | undefined }) {
  return <CopyText copyKey={copyKey} values={serial === undefined ? undefined : { serial }} accessibilityLiveRegion="polite" />;
}

function ScanResult({ result }: { result: ScanResultView }) {
  const { t } = useCopy();
  return (
    <View className="gap-2 rounded-lg border border-border bg-card p-4">
      <Text variant="monoXl">{result.serial.slice(-4)}</Text>
      <Text variant="monoSm">{result.businessId}</Text>
      <Text>{result.model}</Text>
      {result.progress === undefined ? null : <Text variant="caption">{t('common.scan.progress', result.progress)}</Text>}
    </View>
  );
}

function ScanManualReason({ value, invalid, onChangeText }: { value: string; invalid: boolean; onChangeText: (text: string) => void }) {
  const { t } = useCopy();
  return (
    <Input accessibilityLabel={t('common.scan.manualReason')} placeholder={t('common.scan.manualReason')} value={value} invalid={invalid} onChangeText={onChangeText} />
  );
}

function ScanManual({ onManual }: { onManual: (event: ManualScanEvent) => void }) {
  const { t } = useCopy();
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [missingReason, setMissingReason] = useState(false);
  // DS-026: a manual entry always carries a reason.
  const submit = () => {
    if (value.trim() === '') return;
    if (reason.trim() === '') {
      setMissingReason(true);
      return;
    }
    setMissingReason(false);
    onManual({ method: 'manual', value: value.trim(), reason: reason.trim() });
  };
  return (
    <View className="gap-2">
      <Input accessibilityLabel={t('common.scan.manualEntry')} placeholder={t('common.scan.manualEntry')} value={value} onChangeText={setValue} autoCapitalize="characters" />
      <ScanManualReason value={reason} invalid={missingReason} onChangeText={setReason} />
      {missingReason ? <CopyText copyKey={REASON_REQUIRED_KEY} className="text-danger-subtle-foreground" accessibilityLiveRegion="polite" /> : null}
      <Button label={t('common.action.done')} onPress={submit} />
    </View>
  );
}

function ScanClose({ onClose }: { onClose: () => void }) {
  const { t } = useCopy();
  return <Button variant="ghost" label={t('common.action.close')} onPress={onClose} />;
}

function ScanSheetRoot({ mode, open, onClose, onScan, onManual, onHaptic, result, holdMs = HOLD_MS }: ScanSheetProps) {
  const { t } = useCopy();
  const device = useCameraDevice('back');
  const permission = useCameraPermission();
  const cameraReady = permission.hasPermission && device !== undefined;
  const permissionPending = !permission.hasPermission && permission.canRequestPermission;
  const [manualOpen, setManualOpen] = useState(!cameraReady && !permissionPending);
  const [accepted, setAccepted] = useState<string | undefined>(undefined);
  const frames = useRef<AcceptState>(initialAcceptState);
  const holding = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (open && !permission.hasPermission && permission.canRequestPermission) void permission.requestPermission();
  }, [open, permission]);

  useEffect(() => {
    if (!cameraReady && !permissionPending) setManualOpen(true);
  }, [cameraReady, permissionPending]);

  useEffect(() => {
    if (result?.alreadyScanned === true) onHaptic?.('light');
  }, [result, onHaptic]);

  useEffect(
    () => () => {
      if (timer.current !== undefined) clearTimeout(timer.current);
    },
    [],
  );

  const onFrame = useCallback(
    (readings: FrameReading[]) => {
      if (holding.current) return;
      const step = nextAcceptState(frames.current, readings);
      frames.current = step.state;
      const hit = step.accepted;
      if (hit === undefined) return;
      holding.current = true;
      setAccepted(hit);
      onHaptic?.('success');
      timer.current = setTimeout(() => {
        holding.current = false;
        setAccepted(undefined);
        onScan({ method: 'qr', value: hit });
        if (mode === 'single') onClose();
      }, holdMs);
    },
    [holdMs, mode, onClose, onHaptic, onScan],
  );

  const feedback =
    result?.alreadyScanned === true
      ? { copyKey: 'common.scan.alreadyScanned', serial: result.businessId }
      : accepted !== undefined
        ? { copyKey: 'common.scan.success', serial: accepted }
        : { copyKey: 'common.scan.ready', serial: undefined };

  return (
    <Sheet open={open} onClose={onClose} snapPoints={['90%']}>
      {cameraReady ? (
        open ? (
          <ScanViewfinder
            active={accepted === undefined}
            onFrame={onFrame}
            onError={() => {
              setManualOpen(true);
            }}
          />
        ) : null
      ) : permissionPending ? null : (
        <CopyText copyKey={permission.hasPermission ? NO_CAMERA_KEY : CAMERA_DENIED_KEY} />
      )}
      <ScanFeedback copyKey={feedback.copyKey} serial={feedback.serial} />
      {result === undefined ? null : <ScanResult result={result} />}
      {manualOpen ? (
        <ScanManual onManual={onManual} />
      ) : (
        <Button
          variant="outline"
          label={t('common.scan.manualEntry')}
          onPress={() => {
            setManualOpen(true);
          }}
        />
      )}
      <ScanClose onClose={onClose} />
    </Sheet>
  );
}

export const ScanSheet = Object.assign(ScanSheetRoot, {
  Viewfinder: ScanViewfinder,
  Result: ScanResult,
  Feedback: ScanFeedback,
  Manual: ScanManual,
  ManualReason: ScanManualReason,
  Close: ScanClose,
});
