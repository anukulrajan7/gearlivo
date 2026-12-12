import { act, fireEvent, screen } from '@testing-library/react-native';
import '@testing-library/react-native/matchers';
import { ScanSheet } from '../src/composites/scan-sheet/scan-sheet.tsx';
import type { ScanResultView } from '../src/composites/scan-sheet/scan-sheet.tsx';
import { renderWithCopy } from './helpers.tsx';

interface ScannerProps {
  onBarcodeScanned: (barcodes: { rawValue?: string; format: string }[]) => void;
  onError?: (error: unknown) => void;
}

const mockCamera: {
  device: object | undefined;
  hasPermission: boolean;
  canRequestPermission: boolean;
  scanner: ScannerProps | undefined;
} = { device: {}, hasPermission: true, canRequestPermission: false, scanner: undefined };

jest.mock('react-native-vision-camera', () => ({
  useCameraDevice: () => mockCamera.device,
  useCameraPermission: () => ({
    hasPermission: mockCamera.hasPermission,
    status: mockCamera.hasPermission ? 'authorized' : 'denied',
    canRequestPermission: mockCamera.canRequestPermission,
    requestPermission: () => Promise.resolve(mockCamera.hasPermission),
  }),
}));

jest.mock('react-native-vision-camera-barcode-scanner', () => ({
  CodeScanner: (props: ScannerProps) => {
    mockCamera.scanner = props;
    return null;
  },
}));

const result: ScanResultView = { serial: 'GL-LT-00231', businessId: 'GL-LT-00231', model: 'Dell Latitude 5440', progress: { done: 3, total: 4 } };

async function seeFrame(value: string, format = 'qr-code') {
  await act(() => {
    mockCamera.scanner?.onBarcodeScanned([{ rawValue: value, format }]);
  });
}

