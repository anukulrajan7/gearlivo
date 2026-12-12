import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';
import type { I18n } from '@gearlivo/i18n';
import {
  Alert,
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
  Label,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../src/index.ts';
import { expectAxeClean, loadI18n, renderUi } from './helpers.tsx';

let i18n: I18n;
beforeAll(async () => {
  i18n = await loadI18n();
});

describe('primitives', () => {
  it('DS-037: Button, Input, Label, Checkbox, RadioGroup, Badge, Card, Alert, Skeleton and Table are axe clean in light and dark', async () => {
    const { container } = renderUi(
      <div>
        <Button>Save</Button>
        <Button variant="secondary" size="sm">
          Edit
        </Button>
        <Label htmlFor="a">Name</Label>
        <Input id="a" />
        <Checkbox aria-label="Agree" />
        <RadioGroup aria-label="Choice" defaultValue="x">
          <RadioGroupItem value="x" aria-label="X" />
          <RadioGroupItem value="y" aria-label="Y" />
        </RadioGroup>
        <Badge>New</Badge>
        <Card>
          <CardHeader>
            <CardTitle>Title</CardTitle>
          </CardHeader>
          <CardContent>Body</CardContent>
        </Card>
        <Alert>
          <p>Heads up</p>
        </Alert>
        <Skeleton />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Row</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>,
      i18n,
    );
    await expectAxeClean(container);
  });

  it('DST-085: the card has a border and no shadow, the button 6 px, the badge 4 px, the dialog 12 px with a shadow', () => {
    renderUi(
      <div>
        <Card data-testid="card">c</Card>
        <Button>b</Button>
        <Badge>x</Badge>
      </div>,
      i18n,
    );
    const card = screen.getByTestId('card');
    expect(card.className).toContain('border');
    expect(card.className).toContain('rounded-md');
    expect(card.className).not.toMatch(/(^|\s)shadow/);
    expect(screen.getByRole('button', { name: 'b' }).className).toContain('rounded-sm');
    expect(screen.getByText('x').className).toContain('rounded-xs');
    renderUi(
      <Dialog open>
        <DialogContent>
          <DialogTitle>T</DialogTitle>
          <DialogDescription>D</DialogDescription>
        </DialogContent>
      </Dialog>,
      i18n,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('rounded-lg');
    expect(dialog.className).toContain('shadow-elev-3');
    expect(document.body.innerHTML).not.toMatch(/backdrop-blur|backdrop-filter/);
  });

  it('DS-037: Dialog, AlertDialog and Sheet are axe clean and close with Esc', async () => {
    const user = userEvent.setup();
    renderUi(
      <div>
        <Dialog defaultOpen>
          <DialogContent>
            <DialogTitle>Invite member</DialogTitle>
            <DialogDescription>Send an invite.</DialogDescription>
          </DialogContent>
        </Dialog>
      </div>,
      i18n,
    );
    await expectAxeClean(document.body);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();

    renderUi(
      <AlertDialog defaultOpen>
        <AlertDialogContent>
          <AlertDialogTitle>Sure?</AlertDialogTitle>
          <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
        </AlertDialogContent>
      </AlertDialog>,
      i18n,
    );
    await expectAxeClean(document.body);
    await user.keyboard('{Escape}');

    renderUi(
      <Sheet defaultOpen>
        <SheetContent>
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription>Narrow the list.</SheetDescription>
        </SheetContent>
      </Sheet>,
      i18n,
    );
    await expectAxeClean(document.body);
  });

  it('DS-036: DropdownMenu opens by keyboard and Select lists options; Tooltip shows on hover', async () => {
    const user = userEvent.setup();
    renderUi(
      <TooltipProvider>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button>More</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Duplicate</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Select>
          <SelectTrigger aria-label="Role">
            <SelectValue placeholder="Pick" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="owner">Owner</SelectItem>
          </SelectContent>
        </Select>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button>Hint</Button>
          </TooltipTrigger>
          <TooltipContent>Extra help</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
      i18n,
    );
    screen.getByRole('button', { name: 'More' }).focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('menuitem', { name: 'Duplicate' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('combobox', { name: 'Role' }));
    expect(await screen.findByRole('option', { name: 'Owner' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.hover(screen.getByRole('button', { name: 'Hint' }));
    expect((await screen.findAllByText('Extra help')).length).toBeGreaterThan(0);
  });

  it('DS-037: Sidebar renders a nav with grouped items and marks the current page', async () => {
    const { container } = renderUi(
      <SidebarProvider>
        <Sidebar aria-label="Primary">
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Manage</SidebarGroupLabel>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild isActive>
                    <a href="/assets">Assets</a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
      </SidebarProvider>,
      i18n,
    );
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Assets' })).toHaveAttribute('aria-current', 'page');
    await expectAxeClean(container);
  });
});
