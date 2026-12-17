import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card, CardContent, CardHeader, CardTitle, DetailLayout, RecordHeader } from '@gearlivo/ui-web';

const meta = { title: 'Composites/DetailLayout', parameters: { layout: 'fullscreen' } } satisfies Meta;
export default meta;
type Story = StoryObj;

function Panel({ title }: { title: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>Sample content</CardContent>
    </Card>
  );
}

function Layout({ variant }: { variant: 'two-pane' | 'stacked' }) {
  return (
    <DetailLayout variant={variant}>
      <DetailLayout.Header>
        <RecordHeader>
          <RecordHeader.Title>Dell Latitude 5440</RecordHeader.Title>
          <RecordHeader.Identifier>GL-LT-00231</RecordHeader.Identifier>
        </RecordHeader>
      </DetailLayout.Header>
      <DetailLayout.Main>
        <Panel title="Details" />
      </DetailLayout.Main>
      <DetailLayout.Side>
        <Panel title="Custody" />
      </DetailLayout.Side>
      <DetailLayout.History>
        <Panel title="Events" />
      </DetailLayout.History>
      <DetailLayout.Footer>
        <Panel title="Notes" />
      </DetailLayout.Footer>
    </DetailLayout>
  );
}

export const TwoPane: Story = { parameters: { covers: ['variant:two-pane'] }, render: () => <Layout variant="two-pane" /> };
export const Stacked: Story = { parameters: { covers: ['variant:stacked'] }, render: () => <Layout variant="stacked" /> };
