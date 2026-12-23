// A dialog with no trigger of its own drops the focus to the page when it closes.
export function focusOnClose(returnFocus: () => HTMLElement | null): (event: Event) => void {
  return (event) => {
    const target = returnFocus();
    if (!target?.isConnected) return;
    event.preventDefault();
    target.focus();
  };
}
