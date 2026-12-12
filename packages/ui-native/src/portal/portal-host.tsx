import { createContext, useContext, useId } from 'react';
import type { ReactNode } from 'react';
import { PortalHost } from '@rn-primitives/portal';

const HostNameContext = createContext<string | undefined>(undefined);

// Build rule 1 (spike S-6): a native Modal is its own window, so a portal drawn to the root host sits
// under it and shows nothing. Every portal component reads the nearest host name from this context,
// so no screen passes a host name by hand.
export function usePortalHostName(): string | undefined {
  return useContext(HostNameContext);
}

// Spread this onto a primitive Portal. With no Modal host above, nothing is passed and the root host is used.
export function usePortalHostProps(): { hostName?: string } {
  const name = useContext(HostNameContext);
  return name === undefined ? {} : { hostName: name };
}

export function AppPortalHost() {
  return <PortalHost />;
}

interface ModalPortalHostProps {
  children: ReactNode;
}

// Put this directly inside a native Modal. Portal content opened below it is drawn inside the Modal.
export function ModalPortalHost({ children }: ModalPortalHostProps) {
  const name = useId();
  return (
    <HostNameContext.Provider value={name}>
      {children}
      <PortalHost name={name} />
    </HostNameContext.Provider>
  );
}
