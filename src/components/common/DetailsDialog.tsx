import { Dialog } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React, { useId } from 'react';

interface DetailsDialogProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Details of one list entry. Headlamp's Dialog supplies the theme colours, moves focus
 * into the dialog and back, and closes on Escape or a click outside.
 */
export default function DetailsDialog({ title, onClose, children }: DetailsDialogProps) {
  const titleId = useId();
  const closeOnLink = (event: React.MouseEvent) => {
    if (event.target instanceof Element && event.target.closest('a')) onClose();
  };
  return (
    <Dialog
      open
      title={title}
      onClose={onClose}
      maxWidth="md"
      aria-labelledby={titleId}
      titleProps={{ id: titleId, focusTitle: true }}
    >
      {/* Headlamp can open linked resources in a side panel, which this dialog would cover.
          Following a link with the keyboard also fires a click, so no key handler is needed. */}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
      <div style={{ overflowY: 'auto', padding: '0 24px 24px' }} onClick={closeOnLink}>
        {children}
      </div>
    </Dialog>
  );
}
