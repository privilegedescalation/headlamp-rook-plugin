/** headlamp-rook-plugin entry point: registers everything the plugin adds to Headlamp. */

import {
  registerDetailsViewSection,
  registerResourceTableColumnsProcessor,
  registerRoute,
  registerSidebarEntry,
} from '@kinvolk/headlamp-plugin/lib';
import React from 'react';
import { ResourceScope } from './api/ClusterScope';
import { PageScope, RookCephDataProvider } from './api/RookCephDataContext';
import BlockPoolsPage from './components/BlockPoolsPage';
import CephPodDetailSection from './components/CephPodDetailSection';
import FilesystemsPage from './components/FilesystemsPage';
import { mergeColumns } from './components/integrations/mergeColumns';
import {
  PERSISTENT_VOLUME_COLUMNS,
  STORAGE_CLASS_COLUMNS,
} from './components/integrations/storageColumns';
import ObjectStoresPage from './components/ObjectStoresPage';
import OverviewPage from './components/OverviewPage';
import PodsPage from './components/PodsPage';
import PVCDetailSection from './components/PVCDetailSection';
import PVDetailSection from './components/PVDetailSection';
import StorageClassesPage from './components/StorageClassesPage';
import VolumesPage from './components/VolumesPage';
import { RookLanguage } from './i18n';

interface PluginPage {
  /** Identifies the sidebar entry. */
  id: string;
  label: string;
  /** Shown in the browser tab. */
  title: string;
  path: string;
  icon: string;
  scope: PageScope;
  Page: React.ComponentType;
}

const SIDEBAR_ROOT = 'rook-ceph';

const PAGES: PluginPage[] = [
  {
    id: 'rook-ceph-overview',
    label: 'Overview',
    title: 'Rook Overview',
    path: '/rook-ceph',
    icon: 'mdi:view-dashboard',
    scope: 'overview',
    Page: OverviewPage,
  },
  {
    id: 'rook-ceph-blockpools',
    label: 'Block Pools',
    title: 'Rook Block Pools',
    path: '/rook-ceph/block-pools',
    icon: 'mdi:database',
    scope: 'pools',
    Page: BlockPoolsPage,
  },
  {
    id: 'rook-ceph-filesystems',
    label: 'Filesystems',
    title: 'Rook Filesystems',
    path: '/rook-ceph/filesystems',
    icon: 'mdi:folder-network',
    scope: 'filesystems',
    Page: FilesystemsPage,
  },
  {
    id: 'rook-ceph-objectstores',
    label: 'Object Stores',
    title: 'Rook Object Stores',
    path: '/rook-ceph/object-stores',
    icon: 'mdi:bucket',
    scope: 'stores',
    Page: ObjectStoresPage,
  },
  {
    id: 'rook-ceph-storage-classes',
    label: 'Storage Classes',
    title: 'Rook Storage Classes',
    path: '/rook-ceph/storage-classes',
    icon: 'mdi:database-settings',
    scope: 'classes',
    Page: StorageClassesPage,
  },
  {
    id: 'rook-ceph-volumes',
    label: 'Volumes',
    title: 'Rook Volumes',
    path: '/rook-ceph/volumes',
    icon: 'mdi:harddisk',
    scope: 'volumes',
    Page: VolumesPage,
  },
  {
    id: 'rook-ceph-pods',
    label: 'Pods',
    title: 'Rook Pods',
    path: '/rook-ceph/pods',
    icon: 'mdi:cube-outline',
    scope: 'pods',
    Page: PodsPage,
  },
];

registerSidebarEntry({
  parent: null,
  name: SIDEBAR_ROOT,
  label: 'Rook',
  url: '/rook-ceph',
  icon: 'mdi:database-cog',
});

for (const { id, label, title, path, icon, scope, Page } of PAGES) {
  registerSidebarEntry({ parent: SIDEBAR_ROOT, name: id, label, url: path, icon });
  registerRoute({
    path,
    sidebar: id,
    name: title,
    exact: true,
    component: () => (
      <RookLanguage>
        <RookCephDataProvider scope={scope}>
          <Page />
        </RookCephDataProvider>
      </RookLanguage>
    ),
  });
}

registerDetailsViewSection(({ resource }) => {
  switch (resource?.kind) {
    case 'PersistentVolumeClaim':
      return (
        <ResourceScope resource={resource}>
          <PVCDetailSection resource={resource} />
        </ResourceScope>
      );
    case 'PersistentVolume':
      return (
        <ResourceScope resource={resource}>
          <PVDetailSection resource={resource} />
        </ResourceScope>
      );
    case 'Pod':
      return (
        <ResourceScope resource={resource}>
          <CephPodDetailSection resource={resource} />
        </ResourceScope>
      );
    default:
      return null;
  }
});

registerResourceTableColumnsProcessor(({ id, columns }) => {
  switch (id) {
    case 'headlamp-storageclasses':
      return mergeColumns(columns, STORAGE_CLASS_COLUMNS);
    case 'headlamp-persistentvolumes':
      return mergeColumns(columns, PERSISTENT_VOLUME_COLUMNS);
    default:
      return columns;
  }
});
