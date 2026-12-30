import {
  NameValueTable,
  SectionBox,
  StatusLabel,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import React from 'react';
import { ResourceError } from '../../api/RookCephDataContext';
import { useRookTranslation } from '../../i18n';

function describe({ resource, status, message }: ResourceError): string {
  switch (status) {
    case 401:
      return 'You are not signed in to this cluster, or your session has expired.';
    case 403:
      return `You do not have permission to list ${resource}. The plugin needs the "list" and "watch" verbs on it.`;
    default:
      return status ? `${message} (HTTP ${status})` : message;
  }
}

/** Explains which lists could not be loaded and why. Renders nothing without errors. */
export default function DataErrors({ errors }: { errors: ResourceError[] }) {
  const t = useRookTranslation();
  if (errors.length === 0) return null;
  return (
    <SectionBox title={t('Some data could not be loaded')}>
      <NameValueTable
        rows={errors.map(error => ({
          name: error.namespace ? error.resource + ' / ' + error.namespace : error.resource,
          value: (
            <>
              <StatusLabel status="error">
                {error.status === 403 ? 'No permission' : 'Error'}
              </StatusLabel>{' '}
              {describe(error)}
            </>
          ),
        }))}
      />
    </SectionBox>
  );
}
