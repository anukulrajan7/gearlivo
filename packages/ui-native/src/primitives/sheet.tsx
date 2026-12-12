import BottomSheet, { BottomSheetBackdrop, BottomSheetView } from '@gorhom/bottom-sheet';
import type { BottomSheetBackdropProps, BottomSheetBackgroundProps } from '@gorhom/bottom-sheet';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useBackClose } from '../portal/use-back-close.ts';

function SheetBackground({ style }: BottomSheetBackgroundProps) {
  return <View style={style} className="rounded-t-lg border border-border bg-card" />;
}

function SheetBackdrop(props: BottomSheetBackdropProps) {
  return <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} />;
}

interface SheetProps {
  open: boolean;
  onClose: () => void;
  snapPoints?: readonly string[];
  children: ReactNode;
}

// gorhom v5 does not use a native Modal (spike S-13), so the root portal host still draws above it.
// Back closes the sheet first (build rule 4).
export function Sheet({ open, onClose, snapPoints = ['50%'], children }: SheetProps) {
  useBackClose(open, onClose);
  return (
    <BottomSheet
      index={open ? 0 : -1}
      snapPoints={[...snapPoints]}
      enablePanDownToClose
      onClose={onClose}
      backgroundComponent={SheetBackground}
      backdropComponent={SheetBackdrop}
    >
      <BottomSheetView className="gap-4 p-4">{children}</BottomSheetView>
    </BottomSheet>
  );
}
