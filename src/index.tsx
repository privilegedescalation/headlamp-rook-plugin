/** headlamp-rook-plugin entry point: registers everything the plugin adds to Headlamp. */

import {
  registerDetailsViewSection,
  registerResourceTableColumnsProcessor,
  registerRoute,
  registerSidebarEntry,
} from '@kinvolk/headlamp-plugin/lib';
import React from 'react';
import { ResourceScope } from './api/ClusterScope';
import { RookCephDataProvider } from './api/RookCephDataContext';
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

interface PluginPage {
  /** Identifies the sidebar entry. */
  id: string;
  label: string;
  /** Shown in the browser tab. */
  title: string;
  path: string;
  icon: string;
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
    Page: OverviewPage,
  },
  {
    id: 'rook-ceph-blockpools',
    label: 'Block Pools',
    title: 'Rook Block Pools',
    path: '/rook-ceph/block-pools',
    icon: 'mdi:database',
    Page: BlockPoolsPage,
  },
  {
    id: 'rook-ceph-filesystems',
    label: 'Filesystems',
    title: 'Rook Filesystems',
    path: '/rook-ceph/filesystems',
    icon: 'mdi:folder-network',
    Page: FilesystemsPage,
  },
  {
    id: 'rook-ceph-objectstores',
    label: 'Object Stores',
    title: 'Rook Object Stores',
    path: '/rook-ceph/object-stores',
    icon: 'mdi:bucket',
    Page: ObjectStoresPage,
  },
  {
    id: 'rook-ceph-storage-classes',
    label: 'Storage Classes',
    title: 'Rook Storage Classes',
    path: '/rook-ceph/storage-classes',
    icon: 'mdi:database-settings',
    Page: StorageClassesPage,
  },
  {
    id: 'rook-ceph-volumes',
    label: 'Volumes',
    title: 'Rook Volumes',
    path: '/rook-ceph/volumes',
    icon: 'mdi:harddisk',
    Page: VolumesPage,
  },
  {
    id: 'rook-ceph-pods',
    label: 'Pods',
    title: 'Rook Pods',
    path: '/rook-ceph/pods',
    icon: 'mdi:cube-outline',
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

for (const { id, label, title, path, icon, Page } of PAGES) {
  registerSidebarEntry({ parent: SIDEBAR_ROOT, name: id, label, url: path, icon });
  registerRoute({
    path,
    sidebar: id,
    name: title,
    exact: true,
    component: () => (
      <RookCephDataProvider>
        <Page />
      </RookCephDataProvider>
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
