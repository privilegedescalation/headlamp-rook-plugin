import { NameValueTable, SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';

interface InfoSectionProps {
  title: string;
  info: Record<string, string> | undefined;
}

/** Shows a string map as rows. Renders nothing when there are no entries. */
export default function InfoSection({ title, info }: InfoSectionProps) {
  const entries = Object.entries(info ?? {});
  if (entries.length === 0) return null;
  return (
    <SectionBox title={title}>
      <NameValueTable rows={entries.map(([name, value]) => ({ name, value }))} />
    </SectionBox>
  );
}
