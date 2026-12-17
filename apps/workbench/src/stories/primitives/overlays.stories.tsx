import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  useT,
} from '@gearlivo/ui-web';

const meta = { title: 'Primitives/Overlays' } satisfies Meta;
export default meta;
type Story = StoryObj;

function DialogExample({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const t = useT();
  return (
    <Dialog defaultOpen={defaultOpen}>
      <DialogTrigger asChild>
        <Button>Add model</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add model</DialogTitle>
          <DialogDescription>Name the model once. Assets point to it.</DialogDescription>
        </DialogHeader>
        <Label htmlFor="model-name">Model name</Label>
        <Input id="model-name" />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t('common.action.cancel')}</Button>
          </DialogClose>
          <Button>{t('common.action.save')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AlertDialogExample({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const t = useT();
  return (
    <AlertDialog defaultOpen={defaultOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">{t('common.action.discard')}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Discard changes?</AlertDialogTitle>
          <AlertDialogDescription>Your edits are not saved yet.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.action.cancel')}</AlertDialogCancel>
          <AlertDialogAction>{t('common.action.discard')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function SheetExample({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const t = useT();
  return (
    <Sheet defaultOpen={defaultOpen}>
      <SheetTrigger asChild>
        <Button variant="outline">Filters</Button>
      </SheetTrigger>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription>Narrow the asset list.</SheetDescription>
        </SheetHeader>
        <Label htmlFor="filter-text">Search</Label>
        <Input id="filter-text" />
        <SheetFooter>
          <Button>{t('common.action.done')}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function MenuExample({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const t = useT();
  return (
    <DropdownMenu defaultOpen={defaultOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">{t('common.action.moreActions')}</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>Asset</DropdownMenuLabel>
        <DropdownMenuItem>{t('common.action.edit')}</DropdownMenuItem>
        <DropdownMenuItem>Duplicate</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem>{t('common.action.remove')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SelectExample({ defaultOpen = false }: { defaultOpen?: boolean }) {
  return (
    <div className="max-w-64">
      <Label htmlFor="grade">Grade</Label>
      <Select defaultOpen={defaultOpen} defaultValue="A">
        <SelectTrigger id="grade">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="A">A</SelectItem>
          <SelectItem value="B">B</SelectItem>
          <SelectItem value="C">C</SelectItem>
          <SelectItem value="D">D</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

export const DialogClosed: Story = { render: () => <DialogExample /> };
export const DialogOpen: Story = { render: () => <DialogExample defaultOpen /> };
export const AlertDialogClosed: Story = { render: () => <AlertDialogExample /> };
export const AlertDialogOpen: Story = { render: () => <AlertDialogExample defaultOpen /> };
export const SheetClosed: Story = { render: () => <SheetExample /> };
export const SheetOpen: Story = { render: () => <SheetExample defaultOpen /> };
export const DropdownMenuClosed: Story = { render: () => <MenuExample /> };
export const DropdownMenuOpen: Story = { render: () => <MenuExample defaultOpen /> };
export const SelectClosed: Story = { render: () => <SelectExample /> };
export const SelectOpen: Story = { render: () => <SelectExample defaultOpen /> };
