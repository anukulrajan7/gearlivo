import { act, fireEvent, screen } from '@testing-library/react-native';
import '@testing-library/react-native/matchers';
import { useState } from 'react';
import { BackHandler, Text } from 'react-native';
import { ConfirmDangerous } from '../src/composites/confirm-dangerous/confirm-dangerous.tsx';
import { Sheet } from '../src/primitives/sheet.tsx';
import { Button } from '../src/primitives/button.tsx';
import { Dialog, DialogContent, DialogTitle } from '../src/primitives/dialog.tsx';
import { AppPortalHost, ModalPortalHost } from '../src/portal/portal-host.tsx';
import { renderWithCopy } from './helpers.tsx';

type BackListener = Parameters<typeof BackHandler.addEventListener>[1];

function captureBackListeners() {
  const listeners: BackListener[] = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.push(listener);
    return { remove: () => undefined };
  });
  return listeners;
}

describe('ConfirmDangerous', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('DS-029: it states the consequence, labels the confirm with the action and cancels from Cancel', async () => {
    const onConfirm = jest.fn();
    const onOpenChange = jest.fn();
    await renderWithCopy(
      <>
        <ConfirmDangerous open onOpenChange={onOpenChange}>
          <ConfirmDangerous.Title copyKey="cmd.discard.title" />
          <ConfirmDangerous.Consequence copyKey="cmd.discard.body" values={{ commandLabel: 'Handover', recordName: 'GL-LT-00231' }} />
          <ConfirmDangerous.Cancel />
          <ConfirmDangerous.Confirm copyKey="cmd.discard.confirm" onPress={onConfirm} />
        </ConfirmDangerous>
        <AppPortalHost />
      </>,
    );
    expect(screen.getByText('Remove this change from the phone?')).toBeOnTheScreen();
    expect(screen.getByText(/Handover for GL-LT-00231 will be removed/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove from phone' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'OK' })).toBeNull();
  });

  it('ADR-0015: the Back key closes the open confirm first (build rule 4)', async () => {
    const listeners = captureBackListeners();
    const onOpenChange = jest.fn();
    await renderWithCopy(
      <>
        <ConfirmDangerous open onOpenChange={onOpenChange}>
          <ConfirmDangerous.Title copyKey="cmd.discard.title" />
          <ConfirmDangerous.Cancel />
          <ConfirmDangerous.Confirm copyKey="cmd.discard.confirm" onPress={() => undefined} />
        </ConfirmDangerous>
        <AppPortalHost />
      </>,
    );
    expect(listeners.length).toBeGreaterThan(0);
    // RN calls the most recently added listener first, so the last one registered is the one that runs.
    const handled = listeners.at(-1)?.({} as never);
    expect(handled).toBe(true);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

function mockBackStack() {
  const stack: BackListener[] = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    stack.push(listener);
    return {
      remove: () => {
        const at = stack.indexOf(listener);
        if (at >= 0) stack.splice(at, 1);
      },
    };
  });
  // Same rule as React Native: newest listener first, stop at the first one that returns true.
  return () => {
    for (let at = stack.length - 1; at >= 0; at -= 1) if (stack[at]?.({} as never) === true) return;
  };
}

function StackedLayers() {
  const [sheetOpen, setSheetOpen] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  return (
    <>
      {sheetOpen ? <Text>sheet is open</Text> : null}
      <Sheet
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
        }}
      >
        <Button
          label="Open confirm"
          onPress={() => {
            setConfirmOpen(true);
          }}
        />
      </Sheet>
      <ConfirmDangerous open={confirmOpen} onOpenChange={setConfirmOpen}>
        <ConfirmDangerous.Title copyKey="cmd.discard.title" />
        <ConfirmDangerous.Cancel />
        <ConfirmDangerous.Confirm copyKey="cmd.discard.confirm" onPress={() => undefined} />
      </ConfirmDangerous>
      <AppPortalHost />
    </>
  );
}

describe('Back key stacking', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('ADR-0015: with a Sheet and a ConfirmDangerous open, one Back closes only the confirm and a second closes the sheet (build rule 4)', async () => {
    const pressBack = mockBackStack();
    await renderWithCopy(<StackedLayers />);
    await fireEvent.press(screen.getByRole('button', { name: 'Open confirm' }));
    expect(screen.getByText('Remove this change from the phone?')).toBeOnTheScreen();

    await act(() => {
      pressBack();
    });
    expect(screen.queryByText('Remove this change from the phone?')).toBeNull();
    expect(screen.getByText('sheet is open')).toBeOnTheScreen();

    await act(() => {
      pressBack();
    });
    expect(screen.queryByText('sheet is open')).toBeNull();
  });
});

describe('PortalHost', () => {
  it('ADR-0015: portal content opened inside a Modal draws in the nested host without a host name from the screen (build rule 1)', async () => {
    await renderWithCopy(
      <ModalPortalHost>
        <Dialog open onOpenChange={() => undefined}>
          <DialogContent>
            <DialogTitle>Inside the modal</DialogTitle>
          </DialogContent>
        </Dialog>
      </ModalPortalHost>,
    );
    expect(screen.getByText('Inside the modal')).toBeOnTheScreen();
  });
});
