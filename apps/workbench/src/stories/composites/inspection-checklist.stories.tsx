import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { InspectionChecklist } from '@gearlivo/ui-web';
import type { InspectionCheckKey, InspectionChecklistProps, InspectionFindingType, InspectionGrade } from '@gearlivo/ui-web';
const meta = { title: 'Composites/InspectionChecklist' } satisfies Meta;
export default meta;
type Story = StoryObj;

function Inspection({ initialResults = {}, state }: { initialResults?: Partial<Record<InspectionCheckKey, 'pass' | 'fail'>>; state?: InspectionChecklistProps['state'] }) {
  const [results, setResults] = useState(initialResults);
  const [findings, setFindings] = useState<Partial<Record<InspectionCheckKey, InspectionFindingType>>>({});
  const [grade, setGrade] = useState<InspectionGrade | undefined>(undefined);
  return (
    <InspectionChecklist
      results={results}
      onResultChange={(key, result) => { setResults({ ...results, [key]: result }); }}
      findings={findings}
      onFindingChange={(key, finding) => { setFindings({ ...findings, [key]: finding }); }}
      onGradeChange={setGrade}
      {...(grade === undefined ? {} : { grade })}
      {...(state === undefined ? {} : { state })}
    />
  );
}

export const Blank: Story = { parameters: { covers: ['state:ready'] }, render: () => <Inspection /> };
export const OneFailed: Story = { render: () => <Inspection initialResults={{ powers_on: 'pass', display: 'fail' }} /> };
export const AllPassed: Story = { render: () => <Inspection initialResults={{ powers_on: 'pass', display: 'pass', keyboard_trackpad: 'pass', battery: 'pass', ports: 'pass', body: 'pass' }} /> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <Inspection state="loading" /> };
export const Error: Story = { parameters: { covers: ['state:error'] }, render: () => <Inspection state="error" /> };