describe('ScanSheet', () => {
  beforeEach(() => {
    mockCamera.device = {};
    mockCamera.hasPermission = true;
    mockCamera.canRequestPermission = false;
    mockCamera.scanner = undefined;
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('DST-033: with camera permission denied manual entry is visible, a missing reason shows an error, and a reason emits method manual', async () => {
    mockCamera.hasPermission = false;
    const onManual = jest.fn();
    await renderWithCopy(<ScanSheet mode="lookup" open onClose={() => undefined} onScan={() => undefined} onManual={onManual} />);
    expect(screen.getByText('Camera access is off. You can enter the serial manually.')).toBeOnTheScreen();
    const serial = screen.getByLabelText('Enter serial manually');
    expect(serial).toBeOnTheScreen();

    await fireEvent.changeText(serial, 'GL-LT-00231');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('Enter a reason')).toBeOnTheScreen();
    expect(onManual).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('Reason for manual entry'), 'Label is torn');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(onManual).toHaveBeenCalledWith({ method: 'manual', value: 'GL-LT-00231', reason: 'Label is torn' });
  });

  it('DS-026: with no camera device the manual path shows and the camera view is never mounted (build rule 6)', async () => {
    mockCamera.device = undefined;
    await renderWithCopy(<ScanSheet mode="single" open onClose={() => undefined} onScan={() => undefined} onManual={() => undefined} />);
    expect(screen.getByLabelText('Enter serial manually')).toBeOnTheScreen();
    expect(mockCamera.scanner).toBeUndefined();
  });

  it('DS-075: permission granted but no camera device shows the no-camera copy and manual entry, and never mounts the scanner', async () => {
    mockCamera.hasPermission = true;
    mockCamera.device = undefined;
    await renderWithCopy(<ScanSheet mode="lookup" open onClose={() => undefined} onScan={() => undefined} onManual={() => undefined} />);
    expect(mockCamera.scanner).toBeUndefined();
    expect(screen.getByText('This device has no camera. You can enter the serial manually.')).toBeOnTheScreen();
    expect(screen.queryByText('Camera access is off. You can enter the serial manually.')).toBeNull();
    expect(screen.getByLabelText('Reason for manual entry')).toBeOnTheScreen();
  });

  it('DS-075: a camera error falls back to manual entry', async () => {
    await renderWithCopy(<ScanSheet mode="lookup" open onClose={() => undefined} onScan={() => undefined} onManual={() => undefined} />);
    expect(screen.queryByLabelText('Reason for manual entry')).toBeNull();
    await act(() => {
      mockCamera.scanner?.onError?.(new Error('camera failed'));
    });
    expect(screen.getByLabelText('Reason for manual entry')).toBeOnTheScreen();
  });

  it('DS-075: while the permission prompt is pending manual entry does not flash open, then it opens once permission is refused', async () => {
    mockCamera.hasPermission = false;
    mockCamera.canRequestPermission = true;
    const view = await renderWithCopy(<ScanSheet mode="lookup" open onClose={() => undefined} onScan={() => undefined} onManual={() => undefined} />);
    expect(screen.queryByLabelText('Reason for manual entry')).toBeNull();
    expect(screen.queryByText('Camera access is off. You can enter the serial manually.')).toBeNull();

    mockCamera.canRequestPermission = false;
    await view.rerenderWithCopy(<ScanSheet mode="lookup" open onClose={() => undefined} onScan={() => undefined} onManual={() => undefined} />);
    expect(screen.getByLabelText('Reason for manual entry')).toBeOnTheScreen();
    expect(screen.getByText('Camera access is off. You can enter the serial manually.')).toBeOnTheScreen();
  });

  it('DST-095: only a QR seen in consecutive frames is accepted, then the sheet holds about 150 ms before it reports', async () => {
    const onScan = jest.fn();
    await renderWithCopy(<ScanSheet mode="lookup" open onClose={() => undefined} onScan={onScan} onManual={() => undefined} />);

    await seeFrame('GL-LT-00231', 'code-128');
    await seeFrame('GL-LT-00231', 'code-128');
    await seeFrame('GL-LT-00231');
    await act(() => {
      mockCamera.scanner?.onBarcodeScanned([]);
    });
    await act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(onScan).not.toHaveBeenCalled();

    await seeFrame('GL-LT-00231');
    await seeFrame('GL-LT-00231');
    await act(() => {
      jest.advanceTimersByTime(149);
    });
    expect(onScan).not.toHaveBeenCalled();
    await act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(onScan).toHaveBeenCalledWith({ method: 'qr', value: 'GL-LT-00231' });
  });

  it('DST-095: the result shows the last four serial characters in mono-xl, the business ID, the model and "3 of 4"', async () => {
    await renderWithCopy(<ScanSheet mode="lookup" open onClose={() => undefined} onScan={() => undefined} onManual={() => undefined} result={result} />);
    const lastFour = screen.getByText('0231');
    expect(lastFour).toHaveProp('data-variant', 'monoXl');
    expect(screen.getByText('GL-LT-00231')).toBeOnTheScreen();
    expect(screen.getByText('Dell Latitude 5440')).toBeOnTheScreen();
    expect(screen.getByText('3 of 4 scanned')).toBeOnTheScreen();
  });

  it('DST-095: scanning a unit twice shows "already scanned" with a light haptic and no error', async () => {
    const onHaptic = jest.fn();
    await renderWithCopy(
      <ScanSheet
        mode="lookup"
        open
        onClose={() => undefined}
        onScan={() => undefined}
        onManual={() => undefined}
        onHaptic={onHaptic}
        result={{ ...result, alreadyScanned: true }}
      />,
    );
    expect(screen.getByText('GL-LT-00231 is already scanned.')).toBeOnTheScreen();
    expect(onHaptic).toHaveBeenCalledWith('light');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('DS-075: a sheet in single mode closes itself after it reports a scan', async () => {
    const onClose = jest.fn();
    await renderWithCopy(<ScanSheet mode="single" open onClose={onClose} onScan={() => undefined} onManual={() => undefined} />);
    await seeFrame('A');
    await seeFrame('A');
    await act(() => {
      jest.advanceTimersByTime(150);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
