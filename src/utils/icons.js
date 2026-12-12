import {
  Layers, ArrowDownToLine, Sprout, CircleCheckBig, Pause, Activity, TriangleAlert, Radar, ScanSearch,
  Hourglass, ListOrdered, Check, ArrowDown, ArrowUp, Film, Music, FileText, FileImage, FileArchive, Package,
  File, Folder, Captions
} from 'lucide-vue-next'
import { t } from '../i18n'

export const icons = { Layers, ArrowDownToLine, Sprout, CircleCheckBig, Pause, Activity, TriangleAlert }

export const STATUS = {
  downloading: { color: 'var(--down)', icon: ArrowDown },
  metadata: { color: 'var(--accent)', icon: Radar },
  checking: { color: 'var(--warn)', icon: ScanSearch },
  stalled: { color: 'var(--warn)', icon: Hourglass },
  seeding: { color: 'var(--ok)', icon: Sprout },
  paused: { color: 'var(--text-3)', icon: Pause },
  completed: { color: 'var(--ok)', icon: Check },
  queued: { color: 'var(--warn)', icon: ListOrdered },
  error: { color: 'var(--err)', icon: TriangleAlert }
}

/** Localized status label (reactive to the active language). */
export const statusLabel = s => t(`status.${STATUS[s] ? s : 'paused'}`)

export const FILE_ICONS = { video: Film, audio: Music, image: FileImage, archive: FileArchive, doc: FileText, app: Package, subtitle: Captions, file: File, folder: Folder }
