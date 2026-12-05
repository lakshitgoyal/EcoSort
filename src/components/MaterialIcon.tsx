import {
  Cylinder,
  FileText,
  Milk,
  Package,
  Trash2,
  Wine,
} from 'lucide-react';
import type { WasteClass } from '../types';

interface MaterialMeta {
  bgLight: string;
  bgDark: string;
  textLight: string;
  textDark: string;
  barColor: string;
  description: string;
}

export const MATERIAL_META: Record<WasteClass, MaterialMeta> = {
  cardboard: {
    bgLight: 'bg-amber-50',
    bgDark: 'dark:bg-amber-950/50',
    textLight: 'text-amber-800',
    textDark: 'dark:text-amber-300',
    barColor: 'bg-amber-600 dark:bg-amber-500',
    description: 'Corrugated shipping boxes, cartons, and clean paperboard packaging.',
  },
  glass: {
    bgLight: 'bg-teal-50',
    bgDark: 'dark:bg-teal-950/50',
    textLight: 'text-teal-800',
    textDark: 'dark:text-teal-300',
    barColor: 'bg-teal-600 dark:bg-teal-500',
    description: 'Clear or colored glass food jars and beverage bottles.',
  },
  metal: {
    bgLight: 'bg-slate-100',
    bgDark: 'dark:bg-slate-800/80',
    textLight: 'text-slate-800',
    textDark: 'dark:text-slate-200',
    barColor: 'bg-slate-600 dark:bg-slate-400',
    description: 'Aluminum drink cans, steel food tins, and clean kitchen foil.',
  },
  paper: {
    bgLight: 'bg-sky-50',
    bgDark: 'dark:bg-sky-950/50',
    textLight: 'text-sky-800',
    textDark: 'dark:text-sky-300',
    barColor: 'bg-sky-600 dark:bg-sky-500',
    description: 'Clean office sheets, newspapers, magazines, and paper bags.',
  },
  plastic: {
    bgLight: 'bg-emerald-50',
    bgDark: 'dark:bg-emerald-950/50',
    textLight: 'text-[#1E8E5A]',
    textDark: 'dark:text-[#34B377]',
    barColor: 'bg-[#1E8E5A] dark:bg-[#34B377]',
    description: 'Rigid PET bottles, HDPE jugs, and clean plastic containers.',
  },
  trash: {
    bgLight: 'bg-rose-50',
    bgDark: 'dark:bg-rose-950/50',
    textLight: 'text-rose-800',
    textDark: 'dark:text-rose-300',
    barColor: 'bg-rose-600 dark:bg-rose-500',
    description: 'Soiled packaging, multi-layer films, foam, and non-recyclable waste.',
  },
};

export function MaterialIcon({
  material,
  className = 'h-6 w-6',
}: {
  material: WasteClass;
  className?: string;
}) {
  switch (material) {
    case 'cardboard':
      return <Package className={className} aria-hidden="true" />;
    case 'glass':
      return <Wine className={className} aria-hidden="true" />;
    case 'metal':
      return <Cylinder className={className} aria-hidden="true" />;
    case 'paper':
      return <FileText className={className} aria-hidden="true" />;
    case 'plastic':
      return <Milk className={className} aria-hidden="true" />;
    case 'trash':
      return <Trash2 className={className} aria-hidden="true" />;
  }
}
