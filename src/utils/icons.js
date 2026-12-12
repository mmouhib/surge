import {
  Layers, ArrowDownToLine, Sprout, CircleCheckBig, Pause, Activity, TriangleAlert, Radar, ScanSearch,
  Hourglass, ListOrdered, Check, ArrowDown, ArrowUp, Film, Music, FileText, FileImage, FileArchive, Package,
  File, Folder, Captions
} from 'lucide-vue-next'

export const icons = { Layers, ArrowDownToLine, Sprout, CircleCheckBig, Pause, Activity, TriangleAlert }

export const STATUS = {
  downloading: { label: 'Downloading', color: 'var(--down)', icon: ArrowDown },
  metadata: { label: 'Fetching metadata', color: 'var(--accent)', icon: Radar },
  checking: { label: 'Checking files', color: 'var(--warn)', icon: ScanSearch },
  stalled: { label: 'Stalled', color: 'var(--warn)', icon: Hourglass },
  seeding: { label: 'Seeding', color: 'var(--ok)', icon: Sprout },
  paused: { label: 'Paused', color: 'var(--text-3)', icon: Pause },
  completed: { label: 'Completed', color: 'var(--ok)', icon: Check },
  queued: { label: 'Queued', color: 'var(--warn)', icon: ListOrdered },
  error: { label: 'Error', color: 'var(--err)', icon: TriangleAlert }
}

export const FILE_ICONS = { video: Film, audio: Music, image: FileImage, archive: FileArchive, doc: FileText, app: Package, subtitle: Captions, file: File, folder: Folder }
